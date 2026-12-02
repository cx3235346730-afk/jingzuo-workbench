import {
  createVideoProject,
  findNodeKey,
  LibtvCliError,
  normalizeVideoSettings,
  parseJsonOutput,
  resolveVideoModelRuntime,
  runLibtv,
  sanitizeName,
  uploadReferences,
  ensureTempDir,
  type VideoDraftSettingsInput,
} from "./libtv";
import { createHash } from "node:crypto";
import { buildVideoCanvasName, buildVideoNodeTitle, cleanVideoOutputTitle, makeUniqueVideoOutputTitle } from "@/lib/video/batch";
import { buildVideoGenerationPrompt } from "@/lib/video/generation-prompt";
import { getVideoModelDurationError } from "@/lib/video/model-catalog";
import { allowedQualities, allowedRatios, modelNameByKey } from "./libtv";
import { resolveScriptReferenceImages } from "./script-reference-input";
import { createScriptSubmissionGuard, ScriptSubmissionConflict } from "./script-submission";
import { toVideoPollingUpdate } from "@/lib/video/polling";
import { createVideoGenerationQueue, resolveVideoGenerationConcurrency } from "./generation-queue";
import { isRetryableVideoRecordFileError, readVideoRecords, updateVideoRecords, writeVideoRecord, type VideoRecord } from "./records";
import { getVideoRetryBlockReason, prepareVideoRecordRetry } from "./retry";
import { VideoReferenceAssetError } from "./reference-assets";
import { cancelVideoDispatch, readVideoDispatch, startVideoDispatch, waitForVideoDispatchReceipt } from "./generation-dispatch";
import { getVideoNodeState, type VideoNodeState } from "./node-state";

type VideoReferenceInput = { name?: string; dataUrl?: string; referenceId?: string; mimeType?: string };

export type GenerateVideoRequest = {
  clientDraftId?: string;
  productName?: string;
  title?: string;
  prompt?: string;
  settings?: VideoDraftSettingsInput;
  referenceImages?: VideoReferenceInput[];
  promptProfile?: "script-segment";
};

export type GenerateVideoBatchRequest = {
  clientBatchId?: string;
  productName?: string;
  videos?: Array<{
    clientDraftId?: string;
    title?: string;
    prompt?: string;
    settings?: VideoDraftSettingsInput;
    promptProfile?: "script-segment";
  }>;
  settings?: VideoDraftSettingsInput;
  referenceImages?: VideoReferenceInput[];
};

export type GenerateVideoResult = { record: VideoRecord; node: unknown; submittedNode: unknown };
export type GenerateVideoBatchResult = { records: VideoRecord[]; projectUuid: string; projectName: string };
export type CancelVideoResult = { record: VideoRecord; nodeDeleted: boolean };
export type RetryVideoResult = { record: VideoRecord; submittedNode: unknown };

export class VideoHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "VideoHttpError";
    this.status = status;
  }
}

let lastVideoStamp = 0;
const activeVideoBatchSetups = new Map<string, AbortController>();
const videoGenerationRuntimeKey = Symbol.for("qyh.video-generation.runtime");

type VideoGenerationRuntime = {
  activeVideoGenerations: Map<string, AbortController>;
  queue: ReturnType<typeof createVideoGenerationQueue>;
};

function getOrCreateVideoGenerationRuntime(
  store: Record<PropertyKey, unknown> = globalThis as Record<PropertyKey, unknown>,
): VideoGenerationRuntime {
  const existing = store[videoGenerationRuntimeKey];
  if (existing && typeof existing === "object") return existing as VideoGenerationRuntime;

  const runtime: VideoGenerationRuntime = {
    activeVideoGenerations: new Map<string, AbortController>(),
    queue: createVideoGenerationQueue(resolveVideoGenerationConcurrency(process.env.VIDEO_GENERATION_MAX_CONCURRENCY)),
  };
  store[videoGenerationRuntimeKey] = runtime;
  return runtime;
}

const videoGenerationRuntime = getOrCreateVideoGenerationRuntime();
const activeVideoGenerations = videoGenerationRuntime.activeVideoGenerations;

function nextVideoStamp() {
  const now = Date.now();
  lastVideoStamp = Math.max(now, lastVideoStamp + 1);
  return lastVideoStamp;
}

function getVideoMode(settings: VideoDraftSettingsInput) {
  return settings.modeLabel ?? (settings.mode === "creative"
    ? "创意"
    : settings.mode === "replicate"
      ? "复刻"
      : settings.mode === "split"
        ? "分裂"
        : settings.mode === "custom"
          ? "自定义"
          : settings.mode === "tvc"
            ? "TVC"
            : "创意");
}

function getReferenceLabel(uploaded: Array<{ mediaType: "image" | "video" }>, modeType: string) {
  const hasVideo = uploaded.some((item) => item.mediaType === "video");
  return hasVideo
    ? modeType === "mixed2video" ? "参考视频与产品图片" : "参考视频"
    : uploaded.length ? "产品参考图" : "已确认脚本";
}

function launchVideoGeneration(record: VideoRecord, args: string[]) {
  const submittedNode = { nodeName: record.libtvNodeName, projectUuid: record.libtvProjectUuid, status: "submitted" };
  if (activeVideoGenerations.get(record.id) && !activeVideoGenerations.get(record.id)!.signal.aborted) return submittedNode;
  const abortController = new AbortController();
  activeVideoGenerations.set(record.id, abortController);

  videoGenerationRuntime.queue.enqueue(async () => {
    try {
      if (abortController.signal.aborted) return;
      const latestRecord = (await readVideoRecords()).find((item) => item.id === record.id);
      if (latestRecord?.status !== "submitted" || latestRecord.attempts !== record.attempts) return;
      // Query before any chargeable operation. Existing accepted tasks are adopted;
      // only an explicit retry may replace a terminal failed task.
      const before = await readGeneratedNode(record.libtvProjectUuid, record.libtvNodeName);
      if (before.videoUrl || before.taskId && (before.taskStatus !== 3 || (record.attempts ?? 1) <= 1)) {
        await applyVideoNodeState(record, before);
        return;
      }
      if (!await startVideoDispatch(record, args)) return;
      if (abortController.signal.aborted) { await cancelVideoDispatch(record); return; }
      await updateVideoRecords(records => records.map(item => item.id === record.id && item.status === "submitted" && item.attempts === record.attempts
        ? { ...item, generationState: "submitting" as const } : item));
      const result = await waitForVideoDispatchReceipt({
        signal: abortController.signal,
        readState: () => readVideoDispatch(record),
        readReceipt: async () => {
          const node = await readGeneratedNode(record.libtvProjectUuid, record.libtvNodeName).catch(() => undefined);
          return node?.videoUrl || node?.taskId && node.taskId !== before.taskId ? node : undefined;
        },
      });
      if (result.receipt) await applyVideoNodeState(record, result.receipt);
      else if (result.state?.phase === "finished" && result.state.exitCode !== 0) {
        const node = await readGeneratedNode(record.libtvProjectUuid, record.libtvNodeName);
        if (node.taskId && node.taskId !== before.taskId) await applyVideoNodeState(record, node);
        else await markVideoDispatchFailure(record, result.state.stderr);
      }
    } catch (error) {
      const latestRecord = await readVideoRecords()
        .then((records) => records.find((item) => item.id === record.id))
        .catch(() => undefined);
      if (latestRecord?.status === "cancelled" || abortController.signal.aborted || isRetryableVideoRecordFileError(error)) return;
      // Once a durable observer exists, a local read/transport failure must not
      // mark an accepted remote task failed or provoke a duplicate submission.
      if (await readVideoDispatch(record).catch(() => undefined)) return;
      await markVideoDispatchFailure(record, error instanceof Error ? error.message : undefined).catch(() => undefined);
    } finally {
      if (activeVideoGenerations.get(record.id) === abortController) activeVideoGenerations.delete(record.id);
    }
  });

  return submittedNode;
}

async function markVideoDispatchFailure(record: VideoRecord, reason?: string) {
  const error = reason?.replace(/\u001b\[[0-9;]*m/g, "").trim().split(/\r?\n/).slice(-6).join("\n") || "视频任务提交失败，请重试这条视频。";
  await updateVideoRecords(records => records.map(item => item.id === record.id && item.status === "submitted" && item.attempts === record.attempts
    ? { ...item, status: "failed" as const, generationState: undefined, error } : item));
}

async function applyVideoNodeState(record: VideoRecord, node: VideoNodeState) {
  await updateVideoRecords(records => records.map(item => {
    if (item.id !== record.id || item.attempts !== record.attempts || item.status === "cancelled" || item.status === "completed") return item;
    const patch: Partial<VideoRecord> = {
      ...(node.nodeKey ? { libtvNodeKey: node.nodeKey } : {}),
      ...(node.taskId ? { taskId: node.taskId, generationState: "running", generationStartedAt: item.generationStartedAt ?? Date.now() } : {}),
      ...(node.progressPercent !== undefined ? { progressPercent: node.progressPercent } : {}),
      ...(node.error ? { status: "failed", generationState: undefined, error: node.error } : {}),
      ...(node.videoUrl ? { videoUrl: node.videoUrl, source: node.videoUrl, status: "completed", generationState: undefined, progressPercent: 100, error: undefined } : {}),
    };
    return Object.entries(patch).some(([key, value]) => item[key as keyof VideoRecord] !== value) ? { ...item, ...patch } : item;
  }));
}

/** Reuses the existing LibTV node and canvas instead of creating duplicate
 * projects or uploading product references again. The state transition is
 * persisted before the background CLI process starts, so polling can recover
 * the task if the request or browser closes immediately afterwards. */
export async function retryVideoGeneration(recordId: string): Promise<RetryVideoResult> {
  const record = (await readVideoRecords()).find((item) => item.id === recordId);
  if (!record) throw new VideoHttpError(404, "没有找到该视频任务。");
  const blockReason = getVideoRetryBlockReason(record);
  if (blockReason) throw new VideoHttpError(409, blockReason);

  let retriedRecord: VideoRecord | undefined;
  await updateVideoRecords((records) => records.map((item) => {
    if (item.id !== record.id) return item;
    const latestBlockReason = getVideoRetryBlockReason(item);
    if (latestBlockReason) return item;
    retriedRecord = prepareVideoRecordRetry(item);
    return retriedRecord;
  }));
  if (!retriedRecord) throw new VideoHttpError(409, "该视频任务状态已变化，请刷新后再试。");

  activeVideoGenerations.get(record.id)?.abort();
  await cancelVideoDispatch(record);
  const submittedNode = launchVideoGeneration(retriedRecord, [
    "node",
    retriedRecord.libtvNodeName,
    "-p",
    retriedRecord.libtvProjectUuid,
    "--run",
  ]);
  return { record: retriedRecord, submittedNode };
}

/** Claims the pending record before stopping the CLI process. The generation
 *  completion path only writes submitted records, so a late result can never
 *  overwrite an accepted cancellation. */
export async function cancelVideoGeneration(recordId: string): Promise<CancelVideoResult> {
  const record = (await readVideoRecords()).find((item) => item.id === recordId);
  if (!record) throw new VideoHttpError(404, "没有找到该视频任务。");
  if (record.status === "completed" || record.videoUrl) throw new VideoHttpError(409, "视频已经生成完成，无法取消。");
  if (record.status === "cancelled") return { record, nodeDeleted: true };

  let cancelledRecord: VideoRecord | undefined;
  let rejectionMessage = "";
  await updateVideoRecords((records) => records.map((item) => {
    if (item.id !== record.id) return item;
    if (item.status === "completed" || item.videoUrl) {
      rejectionMessage = "视频已在取消过程中生成完成，未覆盖完成结果。";
      return item;
    }
    if (item.status === "cancelled") {
      cancelledRecord = item;
      return item;
    }
    if (item.status !== "submitted") {
      rejectionMessage = "该视频当前不在生成中，无法取消。";
      return item;
    }
    cancelledRecord = { ...item, status: "cancelled", error: "已取消生成。" };
    return cancelledRecord;
  }));
  if (!cancelledRecord) throw new VideoHttpError(409, rejectionMessage || "该视频当前无法取消。");

  activeVideoGenerations.get(record.id)?.abort();
  let nodeDeleted = false;
  await cancelVideoDispatch(record);
  try {
    await runLibtv(["node", "delete", record.libtvNodeKey || record.libtvNodeName, "-p", record.libtvProjectUuid]);
    nodeDeleted = true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/找不到|不存在|not found|no matching/i.test(message)) nodeDeleted = true;
  }

  return { record: cancelledRecord, nodeDeleted };
}

export function cancelVideoBatchSetup(batchId: string) {
  const abortController = activeVideoBatchSetups.get(batchId);
  if (!abortController) return false;
  abortController.abort();
  return true;
}

async function readGeneratedNode(projectUuid: string, nodeName: string): Promise<VideoNodeState> {
  const { stdout } = await runLibtv(["node", nodeName, "-p", projectUuid], { timeoutMs: 15_000 });
  return getVideoNodeState(parseJsonOutput<unknown>(stdout));
}

async function updateSubmittedRecord(recordId: string, projectUuid: string, nodeName: string) {
  const record = (await readVideoRecords()).find(item => item.id === recordId);
  if (!record || record.status !== "submitted" && !(record.status === "failed" && /EPERM.*(?:rename|qyh-video-records)/i.test(record.error ?? ""))) return;
  const node = await readGeneratedNode(projectUuid, nodeName);
  const previousFailure = node.taskStatus === 3 && (record.attempts ?? 1) > 1 && !record.taskId && record.generationState !== "running";
  if (!previousFailure) await applyVideoNodeState(record, node);
  if (node.videoUrl || node.error && !previousFailure) return;
  const dispatch = await readVideoDispatch(record);
  if ((!node.taskId || previousFailure) && dispatch?.phase === "finished" && dispatch.exitCode !== 0) {
    await markVideoDispatchFailure(record, dispatch.stderr);
  } else if ((!node.taskId || previousFailure) && !dispatch && node.nodeKey && record.status === "submitted" && Date.now() - (record.lastSubmittedAt ?? record.createdAt) < 24 * 60 * 60 * 1000) {
    // Resume only a staged node with no upstream task. Never rerun a video that
    // already has a task ID, regardless of how slowly its provider is rendering.
    launchVideoGeneration(record, ["node", node.nodeKey, "-p", projectUuid, "--run"]);
  }
}

/** Refreshes recent background submissions so GET callers receive the final MP4
 *  without opening LibTV manually. Errors are isolated per record. */
export async function refreshSubmittedVideos(recordIds: string[] = []) {
  const records = await readVideoRecords();
  const requestedIds = new Set(recordIds);
  const scopedRecords = requestedIds.size ? records.filter((record) => requestedIds.has(record.id)) : records;
  const pending = scopedRecords.filter((record) => (
    record.status === "submitted"
      || (record.status === "failed" && /EPERM.*(?:rename|qyh-video-records)/i.test(record.error ?? ""))
  ) && !record.videoUrl).slice(0, 20);

  await Promise.all(pending.map(async (record) => {
    try {
      await updateSubmittedRecord(record.id, record.libtvProjectUuid, record.libtvNodeName);
    } catch {
      // A missing/not-yet-created node is expected while its background CLI task starts.
    }
  }));

  const refreshed = await readVideoRecords();
  return requestedIds.size ? refreshed.filter((record) => requestedIds.has(record.id)) : refreshed;
}

/** Polling clients only need status fields. Returning a compact payload avoids
 *  repeatedly sending stored reference-image data URLs back to the browser. */
export async function refreshSubmittedVideoStatuses(recordIds: string[]) {
  const records = await refreshSubmittedVideos(recordIds);
  return records.map(toVideoPollingUpdate);
}

/** Generates one LibTV video from the current prompt, references, and controls.
 *
 *  Only the 视频 tab calls this (主图/详情页/工作流 use the image API).
 *  Model, duration, ratio, and quality are forwarded through the CLI model
 *  schema. Replicate mode requires a reference video and a product image.
 */
const submitScriptOnce = createScriptSubmissionGuard<GenerateVideoResult>();

function validateScriptVideoSettings(settings: VideoDraftSettingsInput) {
  if (!Object.hasOwn(modelNameByKey, settings.model ?? "") || !allowedRatios.has(settings.ratio ?? "") || !allowedQualities.has(settings.quality ?? "")) throw new VideoHttpError(400, "视频模型、比例或清晰度设置无效，请在视频设置中调整。");
  const durationError = getVideoModelDurationError(settings.model!, /^\d+s$/.test(settings.duration ?? "") ? Number(settings.duration!.slice(0, -1)) : NaN);
  if (durationError) throw new VideoHttpError(400, durationError);
}

export async function generateVideo(body: GenerateVideoRequest): Promise<GenerateVideoResult> {
  if (body.promptProfile !== "script-segment") return generateVideoInternal(body);
  const draftId = typeof body.clientDraftId === "string" ? body.clientDraftId.trim() : "";
  if (!/^script-[a-z0-9-]{1,140}-\d{1,2}$/i.test(draftId)) throw new VideoHttpError(400, "片段提交编号无效，请重新分析后生成视频。");
  const settings = body.settings ?? {};
  if (typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 6000) throw new VideoHttpError(400, "片段提示词缺失或超过 6000 字，请重新分析。");
  validateScriptVideoSettings(settings);
  let references;
  try { references = resolveScriptReferenceImages(body.referenceImages); } catch (failure) { throw new VideoHttpError(400, failure instanceof Error ? failure.message : "产品参考图无效。"); }
  const requestFingerprint = createHash("sha256").update(JSON.stringify({
    prompt: body.prompt.trim(), title: body.title, model: settings.model, duration: settings.duration, ratio: settings.ratio, quality: settings.quality,
    images: references.map(image => createHash("sha256").update(image.dataUrl).digest("hex")),
  })).digest("hex");
  try { return await submitScriptOnce(draftId, requestFingerprint, async () => {
    const existing = (await readVideoRecords()).find(record => record.draftId === draftId);
    if (existing) {
      if (existing.requestFingerprint !== requestFingerprint) throw new VideoHttpError(409, "这个片段已用不同素材或设置提交，请重新分析后生成新视频。");
      return { record: existing, node: null, submittedNode: null };
    }
    return generateVideoInternal({ ...body, clientDraftId: draftId, referenceImages: references, settings: { ...settings, mode: "custom" } }, requestFingerprint);
  }); } catch (failure) {
    if (failure instanceof ScriptSubmissionConflict) throw new VideoHttpError(409, "这个片段正在使用不同素材或设置提交，请等待当前提交完成。");
    throw failure;
  }
}

async function generateVideoInternal(body: GenerateVideoRequest, requestFingerprint?: string): Promise<GenerateVideoResult> {
  const prompt = body.prompt?.trim();
  const settings = body.settings ?? {};
  const referenceImages = (body.referenceImages ?? []).filter((image) => image.dataUrl || image.referenceId);

  if (!prompt) throw new VideoHttpError(400, "缺少已确认版本的提示词。");

  const hasUploadedVideo = referenceImages.some((image) => image.referenceId || image.mimeType?.startsWith("video/") || image.dataUrl?.startsWith("data:video/"));
  const hasUploadedImage = referenceImages.some((image) => image.mimeType?.startsWith("image/") || image.dataUrl?.startsWith("data:image/"));

  if (settings.mode === "replicate" && (!hasUploadedVideo || !hasUploadedImage)) {
    throw new VideoHttpError(400, "复刻模式需要同时上传 1 个复刻视频和至少 1 张产品图片。");
  }

  const stamp = nextVideoStamp();
  const temp = await ensureTempDir(stamp);

  try {
    const selectedVideoSettings = normalizeVideoSettings(settings);
    const modelRuntime = await resolveVideoModelRuntime(selectedVideoSettings, {
      imageCount: referenceImages.filter((image) => image.mimeType?.startsWith("image/") || image.dataUrl?.startsWith("data:image/")).length,
      videoCount: referenceImages.filter((image) => image.referenceId || image.mimeType?.startsWith("video/") || image.dataUrl?.startsWith("data:video/")).length,
    });
    const projectName = buildVideoCanvasName(body.productName?.trim() || body.title?.trim() || "商品");
    const projectUuid = await createVideoProject(stamp, projectName);
    const uploaded = await uploadReferences(projectUuid, temp.dir, stamp, referenceImages);

    const videoMode = getVideoMode(settings);
    const referenceLabel = getReferenceLabel(uploaded, modelRuntime.modeType);
    const title = sanitizeName(cleanVideoOutputTitle(body.title), "商品短视频");
    const nodeName = sanitizeName(buildVideoNodeTitle(title), "商品短视频");
    const promptWithProducts = buildVideoGenerationPrompt({
      prompt,
      title,
      videoMode,
      referenceLabel,
      uploaded,
      problemSolutionCover: !settings.mode || settings.mode === "creative",
      preserveScript: body.promptProfile === "script-segment",
      generationDurationSeconds: body.promptProfile === "script-segment" ? selectedVideoSettings.duration : undefined,
    });

    const args = [
      "node", "--x", "720", "--y", "260", "create", nodeName,
      "-p", projectUuid,
      "-t", "video",
      "--prompt", promptWithProducts,
    ];

    for (const [key, value] of modelRuntime.settings) {
      args.push("-s", `${key}=${value}`);
    }
    for (const item of uploaded) {
      args.push("--left", item.nodeName);
    }
    args.push("--run");

    const record: VideoRecord = {
      id: `libtv-video-${stamp}`,
      ...(body.clientDraftId?.trim() ? { draftId: body.clientDraftId.trim() } : {}),
      ...(requestFingerprint ? { requestFingerprint } : {}),
      title,
      category: "视频",
      source: "",
      prompt,
      createdAt: stamp,
      attempts: 1,
      lastSubmittedAt: stamp,
      status: "submitted",
      generationState: "queued",
      mode: videoMode,
      model: modelRuntime.modelName,
      duration: `${selectedVideoSettings.duration}s`,
      ratio: selectedVideoSettings.ratio,
      quality: selectedVideoSettings.resolution,
      libtvSettings: {
        model: modelRuntime.modelName,
        ratio: selectedVideoSettings.ratio,
        resolution: selectedVideoSettings.resolution,
        duration: selectedVideoSettings.duration,
        count: selectedVideoSettings.count,
      },
      libtvNodeName: nodeName,
      libtvProjectUuid: projectUuid,
      libtvProjectName: projectName,
      libtvProjectUrl: `https://www.liblib.tv/canvas?projectId=${projectUuid}`,
    };

    await writeVideoRecord(record);
    const submittedNode = launchVideoGeneration(record, args);

    return { record, node: submittedNode, submittedNode };
  } catch (error) {
    if (error instanceof LibtvCliError) throw new VideoHttpError(error.status, error.message);
    if (error instanceof VideoReferenceAssetError) throw new VideoHttpError(400, error.message);
    throw error;
  } finally {
    await temp.cleanup();
  }
}

/** Creates one product canvas, uploads references once, then starts one titled
 * video node per selected script inside that shared canvas. */
export async function generateVideoBatch(body: GenerateVideoBatchRequest): Promise<GenerateVideoBatchResult> {
  const videos = (body.videos ?? []).flatMap((video) => {
    const prompt = video.prompt?.trim();
    if (!prompt) return [];
    return [{
      clientDraftId: video.clientDraftId,
      title: video.title?.trim(),
      prompt,
      settings: video.settings,
      promptProfile: video.promptProfile,
    }];
  }).slice(0, 20);
  const settings = body.settings ?? {};
  // Batch script clips must pass the same bounds as single submissions. Do
  // not let normalisation silently clamp a user's confirmed generation time.
  for (const video of videos) {
    if (video.promptProfile === "script-segment") validateScriptVideoSettings({ ...settings, ...video.settings });
  }
  const referenceImages = (body.referenceImages ?? []).filter((image) => image.dataUrl || image.referenceId);
  const clientBatchId = body.clientBatchId?.trim().slice(0, 100);
  const setupAbortController = new AbortController();
  if (clientBatchId) activeVideoBatchSetups.set(clientBatchId, setupAbortController);

  if (!videos.length) throw new VideoHttpError(400, "请至少勾选一个包含完整提示词的视频方案。");

  const hasUploadedVideo = referenceImages.some((image) => image.referenceId || image.mimeType?.startsWith("video/") || image.dataUrl?.startsWith("data:video/"));
  const hasUploadedImage = referenceImages.some((image) => image.mimeType?.startsWith("image/") || image.dataUrl?.startsWith("data:image/"));
  const hasReplicateVideo = videos.some((video) => (video.settings?.mode ?? settings.mode) === "replicate");
  if (hasReplicateVideo && (!hasUploadedVideo || !hasUploadedImage)) {
    throw new VideoHttpError(400, "复刻模式需要同时上传 1 个复刻视频和至少 1 张产品图片。");
  }

  const batchStamp = nextVideoStamp();
  const temp = await ensureTempDir(batchStamp);

  try {
    const referenceSummary = {
      imageCount: referenceImages.filter((image) => image.mimeType?.startsWith("image/") || image.dataUrl?.startsWith("data:image/")).length,
      videoCount: referenceImages.filter((image) => image.referenceId || image.mimeType?.startsWith("video/") || image.dataUrl?.startsWith("data:video/")).length,
    };
    const runtimeCache = new Map<string, ReturnType<typeof resolveVideoModelRuntime>>();
    const preparedVideos = await Promise.all(videos.map(async (video) => {
      const videoSettings = { ...settings, ...video.settings };
      const selectedVideoSettings = normalizeVideoSettings(videoSettings);
      const runtimeKey = JSON.stringify(selectedVideoSettings);
      let runtime = runtimeCache.get(runtimeKey);
      if (!runtime) {
        runtime = resolveVideoModelRuntime(selectedVideoSettings, referenceSummary, { signal: setupAbortController.signal });
        runtimeCache.set(runtimeKey, runtime);
      }
      return { video, videoSettings, selectedVideoSettings, modelRuntime: await runtime };
    }));
    const productName = sanitizeName(body.productName?.trim() || "商品", "商品");
    const projectName = buildVideoCanvasName(productName);
    const projectUuid = await createVideoProject(batchStamp, projectName, { signal: setupAbortController.signal });
    const uploaded = await uploadReferences(projectUuid, temp.dir, batchStamp, referenceImages, { signal: setupAbortController.signal });

    const usedVideoTitles = new Set<string>();
    const submissions = preparedVideos.map(({ video, videoSettings, selectedVideoSettings, modelRuntime }, index) => {
      const stamp = nextVideoStamp();
      const videoMode = getVideoMode(videoSettings);
      const referenceLabel = getReferenceLabel(uploaded, modelRuntime.modeType);
      const title = sanitizeName(makeUniqueVideoOutputTitle(video.title, usedVideoTitles, index), "商品短视频");
      const nodeName = sanitizeName(buildVideoNodeTitle(title), "商品短视频");
      const promptWithProducts = buildVideoGenerationPrompt({
        prompt: video.prompt,
        title,
        videoMode,
        referenceLabel,
        uploaded,
        problemSolutionCover: !videoSettings.mode || videoSettings.mode === "creative",
        preserveScript: video.promptProfile === "script-segment",
        generationDurationSeconds: video.promptProfile === "script-segment" ? selectedVideoSettings.duration : undefined,
      });
      const createArgs = [
        "node", "--x", String(720 + (index % 2) * 520), "--y", String(220 + Math.floor(index / 2) * 420),
        "create", nodeName,
        "-p", projectUuid,
        "-t", "video",
        "--prompt", promptWithProducts,
      ];
      for (const [key, value] of modelRuntime.settings) createArgs.push("-s", `${key}=${value}`);
      for (const item of uploaded) createArgs.push("--left", item.nodeName);

      const record: VideoRecord = {
        id: `libtv-video-${stamp}`,
        ...(video.clientDraftId?.trim() ? { draftId: video.clientDraftId.trim() } : {}),
        title,
        category: "视频",
        source: "",
        prompt: video.prompt,
        createdAt: stamp,
        attempts: 1,
        lastSubmittedAt: stamp,
        status: "submitted",
        generationState: "queued",
        mode: videoMode,
        model: modelRuntime.modelName,
        duration: `${selectedVideoSettings.duration}s`,
        ratio: selectedVideoSettings.ratio,
        quality: selectedVideoSettings.resolution,
        libtvSettings: {
          model: modelRuntime.modelName,
          ratio: selectedVideoSettings.ratio,
          resolution: selectedVideoSettings.resolution,
          duration: selectedVideoSettings.duration,
          count: selectedVideoSettings.count,
        },
        libtvNodeName: nodeName,
        libtvProjectUuid: projectUuid,
        libtvProjectName: projectName,
        libtvProjectUrl: `https://www.liblib.tv/canvas?projectId=${projectUuid}`,
      };
      return { record, createArgs, runArgs: ["node", nodeName, "-p", projectUuid, "--run"] };
    });

    // Stage canvas writes sequentially. The limited queue covers only submission
    // acknowledgement; independent observers wait for all accepted videos in parallel.
    for (const submission of submissions) {
      const { stdout } = await runLibtv(submission.createArgs, { signal: setupAbortController.signal });
      try {
        submission.record.libtvNodeKey = findNodeKey(parseJsonOutput<unknown>(stdout));
      } catch {
        // The named-node query used by polling remains authoritative.
      }
    }

    const records = submissions.map((submission) => submission.record);
    await updateVideoRecords((current) => [
      ...records,
      ...current.filter((item) => !records.some((record) => record.id === item.id)),
    ]);
    submissions.forEach((submission) => launchVideoGeneration(submission.record, submission.runArgs));

    return { records, projectUuid, projectName };
  } catch (error) {
    const details = error as { name?: string; code?: string };
    if (setupAbortController.signal.aborted || details.name === "AbortError" || details.code === "ABORT_ERR") {
      throw new VideoHttpError(409, "已取消本批次视频生成。");
    }
    if (error instanceof LibtvCliError) throw new VideoHttpError(error.status, error.message);
    if (error instanceof VideoReferenceAssetError) throw new VideoHttpError(400, error.message);
    throw error;
  } finally {
    if (clientBatchId && activeVideoBatchSetups.get(clientBatchId) === setupAbortController) {
      activeVideoBatchSetups.delete(clientBatchId);
    }
    await temp.cleanup();
  }
}
