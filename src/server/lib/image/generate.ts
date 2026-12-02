import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {
  buildVisualWorkbenchImagePrompt,
  getImageOrchestrationInstructions,
  VISUAL_WORKBENCH_PROMPT_PROFILE,
  type ImagePromptProfile,
} from "@/lib/image/visual-workbench";
import { generatedImagesDir } from "../paths";
import { ensureConfigValidOnce, readServerConfig, type ServerConfig } from "../config";
import {
  IMAGE_MESSAGES,
  describeRequestError,
  getImageErrorMessage,
  getRawError,
  isImageGenerationToolChoiceError,
  isTemporarilyUnavailable,
} from "../errors";
import { addResolutionInstruction, clampImageCount, enhanceBatchPrompt, enhancePrompt } from "./count";
import { resolveImageSize, type ImageAspect, type ImageSizePreset } from "./size";
import { writeImageDeliveryMetadata } from "./delivery";
import { buildReferenceImageRolePrompt, imageInputToReference, type ParsedReferenceImage, type ReferenceImageInput } from "./references";

import { resolveGptCanvasModel } from "../canvas/gpt-model-catalog";
import { eraseImagePrompt, type CanvasEraseSelection } from "@/lib/canvas-image-erase";
import { prepareCanvasErase } from "./erase";

export type ImageRequest = {
  canvasModelKey?: string;
  keepAlive?: boolean;
  prompt: string;
  count?: number;
  size?: string;
  sizePreset?: ImageSizePreset;
  aspect?: ImageAspect;
  referenceImages?: ReferenceImageInput[];
  requireReference?: boolean;
  concurrency?: number;
  promptProfile?: ImagePromptProfile;
  retryPolicy?: "never";
  outputLongEdge?: 3840;
};

export type ImageDiagnostics = {
  route: "/responses" | "/images/edits" | "/images/generations";
  requestedModel: string;
  requestedOrchestrationModel?: string;
  requestedSize: string;
  requestedQuality: string;
  actualSize: string | null;
  reportedModel?: string;
  reportedOrchestrationModel?: string;
  reportedSize?: string;
  reportedQuality?: string;
  revisedPromptTruncated?: boolean;
};

export type PersistedImage = {
  url: string;
  width: number;
  height: number;
  originalWidth: number | null;
  originalHeight: number | null;
  upscaled: boolean;
  revisedPrompt?: string;
  diagnostics?: ImageDiagnostics;
};

export type ImageResult = {
  imageUrl: string;
  imageUrls: string[];
  images: PersistedImage[];
  model: string;
  orchestrationModel: string | null;
  apiStyle: ServerConfig["imageApiStyle"];
  size: string;
  usedReference: boolean;
  fallbackUsed: boolean;
  upscaled: boolean;
};

type ImageResponseItem = { url?: string; b64_json?: string; revised_prompt?: unknown; revised_prompt_truncated?: boolean; model?: unknown; size?: unknown; quality?: unknown };

type ImageResponse = {
  data?: ImageResponseItem[];
  model?: unknown;
  size?: unknown;
  quality?: unknown;
  reportedOrchestrationModel?: string;
  error?: string | { message?: string };
  message?: string;
};

type ImageApiResult = { ok: boolean; status: number; data: ImageResponse; retryAllowed?: boolean };
type ImageApiModelResult = { result: ImageApiResult; model: string };

type ResponsesImagePayload = {
  type?: string;
  status?: string;
  code?: string;
  result?: string;
  image_url?: string;
  model?: unknown;
  output?: Array<{ type?: string; status?: string; result?: string; image_url?: string; revised_prompt?: unknown; model?: unknown; size?: unknown; quality?: unknown }>;
  response?: ResponsesImagePayload;
  error?: string | { message?: string; code?: string; type?: string };
  incomplete_details?: { reason?: string };
  message?: string;
};

const MAX_IMAGE_REQUEST_BYTES = 64 * 1024 * 1024;
const MAX_REVISED_PROMPT_CHARACTERS = 24_000;

function reportedMetadata(value: unknown) {
  return typeof value === "string" && value.trim() ? value.slice(0, 256) : undefined;
}

export function getMaxImageRequestBytes() {
  return MAX_IMAGE_REQUEST_BYTES;
}

function createGenerationRequest(apiKey: string, model: string, prompt: string, size: string, quality: string, count = 1): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, prompt, n: count, size, quality }),
  };
}

function createEditRequest(apiKey: string, model: string, prompt: string, size: string, quality: string, referenceImages: ParsedReferenceImage[], count = 1, mask?: Blob): RequestInit {
  const formData = new FormData();
  formData.append("model", model);
  formData.append("prompt", prompt);
  formData.append("n", String(count));
  formData.append("size", size);
  formData.append("quality", quality);
  referenceImages.forEach((image) => formData.append("image", image.blob, image.filename));
  if (mask) formData.append("mask", mask, "mask.png");
  return { method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: formData };
}

async function createResponsesRequest(
  apiKey: string,
  orchestrationModel: string,
  imageModel: string,
  prompt: string,
  size: string,
  quality: string,
  reasoningEffort: ServerConfig["imageReasoningEffort"],
  referenceImages: ParsedReferenceImage[],
  promptProfile?: ImagePromptProfile,
  mask?: Blob,
): Promise<RequestInit> {
  const inputImages = await Promise.all(
    referenceImages.map(async (image) => ({
      type: "input_image" as const,
      image_url: `data:${image.blob.type || "image/png"};base64,${Buffer.from(await image.blob.arrayBuffer()).toString("base64")}`,
    })),
  );

  return {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: orchestrationModel,
      instructions: getImageOrchestrationInstructions(promptProfile),
      input: [
        {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: prompt }, ...inputImages],
        },
      ],
      tools: [
        {
          type: "image_generation",
          model: imageModel,
          action: referenceImages.length ? "edit" : "generate",
          ...(mask ? { input_image_mask: { image_url: `data:image/png;base64,${Buffer.from(await mask.arrayBuffer()).toString("base64")}` } } : {}),
          quality,
          size,
          output_format: "png",
        },
      ],
      tool_choice: { type: "image_generation" },
      parallel_tool_calls: false,
      reasoning: { effort: reasoningEffort },
      store: false,
      stream: true,
    }),
  };
}

function parseJsonObject(value: string): ResponsesImagePayload | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as ResponsesImagePayload) : null;
  } catch {
    return null;
  }
}

function imageStreamErrorMessage(payload?: ResponsesImagePayload, interrupted = false) {
  const response = payload?.response ?? payload;
  const details = [payload?.code, payload?.message, response?.code, response?.message, response?.incomplete_details?.reason];
  for (const error of [payload?.error, response?.error]) {
    if (typeof error === "string") details.push(error);
    else if (error) details.push(error.code, error.type, error.message);
  }
  // Upstream text can include request data. Use it only to choose fixed messages.
  const reason = details.filter((value) => typeof value === "string").join(" ").toLowerCase();
  if (/codex_plan_gated_model|model_not_found|unsupported_model|no available openai accounts supporting model|(?:do not|does not|don't|doesn't|not) have access to.*model|model.*(?:not supported|unavailable|no access)/.test(reason)) {
    return "当前图片编排模型不可用或账号无权限，请检查模型配置与账号授权。";
  }
  if (/insufficient[_ ]quota|quota|insufficient[_ ](?:balance|credit)|余额|额度不足/.test(reason)) return "上游账户额度不足，请检查服务额度。";
  if (/rate.?limit|too many requests|\b429\b/.test(reason)) return "图片生成接口达到临时速率限制，请稍后重试。";
  if (/timeout|timed?[_ ]?out|deadline/.test(reason)) return "图片生成响应超时，上游任务可能仍在处理中，请稍后检查后重试。";
  if (interrupted || /\beof\b|stream[_ ]read[_ ]error|connection.*(?:closed|reset)|socket|terminated/.test(reason)) {
    return "图片生成连接意外断开，上游任务可能仍在处理中，请稍后检查后重试。";
  }
  if (/content_filter|moderation/.test(reason)) return "图片生成未通过上游内容检查，请调整生成要求后重试。";
  if (/max_output_tokens|context_length/.test(reason)) return "图片生成未完成：上游达到处理上限，请减少本次内容后重试。";
  return "图片生成未完整完成，请稍后重试。";
}

function hasResponsesFailure(payload: ResponsesImagePayload) {
  const response = payload.response ?? payload;
  return Boolean(payload.error || response.error)
    || ["error", "response.failed", "response.incomplete"].includes(payload.type ?? "")
    || ["failed", "incomplete", "cancelled"].includes(response.status ?? "");
}

function normalizeResponsesImagePayload(payload: ResponsesImagePayload): ImageResponse {
  const response = payload.response ?? payload;
  if (hasResponsesFailure(payload) || response.status && response.status !== "completed") {
    return { data: [], error: imageStreamErrorMessage(payload) };
  }
  const output = Array.isArray(response.output) ? response.output : [];
  if (output.some((item) => item.type === "image_generation_call" && item.status && item.status !== "completed")) {
    return { data: [], error: imageStreamErrorMessage(payload) };
  }
  const data = output
    .filter((item) => item.type === "image_generation_call" && (item.result || item.image_url))
    .map((item) => ({
      b64_json: item.result,
      url: item.image_url,
      ...(typeof item.revised_prompt === "string" ? { revised_prompt: item.revised_prompt.slice(0, MAX_REVISED_PROMPT_CHARACTERS), ...(item.revised_prompt.length > MAX_REVISED_PROMPT_CHARACTERS ? { revised_prompt_truncated: true } : {}) } : {}),
      ...(reportedMetadata(item.model) ? { model: reportedMetadata(item.model) } : {}),
      ...(reportedMetadata(item.size) ? { size: reportedMetadata(item.size) } : {}),
      ...(reportedMetadata(item.quality) ? { quality: reportedMetadata(item.quality) } : {}),
    }));
  return { data, ...(reportedMetadata(response.model) ? { reportedOrchestrationModel: reportedMetadata(response.model) } : {}), ...(data.length ? {} : { error: IMAGE_MESSAGES.emptyResponse }) };
}

export function parseResponsesImageResponse(rawBody: string): ImageResponse {
  const jsonPayload = parseJsonObject(rawBody);
  if (jsonPayload) return normalizeResponsesImagePayload(jsonPayload);

  const events = rawBody
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]")
    .map(parseJsonObject)
    .filter((payload): payload is ResponsesImagePayload => Boolean(payload));

  const failure = [...events].reverse().find(hasResponsesFailure);
  if (failure) return { data: [], error: imageStreamErrorMessage(failure) };
  const completed = [...events].reverse().find((payload) => payload.type === "response.completed");
  if (!completed) return { data: [], error: imageStreamErrorMessage(undefined, true) };
  return normalizeResponsesImagePayload(completed);
}

async function callImageApi(
  endpoint: string,
  createOptions: () => RequestInit,
  timeoutMs: number,
  parseResponse: (rawBody: string) => ImageResponse = (rawBody) => {
    const parsed = rawBody ? (JSON.parse(rawBody) as unknown) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as ImageResponse) : { error: IMAGE_MESSAGES.unparseable };
  },
  retryPolicy?: ImageRequest["retryPolicy"],
): Promise<ImageApiResult> {
  let result: ImageApiResult = { ok: false, status: 502, data: { error: IMAGE_MESSAGES.failed } };
  const usesResponses = parseResponse === parseResponsesImageResponse;

  const maxAttempts = retryPolicy === "never" ? 1 : 2;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let responseStreamStarted = false;
    try {
      const response = await fetch(endpoint, { ...createOptions(), cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      responseStreamStarted = usesResponses && response.ok;
      const rawBody = await response.text();
      let data: ImageResponse;

      try {
        data = parseResponse(rawBody);
      } catch {
        data = { error: response.status === 404 ? IMAGE_MESSAGES.gatewayNotReady : `${IMAGE_MESSAGES.unparseable}（HTTP ${response.status}）` };
      }

      if (responseStreamStarted && (data.error || !data.data?.length)) {
        // HTTP 200 only confirms that SSE headers were sent. A failed/truncated
        // stream may already have started paid generation, so never resubmit it.
        return { ok: false, status: 502, data, retryAllowed: false };
      }
      result = { ok: response.ok, status: response.status, data };
      if (response.ok || (response.status < 500 && !isTemporarilyUnavailable(getRawError(data)))) return result;
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      if (responseStreamStarted) {
        const detail = error instanceof Error ? error.message : "";
        return { ok: false, status: timedOut ? 504 : 502, data: { error: imageStreamErrorMessage({ error: timedOut ? "timeout" : detail }, !timedOut) }, retryAllowed: false };
      }
      result = { ok: false, status: 504, data: { error: timedOut ? "图片生成等待时间过长，上游任务可能仍在处理中，请稍后重试。" : IMAGE_MESSAGES.failed } };
      if (timedOut) return result;
    }
    if (attempt + 1 < maxAttempts) await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return result;
}

async function callConfiguredImageApi(
  config: ServerConfig,
  requestModel: string,
  prompt: string,
  size: string,
  referenceImages: ParsedReferenceImage[],
  count = 1,
  promptProfile?: ImagePromptProfile,
  retryPolicy?: ImageRequest["retryPolicy"],
  mask?: Blob,
) {
  if (config.imageApiStyle === "responses") {
    const request = await createResponsesRequest(
      config.openaiApiKey!,
      config.imageOrchestrationModel,
      requestModel,
      prompt,
      size,
      config.imageQuality,
      config.imageReasoningEffort,
      referenceImages,
      promptProfile,
      mask,
    );
    return callImageApi(
      `${config.openaiBaseUrl}/responses`,
      () => request,
      config.imageUpstreamTimeoutMs,
      parseResponsesImageResponse,
      retryPolicy,
    );
  }

  if (referenceImages.length) {
    return callImageApi(
      `${config.openaiBaseUrl}/images/edits`,
      () => createEditRequest(config.openaiApiKey!, requestModel, prompt, size, config.imageQuality, referenceImages, count, mask),
      config.imageUpstreamTimeoutMs,
      undefined,
      retryPolicy,
    );
  }

  return callImageApi(
    `${config.openaiBaseUrl}/images/generations`,
    () => createGenerationRequest(config.openaiApiKey!, requestModel, prompt, size, config.imageQuality, count),
    config.imageUpstreamTimeoutMs,
    undefined,
    retryPolicy,
  );
}

async function callImageApiWithModelFallback(model: string, fallbackModel: string, callWithModel: (requestModel: string) => Promise<ImageApiResult>): Promise<ImageApiModelResult> {
  const result = await callWithModel(model);
  const rawError = getRawError(result.data);
  const shouldFallback =
    isImageGenerationToolChoiceError(rawError) ||
    isTemporarilyUnavailable(rawError) ||
    result.status === 429 ||
    result.status >= 500;
  if (!result.ok && result.retryAllowed !== false && fallbackModel && shouldFallback) {
    const fallbackResult = await callWithModel(fallbackModel);
    return { result: fallbackResult, model: fallbackModel };
  }
  return { result, model };
}

async function bufferFromImageUrl(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(90_000) });
  if (!response.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

async function prepareImageBuffer(buffer: Buffer, outputLongEdge?: 3840) {
  const metadata = await sharp(buffer).metadata();
  if (!metadata.width || !metadata.height) throw new Error("无法读取上游成图的实际像素尺寸。");
  const rotated = metadata.orientation !== undefined && metadata.orientation >= 5 && metadata.orientation <= 8;
  const width = rotated ? metadata.height : metadata.width;
  const height = rotated ? metadata.width : metadata.height;

  const scale = outputLongEdge && Math.max(width, height) < outputLongEdge ? outputLongEdge / Math.max(width, height) : 1;
  const outputWidth = Math.round(width * scale);
  const outputHeight = Math.round(height * scale);
  const output = scale > 1
    ? await sharp(buffer).rotate().resize(outputWidth, outputHeight, { kernel: "lanczos3" }).png().toBuffer()
    : buffer;
  return {
    buffer: output,
    width: outputWidth,
    height: outputHeight,
    originalWidth: width,
    originalHeight: height,
    upscaled: scale > 1,
  };
}

async function persistImageBuffer(buffer: Buffer, targetSize: string, quality: { requestedQuality: string; reportedQuality?: string }, outputLongEdge?: 3840): Promise<PersistedImage> {
  const filename = `${randomUUID()}.png`;
  const prepared = await prepareImageBuffer(buffer, outputLongEdge);
  await mkdir(generatedImagesDir, { recursive: true });
  await writeFile(path.join(generatedImagesDir, filename), prepared.buffer);
  await writeImageDeliveryMetadata(`/generated-images/${filename}`, prepared.buffer, { width: prepared.width, height: prepared.height, originalWidth: prepared.originalWidth, originalHeight: prepared.originalHeight, upscaled: prepared.upscaled, requestedSize: targetSize, ...quality });
  return { url: `/generated-images/${filename}`, width: prepared.width, height: prepared.height, originalWidth: prepared.originalWidth, originalHeight: prepared.originalHeight, upscaled: prepared.upscaled };
}

function imageRequestDiagnostics(config: ServerConfig, model: string, size: string, hasReferences: boolean): Omit<ImageDiagnostics, "actualSize"> {
  return {
    route: config.imageApiStyle === "responses" ? "/responses" : hasReferences ? "/images/edits" : "/images/generations",
    requestedModel: model,
    ...(config.imageApiStyle === "responses" ? { requestedOrchestrationModel: config.imageOrchestrationModel } : {}),
    requestedSize: size,
    requestedQuality: config.imageQuality,
  };
}

async function imageUrlsFromResponse(data: ImageResponse, size: string, requestDiagnostics: Omit<ImageDiagnostics, "actualSize">, outputLongEdge?: 3840): Promise<PersistedImage[]> {
  return (
    await Promise.all(
      (data.data ?? []).map(async (item): Promise<PersistedImage | null> => {
        const buffer = item.b64_json ? Buffer.from(item.b64_json, "base64") : item.url ? await bufferFromImageUrl(item.url) : null;
        if (!buffer) return null;
        const reportedQuality = reportedMetadata(item.quality) ?? reportedMetadata(data.quality);
        const image = await persistImageBuffer(buffer, size, { requestedQuality: requestDiagnostics.requestedQuality, reportedQuality }, outputLongEdge);
        const revisedPrompt = typeof item.revised_prompt === "string" ? item.revised_prompt.slice(0, MAX_REVISED_PROMPT_CHARACTERS) : undefined;
        const reportedModel = reportedMetadata(item.model) ?? reportedMetadata(data.model);
        const reportedSize = reportedMetadata(item.size) ?? reportedMetadata(data.size);
        const diagnostics: ImageDiagnostics = {
          ...requestDiagnostics,
          actualSize: image.originalWidth && image.originalHeight ? `${image.originalWidth}x${image.originalHeight}` : null,
          ...(reportedModel ? { reportedModel } : {}),
          ...(data.reportedOrchestrationModel ? { reportedOrchestrationModel: data.reportedOrchestrationModel } : {}),
          ...(reportedSize ? { reportedSize } : {}),
          ...(reportedQuality ? { reportedQuality } : {}),
          ...(item.revised_prompt_truncated || typeof item.revised_prompt === "string" && item.revised_prompt.length > MAX_REVISED_PROMPT_CHARACTERS ? { revisedPromptTruncated: true } : {}),
        };
        return { ...image, diagnostics, ...(revisedPrompt !== undefined ? { revisedPrompt } : {}) };
      }),
    )
  ).filter((item): item is PersistedImage => Boolean(item));
}

async function runWithConcurrency<T>(tasks: Array<() => Promise<T>>, limit: number) {
  const results: T[] = [];
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (nextIndex < tasks.length) {
        const taskIndex = nextIndex;
        nextIndex += 1;
        results[taskIndex] = await tasks[taskIndex]!();
      }
    }),
  );
  return results;
}

type TaskOutcome =
  | { images: PersistedImage[]; usedReference: boolean; fallbackUsed: boolean; model: string; error?: undefined; status?: undefined }
  | { images: PersistedImage[]; usedReference: boolean; fallbackUsed: boolean; model: string; error: string; status: number };

export class ImageHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ImageHttpError";
    this.status = status;
  }
}

export async function eraseCanvasImage(input: ReferenceImageInput, selection: CanvasEraseSelection, config: ServerConfig) {
  ensureConfigValidOnce(config);
  if (!config.openaiApiKey) throw new ImageHttpError(500, IMAGE_MESSAGES.missingKey);
  const source = await imageInputToReference(input);
  if (!source) throw new ImageHttpError(400, IMAGE_MESSAGES.invalidReference);
  const edit = await prepareCanvasErase(source, selection);
  const replacement = selection.replacementText?.trim();
  const instruction = replacement
    ? `结合笔迹的位置、原图和用户描述，判断要修改的是整个物体、某个部件还是表面细节。沿目标的实际轮廓完成修改，可以延伸到笔迹之外。更换物体时，处理新旧轮廓之间露出的背景、前后遮挡、接触阴影和倒影，使光向、透视和纹理衔接自然。局部改色、改字或改图案时，保留其余结构和材质。透明蒙版提供衔接空间，保留其中无关的物体、文字和背景细节。原图有透明背景时，保留新轮廓外的透明度。\n用户的修改要求：\n${replacement}`
    : `${eraseImagePrompt} 透明蒙版提供可调整的空间，按实际需要局部修复。`;
  const prompt = `第一张是要编辑的干净原图，第二张是同一画面的定位图，紫色笔迹指认目标。以第一张为底图，保持机位和构图，对齐输出完整方形图，去掉所有笔迹标记。\n${instruction}`;
  const result = await callConfiguredImageApi(config, config.imageModel, prompt, edit.size, [edit.reference, edit.guide], 1, undefined, "never", edit.mask);
  if (!result.ok) throw new ImageHttpError(result.status, getImageErrorMessage(getRawError(result.data), IMAGE_MESSAGES.failed));
  const item = result.data.data?.[0];
  const output = item?.b64_json ? Buffer.from(item.b64_json, "base64") : item?.url ? await bufferFromImageUrl(item.url) : null;
  if (!output) throw new ImageHttpError(502, IMAGE_MESSAGES.emptyResponse);
  return persistImageBuffer(await edit.merge(output), edit.size, { requestedQuality: config.imageQuality });
}

export async function generateImages(body: ImageRequest, config = readServerConfig()): Promise<ImageResult> {
  const prompt = body.prompt?.trim();
  if (!prompt) throw new ImageHttpError(400, IMAGE_MESSAGES.missingPrompt);
  if (body.outputLongEdge !== undefined && body.outputLongEdge !== 3840) throw new ImageHttpError(400, "输出尺寸无效。");

  const rawReferenceImages = body.referenceImages?.filter((image) => image.dataUrl) ?? [];
  if (rawReferenceImages.length > 16) throw new ImageHttpError(400, "最多使用16张参考图。");
  const referenceImages = (await Promise.all(rawReferenceImages.map(imageInputToReference))).filter((image): image is ParsedReferenceImage => Boolean(image));

  if (rawReferenceImages.length !== referenceImages.length || body.requireReference && !referenceImages.length) {
    throw new ImageHttpError(400, IMAGE_MESSAGES.invalidReference);
  }

  const profiledPrompt = body.promptProfile === VISUAL_WORKBENCH_PROMPT_PROFILE
    ? buildVisualWorkbenchImagePrompt(prompt, rawReferenceImages)
    : buildReferenceImageRolePrompt(prompt, rawReferenceImages);

  const retryPolicy = body.retryPolicy === "never" ? "never" : undefined;
  const fallbackModel = retryPolicy === "never" ? "" : config.imageFallbackModel;
  ensureConfigValidOnce(config);
  if (!config.openaiApiKey) throw new ImageHttpError(500, IMAGE_MESSAGES.missingKey);

  const size = resolveImageSize(profiledPrompt, body.sizePreset, body.size ?? config.imageSize, body.aspect);
  const count = clampImageCount(body.count ?? getCountFromPrompt(prompt) ?? 1);

  const images: PersistedImage[] = [];
  let usedReference = false;
  let fallbackUsed = false;

  // Batch path: ask the API for `count` images in one call when there are no
  // references. With references we still try a single edits call first.
  if (count > 1 && config.imageApiStyle === "images" && retryPolicy !== "never") {
    const batchPrompt = enhanceBatchPrompt(addResolutionInstruction(profiledPrompt, size, body.sizePreset), count);

    if (referenceImages.length) {
      const { result: editResult, model: editModel } = await callImageApiWithModelFallback(config.imageModel, config.imageFallbackModel, (requestModel) =>
        callConfiguredImageApi(config, requestModel, batchPrompt, size, referenceImages, count, body.promptProfile),
      );
      if (editResult.ok) {
        images.push(...(await imageUrlsFromResponse(editResult.data, size, imageRequestDiagnostics(config, editModel, size, true), body.outputLongEdge)));
        if (images.length >= count) return toResult(images.slice(0, count), editModel, size, true, editModel !== config.imageModel, config);
        usedReference = images.length > 0;
      }
      fallbackUsed = !editResult.ok || editModel !== config.imageModel;
    } else {
      const { result: generationResult, model: generationModel } = await callImageApiWithModelFallback(config.imageModel, config.imageFallbackModel, (requestModel) =>
        callConfiguredImageApi(config, requestModel, batchPrompt, size, [], count, body.promptProfile),
      );
      if (generationResult.ok) {
        images.push(...(await imageUrlsFromResponse(generationResult.data, size, imageRequestDiagnostics(config, generationModel, size, false), body.outputLongEdge)));
        if (images.length >= count) return toResult(images.slice(0, count), generationModel, size, false, generationModel !== config.imageModel, config);
      }
    }
  }

  // Per-image concurrent generation fills any remaining slots. Each image is
  // an independent task so a single failure does not poison the whole batch.
  const concurrentLimit = Math.max(1, Math.min(10, typeof body.concurrency === "number" && Number.isFinite(body.concurrency) ? Math.floor(body.concurrency) : config.imageConcurrency));
  const existingImageCount = images.length;
  const remainingCount = Math.max(0, count - existingImageCount);

  const tasks = Array.from({ length: remainingCount }, (_, taskIndex) => async (): Promise<TaskOutcome> => {
    const finalPrompt = enhancePrompt(addResolutionInstruction(profiledPrompt, size, body.sizePreset), count, existingImageCount + taskIndex + 1);
    let taskFallbackUsed = false;

    if (referenceImages.length) {
      const { result: editResult, model: editModel } = await callImageApiWithModelFallback(config.imageModel, fallbackModel, (requestModel) =>
        callConfiguredImageApi(config, requestModel, finalPrompt, size, referenceImages, 1, body.promptProfile, retryPolicy),
      );
      if (editResult.ok) return { images: await imageUrlsFromResponse(editResult.data, size, imageRequestDiagnostics(config, editModel, size, true), body.outputLongEdge), usedReference: true, fallbackUsed: editModel !== config.imageModel, model: editModel };
      if (body.requireReference || retryPolicy === "never" || editResult.retryAllowed === false) return { images: [], usedReference: false, fallbackUsed: editModel !== config.imageModel, model: editModel, error: getImageErrorMessage(getRawError(editResult.data), IMAGE_MESSAGES.failed), status: editResult.status };
      taskFallbackUsed = true;
    }

    const { result: generationResult, model: generationModel } = await callImageApiWithModelFallback(config.imageModel, fallbackModel, (requestModel) =>
      callConfiguredImageApi(config, requestModel, finalPrompt, size, [], 1, body.promptProfile, retryPolicy),
    );

    if (!generationResult.ok) {
      return { images: [], usedReference: false, fallbackUsed: taskFallbackUsed || generationModel !== config.imageModel, model: generationModel, error: getImageErrorMessage(getRawError(generationResult.data), IMAGE_MESSAGES.failed), status: generationResult.status };
    }

    return { images: await imageUrlsFromResponse(generationResult.data, size, imageRequestDiagnostics(config, generationModel, size, false), body.outputLongEdge), usedReference: false, fallbackUsed: taskFallbackUsed || generationModel !== config.imageModel, model: generationModel };
  });

  const taskResults = await runWithConcurrency(tasks, concurrentLimit);
  taskResults.forEach((result) => {
    images.push(...result.images);
    usedReference = usedReference || result.usedReference;
    fallbackUsed = fallbackUsed || result.fallbackUsed;
  });

  if (!images.length) {
    const firstError = taskResults.find((result): result is TaskOutcome & { error: string } => Boolean(result.error));
    if (firstError) throw new ImageHttpError(firstError.status ?? 502, firstError.error);
    throw new ImageHttpError(502, IMAGE_MESSAGES.emptyResponse);
  }

  return toResult(images.slice(0, count), taskResults.find((result) => result.model)?.model ?? config.imageModel, size, usedReference, fallbackUsed, config);
}

function getCountFromPrompt(prompt: string) {
  const arabicMatch = prompt.match(/(?:生成|出|做|画|制作)?\s*(\d{1,2})\s*(?:张|个|幅)/);
  if (arabicMatch) return clampImageCount(Number(arabicMatch[1]));
  return undefined;
}

function toResult(images: PersistedImage[], model: string, size: string, usedReference: boolean, fallbackUsed: boolean, config: ServerConfig): ImageResult {
  const imageUrls = images.map((image) => image.url);
  return {
    imageUrl: imageUrls[0]!,
    imageUrls,
    images,
    model,
    orchestrationModel: config.imageApiStyle === "responses" ? config.imageOrchestrationModel : null,
    apiStyle: config.imageApiStyle,
    size,
    usedReference,
    fallbackUsed,
    upscaled: images.some((image) => image.upscaled),
  };
}

/** Wraps generateImages for routes: converts ImageHttpError into the same shape
 *  the client already expects. */
export async function generateImagesForRoute(body: ImageRequest) {
  try {
    const config = readServerConfig();
    if (body.canvasModelKey !== undefined) {
      try { config.imageModel = await resolveGptCanvasModel("image", body.canvasModelKey); }
      catch { throw new ImageHttpError(400, "所选图片模型当前不可用，请重新选择模型。"); }
      config.imageFallbackModel = "";
    }
    return { ok: true as const, result: await generateImages(body, config) };
  } catch (error) {
    if (error instanceof ImageHttpError) return { ok: false as const, status: error.status, error: error.message };
    const message = describeRequestError(error, { timeoutMessage: "图片生成超时，请稍后重试。", genericMessage: IMAGE_MESSAGES.unknown });
    return { ok: false as const, status: 500, error: message };
  }
}

/** Re-exported so the chat-side reference prompt builder stays in one place. */
export { buildReferenceImageRolePrompt };
