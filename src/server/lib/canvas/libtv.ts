import { buildCanvasNodeArgs, buildCanvasRunArgs } from "@/lib/canvas-commands";
import { isCanvasEraseSelection, type CanvasEraseSelection } from "@/lib/canvas-image-erase";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rename, readdir } from "node:fs/promises";
import path from "node:path";
import { generatorKinds, normalizeShotRows, object, validateCanvasInputs, type CanvasGeneratorKind, type CanvasParam, type CanvasReference, type GeneratorKind, type ModelOption, type ModelSchema, type ShotRow, type TimelineClip } from "@/lib/canvas-models";
import { dataDir, resolvePublicAssetPath } from "../paths";
import { createVideoProject, ensureTempDir, findNodeKey, parseJsonOutput, runLibtv } from "../video/libtv";
import { hasLibtvReference, isLibtvTransportFailure, uploadLibtvWithRecovery } from "../video/cli-recovery";
import { localH3Model, localH3Schema, localH3ReferenceModel, localH3ReferenceSchema, h3ReferencePrompt, h3FramePrompt } from "@/lib/canvas-local-h3";
import { canvasImageMentionError, type CanvasImageMention } from "@/lib/canvas-image-mentions";
import { LOCAL_H3_ID, LOCAL_H3_REF_ID, isLocalH3 } from "@/lib/video-model-selection";
import { localH3VideoReference } from "./local-h3-reference";
import { libtvVideoModels } from "@/lib/video/model-catalog";
import { getPublicVideoErrorMessage, isLibtvAuthorizationError, isVideoWritebackAuthError, videoWritebackAuthMessage } from "@/lib/video/public-error";
import { readCloudCatalog } from "../video/access";
import { getH3Job, h3VideosDir, isH3JobId, submitH3Job } from "../video/local-h3";
import { imageInputToReference } from "../image/references";
import { downloadLibtvCanvasNode } from "./download";
import { CanvasCancellationGate, CanvasCancelledError } from "./cancellation";
import { isCanvasGeminiModel, geminiCanvasSchema, supportsCanvasGemini } from "@/lib/canvas-gemini";
import { generateGeminiCanvas, geminiVmDirectory } from "./gemini";
import { generateGptCanvas, gptCanvasSchema, gptCanvasShortcuts } from "./gpt";
import { gptCanvasModels, resolveGptCanvasModel } from "./gpt-model-catalog";
import { createZip, readImageUrl } from "../download/zip";

const catalogCache = new Map<string, { at: number; value: Promise<ModelOption[]> }>();
const schemaCache = new Map<string, { at: number; value: Promise<ModelSchema> }>();
async function cloudCanvasModels(kind: GeneratorKind, refresh = false) {
  if (!generatorKinds.includes(kind)) throw new Error("不支持的节点类型。");
  const cached = catalogCache.get(kind);
  if (!refresh && cached && Date.now() - cached.at < 300_000) return cached.value;
  const value = runLibtv(["model", "search", "--type", kind]).then(({ stdout }) => {
    const parsed = object(parseJsonOutput(stdout));
    const models = Array.isArray(parsed.matches) ? parsed.matches : [];
    return models.map(value => { const model = object(value); return { modelKey: String(model.modelKey), modelName: String(model.modelName), description: typeof model.description === "string" ? model.description : undefined, supportModality: typeof model.supportModality === "string" ? model.supportModality : undefined }; });
  }).catch(error => { if (cached) catalogCache.set(kind, cached); else catalogCache.delete(kind); throw error; });
  catalogCache.set(kind, { at: Date.now(), value }); return value;
}
export async function canvasModels(kind: GeneratorKind, refresh = false): Promise<ModelOption[]> {
  if (kind !== "video") return gptCanvasModels(kind, refresh);
  const cloud = await cloudCanvasModels(kind, refresh).catch(() => libtvVideoModels.map(model => ({ modelKey: model.value, modelName: model.label })));
  return [localH3ReferenceModel, localH3Model, ...cloud];
}
export async function canvasModelSchema(kind: GeneratorKind, key: string, refresh = false, music = false) {
  if (kind !== "video") {
    const catalogKind = kind === "audio" && music ? "text" : kind;
    if (key !== `backend-gpt:${catalogKind}` && !(await gptCanvasModels(catalogKind)).some(model => model.modelKey === key)) throw new Error("当前节点不支持此模型。");
    return gptCanvasSchema(kind, music);
  }
  if (kind === "video" && key === LOCAL_H3_ID) return localH3Schema;
  if (kind === "video" && key === LOCAL_H3_REF_ID) return localH3ReferenceSchema;
  if (!(await canvasModels(kind)).some(model => model.modelKey === key)) throw new Error("当前节点不支持此模型。");
  const cached = schemaCache.get(key);
  if (!refresh && cached && Date.now() - cached.at < 300_000) return cached.value;
  const value = runLibtv(["model", key]).then(({ stdout }) => object(object(parseJsonOutput(stdout)).schema) as ModelSchema).catch(error => { if (cached) schemaCache.set(key, cached); else schemaCache.delete(key); throw error; });
  schemaCache.set(key, { at: Date.now(), value }); return value;
}
export async function canvasShortcuts() {
  return gptCanvasShortcuts();
}
export type CanvasJob = { id: string; fingerprint: string; stageLabel?: string; kind: CanvasGeneratorKind; status: "submitted" | "completed" | "error" | "cancelled"; createdAt: number; provider?: "gpt" | "gemini"; phase?: "preparing" | "submitting"; h3JobId?: string; projectUuid?: string; nodeKey?: string; nodeName?: string; error?: string; urls?: string[]; text?: string; rows?: ShotRow[]; poster?: string };
export type CanvasRunInput = { requestId: string; kind: CanvasGeneratorKind; title: string; prompt: string; promptImageMentions?: CanvasImageMention[]; modelKey?: string; mode: string; params: Record<string, CanvasParam>; references: CanvasReference[]; rows?: ShotRow[]; clips?: TimelineClip[]; mix?: { videoAudioMuted: boolean; videoAudioVolume: number; audioTrackMuted: boolean; audioTrackVolume: number }; shortcut?: string; eraseSelection?: CanvasEraseSelection };
const jobsDir = path.join(dataDir, "canvas-jobs");
const runtimeKey = Symbol.for("jingzuo.canvas.jobs");
type Runtime = { active: Map<string, Promise<void>>; starts: Map<string, Promise<CanvasJob>>; polls: Map<string, Promise<CanvasJob>>; cancellation?: Map<string, CanvasCancellationGate> };
const globals = globalThis as Record<PropertyKey, unknown>;
const runtime = (globals[runtimeKey] ??= { active: new Map(), starts: new Map(), polls: new Map() }) as Runtime;
const cancellations = runtime.cancellation ??= new Map();
function fileFor(id: string) { if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) throw new Error("无效的任务编号。"); return path.join(jobsDir, `${id}.json`); }
async function saveJob(job: CanvasJob) { await mkdir(jobsDir, { recursive: true }); const file = fileFor(job.id); const temp = `${file}.${randomUUID()}.tmp`; await writeFile(temp, JSON.stringify(job), "utf8"); await rename(temp, file); }
async function readJob(id: string): Promise<CanvasJob | undefined> { try { return JSON.parse(await readFile(fileFor(id), "utf8")) as CanvasJob; } catch (error) { if (object(error).code === "ENOENT") return undefined; throw error; } }
function canvasNodeContents(value: unknown) {
  const root = object(value); const node = object(root.node ?? root); const data = object(node.data ?? node);
  return { data, task: object(data.taskInfo ?? node.taskInfo ?? root.taskInfo) };
}
export function canvasNodeResult(value: unknown, kind: CanvasGeneratorKind) {
  const { data, task } = canvasNodeContents(value);
  const urls = (Array.isArray(data.url) ? data.url : typeof data.url === "string" ? [data.url] : []).filter((url): url is string => typeof url === "string" && /^(https?:\/\/|data:(image|video|audio)\/)/.test(url));
  const content = data.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.filter(item => typeof item === "string").join("\n\n") : undefined;
  const rows = normalizeShotRows(data.rows);
  const failed = task.status === 3 || task.status === "failed";
  const completed = kind === "text" ? Boolean(text?.trim()) : kind === "script" || kind === "storyboard" ? rows.length > 0 || Boolean(text?.trim()) : urls.length > 0;
  const failureReason = [task.failedReason, task.message, task.error].find(value => typeof value === "string" && value.trim());
  return { urls, text, rows, poster: typeof data.poster === "string" ? data.poster : undefined, status: failed ? "error" as const : completed ? "completed" as const : "submitted" as const, ...(failed ? { error: typeof failureReason === "string" ? failureReason.trim() : "模型生成失败，请调整参数后重试。" } : {}) };
}
export async function uploadCanvasReference(project: string, ref: CanvasReference, index: number, tempDir: string, run: typeof runLibtv = runLibtv) {
  const type = ref.mimeType.startsWith("image/") ? "image" : ref.mimeType.startsWith("video/") ? "video" : "audio";
  const name = `参考-${index + 1}`;
  let file = resolvePublicAssetPath(ref.source);
  const h3Id = type === "video" ? /^\/api\/local-h3\/videos\/([^/?]+)$/.exec(ref.source)?.[1] : undefined;
  if (h3Id && isH3JobId(h3Id)) file = path.join(h3VideosDir, `${h3Id}.mp4`);
  if (ref.source.startsWith("data:")) {
    const match = /^data:((?:image|video|audio)\/[\w.+-]+);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(ref.source);
    if (!match || !match[1].startsWith(`${type}/`)) throw new Error("参考素材格式无效。");
    const bytes = Buffer.from(match[2], "base64"); if (bytes.length > 50 * 1024 * 1024) throw new Error("参考素材不能超过 50 MB。");
    const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg" } as Record<string, string>)[match[1]];
    if (!extension) throw new Error("请使用 PNG/JPG/WebP、MP4/WebM/MOV 或 WAV/MP3/M4A/OGG 素材。");
    file = path.join(tempDir, `${index}.${extension}`); await writeFile(file, bytes);
  }
  let args: string[];
  if (file) args = ["upload", name, "-p", project, "--file", file, "-t", type];
  else {
    const url = new URL(ref.source); if (!/^https?:$/.test(url.protocol)) throw new Error("素材链接无效。");
    args = ["node", "create", name, "-t", type, "-p", project, "-u", `url=${JSON.stringify([ref.source])}`];
  }
  await uploadLibtvWithRecovery({
    upload: () => run(args),
    referenceExists: async () => {
      const { stdout } = await run(["node", "list", "-p", project]);
      return hasLibtvReference(parseJsonOutput(stdout), name, type);
    },
  });
  const { stdout } = await run(["node", name, "-p", project]);
  return { name, key: findNodeKey(parseJsonOutput(stdout)) ?? name };
}

/** Creating the node does not run a model. Reconcile an uncertain create before trying again. */
export async function createCanvasVideoNode(project: string, name: string, args: string[], run: typeof runLibtv = runLibtv) {
  let key: string | undefined;
  await uploadLibtvWithRecovery({
    upload: async () => { const result = await run(args); key = findNodeKey(parseJsonOutput(result.stdout)); },
    referenceExists: async () => {
      const { stdout } = await run(["node", "list", "-p", project]);
      return hasLibtvReference(parseJsonOutput(stdout), name, "video");
    },
  });
  if (!key) { const { stdout } = await run(["node", name, "-p", project]); key = findNodeKey(parseJsonOutput(stdout)); }
  return key;
}

/** Never replay a paid run: a lost response can mean the task was accepted. */
export async function runCanvasVideoOnce(project: string, node: string, run: typeof runLibtv = runLibtv) {
  try { await run(buildCanvasRunArgs(project, node)); return null; }
  catch (error) {
    if (isVideoWritebackAuthError(error)) return { status: "submitted" as const, error: videoWritebackAuthMessage };
    if (!isLibtvTransportFailure(error)) throw error;
    try {
      const { stdout } = await run(["node", node, "-p", project]);
      const value = parseJsonOutput(stdout);
      const result = canvasNodeResult(value, "video");
      if (result.status !== "submitted" || canvasNodeContents(value).task.taskId) return result;
    } catch { /* A failed read leaves the submission outcome uncertain. */ }
    throw new Error("视频提交结果暂时无法确认，请先在 LibTV 对应画布检查，避免重复扣费。");
  }
}
export async function startCanvasJob(input: CanvasRunInput): Promise<CanvasJob> {
  const id = input.requestId; fileFor(id);
  if (runtime.starts.has(id)) return runtime.starts.get(id)!;
  const operation = startValidatedJob(input); runtime.starts.set(id, operation);
  try { return await operation; } finally { runtime.starts.delete(id); }
}
async function startValidatedJob(input: CanvasRunInput): Promise<CanvasJob> {
  if (![...generatorKinds, "video-clip"].includes(input.kind)) throw new Error("不支持的节点类型。");
  if (!Array.isArray(input.references) || input.references.length > 15 || typeof input.prompt !== "string" || input.prompt.length > 100_000 || typeof input.title !== "string" || !input.params || typeof input.params !== "object") throw new Error("节点输入无效。");
  for (const ref of input.references) if (typeof ref.source !== "string" || typeof ref.mimeType !== "string" || !/^(image|video|audio)\//.test(ref.mimeType) || ref.source.length > 70_000_000) throw new Error("参考素材无效。");
  const mentionError = canvasImageMentionError(input.prompt, input.promptImageMentions, input.references);
  if (input.eraseSelection !== undefined && (input.kind !== "image" || input.mode !== "image2image" || input.shortcut || input.references.length !== 1 || !input.references[0].mimeType.startsWith("image/") || !isCanvasEraseSelection(input.eraseSelection))) {
    throw new Error("涂抹消除需要一张原图和有效的涂抹选区。");
  }
  if (mentionError) throw new Error(mentionError);
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const previous = await readJob(input.requestId);
  if (previous) { if (previous.fingerprint !== fingerprint) throw new Error("任务编号已用于不同的生成请求。"); return previous; }
  if (input.kind === "video-clip") throw new Error("视频合成已暂停，当前不会调用 LibTV 或消耗其积分。");
  const music = input.kind === "audio" && input.mode === "text2music";
  const gemini = isCanvasGeminiModel(input.modelKey);
  if (gemini && (!geminiVmDirectory() || !supportsCanvasGemini(input.kind) || input.references.length || !["text2text", "script-generate"].includes(input.mode))) throw new Error("此 Gemini 模型支持纯文本创作、脚本和分镜。");
  const gptModel = gemini || input.kind === "video" ? undefined : await resolveGptCanvasModel(music ? "text" : input.kind, input.modelKey, true);
  const model = input.kind === "video" ? (await canvasModels("video")).find(item => item.modelKey === input.modelKey) : undefined;
  if (input.kind === "video" && !model) throw new Error("请选择当前可用的模型。");
  const schema = gemini ? geminiCanvasSchema : input.kind === "video" ? await canvasModelSchema("video", model!.modelKey) : gptCanvasSchema(input.kind, music);
  const error = validateCanvasInputs(schema, input.kind, input.mode, input.shortcut ? "/" : input.prompt, input.references); if (error) throw new Error(error);
  if (input.shortcut && (input.kind !== "image" || input.references.length !== 1 || !input.references[0].mimeType.startsWith("image/"))) throw new Error("快捷操作需要且只能连接一张参考原图。请调整参考选择。");
  if (input.shortcut && !(await canvasShortcuts()).some(item => item.scene === input.shortcut)) throw new Error("图片快捷操作已失效，请重新选择。");
  const job: CanvasJob = { id: input.requestId, fingerprint, kind: input.kind, createdAt: Date.now(), status: "submitted" };
  if (gemini || gptModel) {
    job.provider = gemini ? "gemini" : "gpt";
    await saveJob(job);
    const task = (async () => {
      try { Object.assign(job, await (gemini ? generateGeminiCanvas(input) : generateGptCanvas(input, gptModel!)), { status: "completed" as const }); }
      catch (error) { job.status = "error"; job.error = error instanceof Error ? error.message : "模型生成失败。"; }
      finally { await saveJob(job); runtime.active.delete(job.id); }
    })();
    runtime.active.set(job.id, task);
    return job;
  }
  if (input.kind === "video" && isLocalH3(input.modelKey)) {
    const reference = input.modelKey === LOCAL_H3_REF_ID;
    if (!reference && (input.references.length > 2 || input.references.some(ref => !ref.mimeType.startsWith("image/")))) throw new Error("本地 H3 仅支持最多两张首尾帧参考图。");
    const frames = await Promise.all(input.references.filter(ref => ref.mimeType.startsWith("image/")).map(async ref => {
      const image = await imageInputToReference({ dataUrl: ref.source, mimeType: ref.mimeType, name: ref.name });
      if (!image || image.blob.size > 10 * 1024 * 1024) throw new Error("参考图无法读取或超过 10MB。");
      return `data:${image.blob.type};base64,${Buffer.from(await image.blob.arrayBuffer()).toString("base64")}`;
    }));
    const video = input.references.find(ref => ref.mimeType.startsWith("video/"));
    const local = await submitH3Job({ prompt: reference ? h3ReferencePrompt(input.prompt, input.references, input.promptImageMentions) : h3FramePrompt(input.prompt, input.references, input.promptImageMentions), ratio: input.params.ratio, seconds: input.params.duration ?? 5,
      ...(reference ? { variant: "reference", referenceImages: frames, referenceVideo: video ? await localH3VideoReference(video) : undefined, videoStart: input.params.referenceStart, videoSeconds: input.params.referenceSeconds } : { firstFrame: frames[0], lastFrame: frames[1] }) });
    job.h3JobId = local.id;
    await saveJob(job);
    return job;
  }
  const access = await readCloudCatalog();
  if (!access.authorized) throw new Error(access.reason);
  if (input.kind === "video") job.phase = "preparing";
  await saveJob(job);
  const gate = input.kind === "video" ? new CanvasCancellationGate() : undefined;
  if (gate) cancellations.set(job.id, gate);
  const task = (async () => {
    let temp: Awaited<ReturnType<typeof ensureTempDir>> | undefined;
    let videoRunFinished = false;
    try {
      temp = await ensureTempDir(job.createdAt);
      gate?.check();
      const project = await createVideoProject(job.createdAt, `境作画布 · ${input.title.slice(0, 50)}`);
      job.projectUuid = project; job.nodeName = "创作结果"; await saveJob(job);
      gate?.check();
      const refs: { name: string; key: string; localId: string }[] = [];
      for (const [index, ref] of input.references.entries()) { gate?.check(); refs.push({ ...await uploadCanvasReference(project, ref, index, temp.dir), localId: ref.id }); }
      gate?.check();
      const args = buildCanvasNodeArgs({ ...input, prompt: input.shortcut ? "/" : input.prompt }, schema, model?.modelName ?? "", project, job.nodeName, refs);
      if (input.kind === "video") job.nodeKey = await createCanvasVideoNode(project, job.nodeName, args);
      else { const created = await runLibtv(args); job.nodeKey = findNodeKey(parseJsonOutput(created.stdout)); }
      await saveJob(job);
      if (input.kind === "video") {
        gate?.beginSubmission();
        job.phase = "submitting"; await saveJob(job);
        const recovered = await runCanvasVideoOnce(project, job.nodeKey ?? job.nodeName);
        if (recovered) { Object.assign(job, recovered); await saveJob(job); return; }
        videoRunFinished = true;
      } else {
        const run = await runLibtv(buildCanvasRunArgs(project, job.nodeKey ?? job.nodeName, input.shortcut, refs[0]?.key));
        if (input.shortcut) job.nodeKey = findNodeKey(parseJsonOutput(run.stdout)) ?? job.nodeKey;
      }
      const result = await runLibtv(["node", job.nodeKey ?? job.nodeName, "-p", project]); const output = parseJsonOutput(result.stdout);
      Object.assign(job, canvasNodeResult(output, input.kind)); await saveJob(job);
    } catch (error) {
      if (videoRunFinished && isLibtvAuthorizationError(error)) {
        job.status = "submitted";
        job.error = videoWritebackAuthMessage;
      } else {
        job.status = error instanceof CanvasCancelledError ? "cancelled" : "error";
        job.error = error instanceof Error ? error.message : "生成失败。";
      }
      await saveJob(job);
    }
    finally { cancellations.delete(job.id); await temp?.cleanup(); runtime.active.delete(job.id); }
  })();
  runtime.active.set(job.id, task); return job;
}
export async function cancelCanvasVideoJob(id: string): Promise<CanvasJob> {
  fileFor(id);
  const starting = runtime.starts.get(id);
  if (starting) await starting;
  const job = await readJob(id);
  if (!job || job.kind !== "video") throw new Error("没有找到此视频任务。");
  if (job.status !== "submitted") return job;
  if (job.h3JobId) throw new Error("本地视频任务已经提交，当前画布暂不支持安全地单独中断此任务。请等待生成结果。");
  const gate = cancellations.get(id);
  if (!gate?.cancel()) throw new Error("视频已提交或提交状态不明，LibTV 暂不支持取消，也无法确认积分是否已消耗。请等待结果，避免重复生成。");
  await runtime.active.get(id);
  const result = await readJob(id);
  if (!result) throw new Error("无法确认任务状态，请稍后查询。");
  return result;
}
export async function getCanvasJob(id: string, readNode: typeof runLibtv = runLibtv): Promise<CanvasJob> {
  const job = await readJob(id); if (!job) throw new Error("没有找到此节点任务。");
  const remoteNode = job.nodeKey || job.nodeName;
  const checkOriginal = job.kind === "video" && job.phase === "submitting" && Boolean(job.projectUuid && remoteNode) && isVideoWritebackAuthError(job.error);
  if (runtime.active.has(id) || (job.status !== "submitted" && !(job.status === "error" && checkOriginal))) return job;
  if (runtime.polls.has(id)) return runtime.polls.get(id)!;
  const operation = (async () => {
    if (job.h3JobId) {
      const local = await getH3Job(job.h3JobId);
      job.status = local.status === "completed" ? "completed" : local.status === "failed" || local.status === "cancelled" ? "error" : "submitted";
      job.error = local.error;
      if (local.record) job.urls = [local.record.videoUrl];
    } else if (job.phase === "preparing" || !job.projectUuid || !remoteNode) { job.status = "error"; job.error = "服务在任务提交前中断，请重新生成。"; }
    else {
      try {
        const { stdout } = await readNode(["node", remoteNode, "-p", job.projectUuid]);
        const value = parseJsonOutput(stdout);
        const result = canvasNodeResult(value, job.kind);
        if (checkOriginal && result.status === "submitted" && !canvasNodeContents(value).task.taskId) {
          job.status = "error";
          job.error = "已重新连接视频服务，但未查到原节点的任务记录。请先核对原画布，再决定是否重新生成。";
        } else {
          delete job.error;
          Object.assign(job, result);
        }
      } catch (error) {
        if (checkOriginal) return { ...job, status: "submitted" as const, error: isLibtvAuthorizationError(error) ? videoWritebackAuthMessage : getPublicVideoErrorMessage(error, "暂时无法查询原视频任务，请勿重复提交。") };
        return { ...job, error: error instanceof Error ? error.message : "暂时无法查询生成状态。" };
      }
    }
    await saveJob(job); return job;
  })(); runtime.polls.set(id, operation);
  try { return await operation; } finally { runtime.polls.delete(id); }
}
export async function downloadCanvasJob(id: string, allowGemini = false) {
  const job = await readJob(id);
  if (job?.provider === "gemini" && !allowGemini) throw new Error("此设备无权读取个人 Gemini 任务。");
  if ((job?.provider === "gpt" || job?.provider === "gemini") && job.status === "completed") {
    if (job.kind === "text" || job.kind === "script" || job.kind === "storyboard") return { bytes: Buffer.from(job.rows?.length ? JSON.stringify(job.rows, null, 2) : job.text ?? ""), name: job.rows?.length ? "storyboard.json" : "content.txt", mimeType: job.rows?.length ? "application/json" : "text/plain;charset=utf-8" };
    if (job.kind === "audio") {
      const match = /^data:audio\/(mpeg|wav);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(job.urls?.[0] ?? "");
      if (!match) throw new Error("音频结果暂时无法读取。");
      return { bytes: Buffer.from(match[2], "base64"), name: match[1] === "wav" ? "music.wav" : "audio.mp3", mimeType: `audio/${match[1]}` };
    }
    if (job.kind === "image") {
      const entries = await Promise.all((job.urls ?? []).map(async (url, index) => { const data = await readImageUrl(url); if (!data) throw new Error("图片结果暂时无法读取。"); const extension = /\.jpe?g(?:\?|$)/i.test(url) ? "jpg" : /\.webp(?:\?|$)/i.test(url) ? "webp" : "png"; return { name: `image-${index + 1}.${extension}`, data }; }));
      if (!entries.length) throw new Error("图片结果暂时无法读取。");
      if (entries.length === 1) return { bytes: entries[0].data, name: entries[0].name, mimeType: entries[0].name.endsWith(".jpg") ? "image/jpeg" : entries[0].name.endsWith(".webp") ? "image/webp" : "image/png" };
      return { bytes: createZip(entries), name: "images.zip", mimeType: "application/zip" };
    }
  }
  if (job?.h3JobId && job.status === "completed") {
    const local = await getH3Job(job.h3JobId);
    if (!local.record) throw new Error("本地视频尚未生成完成。");
    return { bytes: await readFile(path.join(h3VideosDir, `${local.id}.mp4`)), name: "H3-video.mp4", mimeType: "video/mp4" };
  }
  if (!job || job.status !== "completed" || !job.projectUuid || !job.nodeName) throw new Error("生成尚未完成，暂时无法下载。");
  if (job.kind === "text" || job.kind === "script" || job.kind === "storyboard") return { bytes: Buffer.from(job.rows?.length ? JSON.stringify(job.rows, null, 2) : job.text ?? ""), name: job.rows?.length ? "storyboard.json" : "content.txt", mimeType: "text/plain;charset=utf-8" };
  const temp = await ensureTempDir(Date.now());
  try {
    await downloadLibtvCanvasNode(job.projectUuid, job.nodeKey ?? job.nodeName, temp.dir);
    const files = await readdir(temp.dir, { withFileTypes: true }); const file = files.find(file => file.isFile() && file.name.endsWith(".zip")) ?? files.find(file => file.isFile());
    if (!file) throw new Error("下载没有返回文件。");
    const extension = path.extname(file.name).toLowerCase();
    const mimeType = ({ ".zip": "application/zip", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".ogg": "audio/ogg" } as Record<string, string>)[extension] ?? "application/octet-stream";
    return { bytes: await readFile(path.join(temp.dir, file.name)), name: file.name, mimeType };
  } finally { await temp.cleanup(); }
}
