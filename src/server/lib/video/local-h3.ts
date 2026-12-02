import { randomInt, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createH3Graph, createH3ReferenceGraph, H3_FILES, H3_MODEL, H3_SIZES, H3_REFERENCE_DURATIONS, H3_REFERENCE_FILES, H3_REFERENCE_MODEL, H3_REFERENCE_SIZES, H3_REFERENCE_MAX_IMAGES, h3FrameCount } from "../../../lib/local-h3";
import type { H3Job, H3ServiceStatus } from "@/types/local-h3";
import { prependRecords } from "../creative/records";
import { dataDir } from "../paths";

const jobsDir = path.join(dataDir, "h3-jobs");
export const h3VideosDir = path.join(dataDir, "h3-videos");
const pending = new Map<string, Promise<H3Job>>();

export class H3HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "H3HttpError";
  }
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function comfyFetch(endpoint: string, init: RequestInit = {}) {
  const base = (process.env.COMFYUI_BASE_URL ?? "http://127.0.0.1:8188").replace(/\/+$/, "");
  try {
    const response = await fetch(`${base}${endpoint}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      const detail = object(await response.json().catch(() => ({})));
      const upstream = object(detail.error);
      const message = typeof upstream.message === "string" ? upstream.message : typeof detail.error === "string" ? detail.error : "请检查 H3 模型和工作流是否已安装完整。";
      throw new H3HttpError(502, `H3 服务返回错误：${message.slice(0, 400)}`);
    }
    return response;
  } catch (error) {
    if (error instanceof H3HttpError) throw error;
    throw new H3HttpError(503, "无法连接本地 H3，请先启动桌面“MiniMax H3 本地视频”，再刷新重试。");
  }
}

async function comfyJson(endpoint: string, body?: unknown) {
  const response = await comfyFetch(endpoint, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return object(await response.json());
}

export function isH3JobId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

async function saveJob(job: H3Job) {
  await mkdir(jobsDir, { recursive: true });
  const temporary = path.join(jobsDir, `${job.id}-${randomUUID()}.tmp`);
  await writeFile(temporary, JSON.stringify(job), "utf8");
  await rename(temporary, path.join(jobsDir, `${job.id}.json`));
  return job;
}

async function readJob(id: string): Promise<H3Job> {
  if (!isH3JobId(id)) throw new H3HttpError(400, "无效的 H3 任务编号。");
  try {
    return JSON.parse(await readFile(path.join(jobsDir, `${id}.json`), "utf8")) as H3Job;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") throw new H3HttpError(404, "未找到这个 H3 任务。");
    throw error;
  }
}

export async function getH3ServiceStatus(): Promise<H3ServiceStatus> {
  try {
    const [unet, clip, vae, lora, queue, referenceNode] = await Promise.all([
      comfyJson("/object_info/UnetLoaderGGUFAdvanced"), comfyJson("/object_info/CLIPLoaderGGUF"),
      comfyJson("/object_info/VAELoader"), comfyJson("/object_info/LoraLoaderModelOnly"), comfyJson("/queue"), comfyJson("/object_info/InternalH3ReferenceVideo"),
    ]);
    const hasFile = (schema: Record<string, unknown>, node: string, input: string, filename: string) => {
      const required = object(object(object(schema[node]).input).required);
      const options = required[input];
      return Array.isArray(options) && Array.isArray(options[0]) && options[0].includes(filename);
    };
    const missingModels = [
      [hasFile(unet, "UnetLoaderGGUFAdvanced", "unet_name", H3_FILES.diffusion), H3_FILES.diffusion],
      [hasFile(clip, "CLIPLoaderGGUF", "clip_name", H3_FILES.clip), H3_FILES.clip],
      [hasFile(vae, "VAELoader", "vae_name", H3_FILES.videoVae), H3_FILES.videoVae],
      [hasFile(vae, "VAELoader", "vae_name", H3_FILES.audioVae), H3_FILES.audioVae],
      [hasFile(lora, "LoraLoaderModelOnly", "lora_name", H3_FILES.lora), H3_FILES.lora],
    ].filter(([exists]) => !exists).map(([, filename]) => String(filename));
    const referenceReady = Boolean(referenceNode.InternalH3ReferenceVideo) &&
      missingModels.every(name => name === H3_FILES.diffusion || name === H3_FILES.lora) &&
      hasFile(unet, "UnetLoaderGGUFAdvanced", "unet_name", H3_REFERENCE_FILES.diffusion) &&
      hasFile(lora, "LoraLoaderModelOnly", "lora_name", H3_REFERENCE_FILES.lora);
    return { available: true, ready: missingModels.length === 0, missingModels, referenceReady,
      referenceMessage: referenceReady ? "本地多参考 H3 已就绪" : "本地多参考组件尚未齐全，请检查安装并重启 H3。",
      queued: Array.isArray(queue.queue_pending) ? queue.queue_pending.length : 0,
      running: Array.isArray(queue.queue_running) ? queue.queue_running.length : 0,
      message: missingModels.length ? "H3 模型组件尚未齐全，请检查本地安装。" : "本地 H3 已就绪" };
  } catch (error) {
    return { available: false, ready: false, referenceReady: false, referenceMessage: "无法连接本地 H3，请先启动本地视频服务。", missingModels: [], queued: 0, running: 0,
      message: error instanceof Error ? error.message : "本地 H3 暂不可用。" };
  }
}

async function uploadFrame(value: unknown, name: string): Promise<string | undefined> {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || value.length > 14_000_000) throw new H3HttpError(400, "参考图过大，请使用 10MB 以内的图片。");
  const match = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(value);
  if (!match) throw new H3HttpError(400, "参考图仅支持 PNG、JPEG、WebP 或 GIF 图片。");
  let image: Buffer;
  try {
    image = await sharp(Buffer.from(match[1], "base64"), { limitInputPixels: 16_000_000 }).rotate().resize(1536, 1536, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  } catch {
    throw new H3HttpError(400, "参考图无法读取，请更换图片后重试。");
  }
  const data = new FormData();
  data.append("image", new Blob([new Uint8Array(image)], { type: "image/png" }), `${name}.png`);
  data.append("type", "input");
  const uploaded = object(await (await comfyFetch("/upload/image", { method: "POST", body: data })).json());
  if (typeof uploaded.name !== "string") throw new H3HttpError(502, "参考图上传失败。");
  return uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;
}

async function uploadVideo(value: unknown, name: string): Promise<string | undefined> {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > 70_000_000) throw new H3HttpError(400, "参考视频不能超过 50MB。");
  const match = /^data:video\/(mp4|webm|quicktime);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(value);
  if (!match) throw new H3HttpError(400, "参考视频仅支持 MP4、WebM 或 MOV。");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 50 * 1024 * 1024) throw new H3HttpError(400, "参考视频为空或超过 50MB。");
  const data = new FormData();
  data.append("image", new Blob([new Uint8Array(bytes)], { type: `video/${match[1]}` }), `${name}.${match[1] === "quicktime" ? "mov" : match[1]}`);
  data.append("type", "input");
  const uploaded = object(await (await comfyFetch("/upload/image", { method: "POST", body: data })).json());
  if (typeof uploaded.name !== "string") throw new H3HttpError(502, "参考视频上传失败。");
  return uploaded.subfolder ? `${uploaded.subfolder}/${uploaded.name}` : uploaded.name;
}

export async function submitH3Job(value: unknown): Promise<H3Job> {
  const body = object(value);
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > 6000) throw new H3HttpError(400, "请输入 1–6000 字的提示词。");
  const ratio = body.ratio ?? "16:9";
  if (ratio !== "16:9" && ratio !== "9:16" && ratio !== "1:1") throw new H3HttpError(400, "请选择支持的画面比例。");
  const seconds = body.seconds ?? 5;
  if (body.variant !== undefined && body.variant !== "reference") throw new H3HttpError(400, "无效的本地模型类型。");
  const reference = body.variant === "reference";
  const durations = reference ? H3_REFERENCE_DURATIONS : [5, 8];
  if (typeof seconds !== "number" || !durations.includes(seconds)) throw new H3HttpError(400, `当前本地${reference ? "多参考" : "首尾帧"}模式支持 ${durations.join("、")} 秒输出。`);
  const images = body.referenceImages ?? [];
  const videoStart = body.videoStart ?? 0;
  const videoSeconds = body.videoSeconds ?? 3;
  if (reference) {
    if (!Array.isArray(images) || images.length > H3_REFERENCE_MAX_IMAGES || images.some(image => typeof image !== "string" || !image)) throw new H3HttpError(400, `本地多参考模式最多支持 ${H3_REFERENCE_MAX_IMAGES} 张图片。`);
    if (!images.length && !body.referenceVideo) throw new H3HttpError(400, "请连接参考图片或参考视频。");
    if (body.firstFrame || body.lastFrame) throw new H3HttpError(400, "多参考模式请使用参考素材列表。");
    if (typeof videoStart !== "number" || !Number.isFinite(videoStart) || videoStart < 0 || videoStart > 600 || typeof videoSeconds !== "number" || !Number.isFinite(videoSeconds) || videoSeconds < 2 || videoSeconds > 5) throw new H3HttpError(400, "参考视频起点应为 0–600 秒，截取时长为 2–5 秒。");
  } else if (body.referenceImages !== undefined || body.referenceVideo !== undefined) throw new H3HttpError(400, "视频及多图参考请选择本地多参考模型。");
  const seed = body.seed ?? randomInt(0, 2 ** 32);
  if (typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) throw new H3HttpError(400, "无效的随机种子。");
  const id = randomUUID();
  const firstFrame = reference ? undefined : await uploadFrame(body.firstFrame, `website-h3-${id}-first`);
  const lastFrame = reference ? undefined : await uploadFrame(body.lastFrame, `website-h3-${id}-last`);
  const referenceImages: string[] = [];
  if (reference) for (const [index, image] of (images as string[]).entries()) referenceImages.push((await uploadFrame(image, `website-h3-${id}-ref-${index}`))!);
  const referenceVideo = reference ? await uploadVideo(body.referenceVideo, `website-h3-${id}-video`) : undefined;
  const graph = reference ? createH3ReferenceGraph({ prompt, ratio, seconds, seed, images: referenceImages, video: referenceVideo, videoStart: Number(videoStart), videoSeconds: Number(videoSeconds) }) : createH3Graph({ prompt, ratio, seconds, seed, firstFrame, lastFrame });
  const submitted = await comfyJson("/prompt", { prompt: graph, client_id: `website-h3-${id}` });
  if (typeof submitted.prompt_id !== "string") throw new H3HttpError(502, "H3 未返回生成任务编号。");
  const now = Date.now();
  return saveJob({ id, promptId: submitted.prompt_id, status: "queued", prompt, ratio, seconds, ...(reference ? H3_REFERENCE_SIZES : H3_SIZES)[ratio], frames: h3FrameCount(seconds), seed,
    ...(reference ? { variant: "reference", referenceImages: referenceImages.length, referenceVideos: referenceVideo ? 1 : 0 } : {}),
    hasReference: reference || Boolean(firstFrame || lastFrame), createdAt: now, updatedAt: now });
}

async function refreshJob(id: string): Promise<H3Job> {
  const job = await readJob(id);
  if (job.status === "completed" || job.status === "failed" || job.status === "cancelled") return job;
  const queue = await comfyJson("/queue");
  const running = Array.isArray(queue.queue_running) && queue.queue_running.some((entry: unknown) => Array.isArray(entry) && entry[1] === job.promptId);
  const queued = Array.isArray(queue.queue_pending) && queue.queue_pending.some((entry: unknown) => Array.isArray(entry) && entry[1] === job.promptId);
  const history = object((await comfyJson(`/history/${encodeURIComponent(job.promptId)}`))[job.promptId]);
  const status = object(history.status);
  if (status.status_str === "success") {
    const images = object(object(history.outputs)["16"]).images;
    const file = Array.isArray(images) ? object(images[0]) : {};
    if (typeof file.filename !== "string" || !file.filename.endsWith(".mp4")) throw new H3HttpError(502, "H3 已结束，但没有找到 MP4 视频。");
    const query = new URLSearchParams({ filename: file.filename, subfolder: typeof file.subfolder === "string" ? file.subfolder : "", type: "output" });
    const video = await comfyFetch(`/view?${query}`);
    const bytes = new Uint8Array(await video.arrayBuffer());
    await mkdir(h3VideosDir, { recursive: true });
    await writeFile(path.join(h3VideosDir, `${job.id}.mp4`), bytes);
    const videoUrl = `/api/local-h3/videos/${job.id}`;
    const record: NonNullable<H3Job["record"]> = { id: `h3-${job.id}`, title: `H3 · ${job.prompt.slice(0, 28)}`, category: "视频", source: videoUrl, videoUrl,
      prompt: job.prompt, createdAt: job.createdAt, status: "completed", model: job.variant === "reference" ? H3_REFERENCE_MODEL : H3_MODEL,
      mode: job.variant === "reference" ? "视频与多图参考" : job.hasReference ? "图生视频" : "文生视频", duration: `${(job.frames / 24).toFixed(2)}s`, ratio: job.ratio, quality: `${job.width}×${job.height}` };
    await prependRecords([record]);
    return saveJob({ ...job, status: "completed", record, updatedAt: Date.now() });
  }
  if (status.status_str === "error") {
    const events = Array.isArray(status.messages) ? status.messages : [];
    const failure = events.find((entry: unknown) => Array.isArray(entry) && entry[0] === "execution_error");
    const detail = object(Array.isArray(failure) ? failure[1] : undefined);
    const error = typeof detail.exception_message === "string" ? detail.exception_message.slice(0, 400) : "生成任务被中断，请重试。";
    return saveJob({ ...job, status: "failed", error, updatedAt: Date.now() });
  }
  if (!running && !queued) return saveJob({ ...job, status: "failed", error: "生成任务已中断，请重新生成。", updatedAt: Date.now() });
  return saveJob({ ...job, status: running ? "running" : "queued", updatedAt: Date.now() });
}

export async function getH3Job(id: string): Promise<H3Job> {
  const current = pending.get(id);
  if (current) return current;
  const work = refreshJob(id);
  pending.set(id, work);
  try { return await work; } finally { pending.delete(id); }
}

export async function cancelH3Job(id: string): Promise<H3Job> {
  const job = await getH3Job(id);
  if (job.status !== "queued" && job.status !== "running") return job;
  await comfyFetch("/queue", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ delete: [job.promptId] }) });
  await comfyFetch("/interrupt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt_id: job.promptId }) });
  return saveJob({ ...job, status: "cancelled", updatedAt: Date.now() });
}
