import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { projectRoot } from "../paths";
import { getVideoModelOption, libtvVideoModels } from "@/lib/video/model-catalog";
import { extractGenerationFailureReason, isLibtvAuthorizationError, isVideoWritebackAuthError, isWorkspaceAccessError, videoWritebackAuthMessage } from "@/lib/video/public-error";
import { resolveVideoReferencePath } from "./reference-assets";
import { hasLibtvReference, isLibtvTransportFailure, readLibtvWithRecovery, uploadLibtvWithRecovery } from "./cli-recovery";

const execFileAsync = promisify(execFile);

/** Override this in production when the CLI is installed outside its default location. */
export const libtvBin =
  process.env.LIBTV_BIN ?? path.join(os.homedir(), ".libtv", process.platform === "win32" ? "libtv.exe" : "libtv");

export class LibtvCliError extends Error {
  status: number;
  transient: boolean;

  constructor(status: number, message: string, options: { transient?: boolean } = {}) {
    super(message);
    this.name = "LibtvCliError";
    this.status = status;
    this.transient = options.transient ?? false;
  }
}

/** Model key → human label, kept in sync with the client-side video model list.
 *  Sent to LibTV verbatim as the `model` setting (requirement: 模型原样传递). */
export const modelNameByKey: Record<string, string> = {
  // Legacy names remain readable for previously saved jobs, but are not selectable.
  "seedance-1.5-pro": "Seedance1.5 Pro",
  "doubao-seedance-pro": "Seedance 1.0 Pro",
  "doubao-seedance-lite": "Seedance 1.0 Lite",
  "kling-2.1": "Kling 2.1",
  ...Object.fromEntries(libtvVideoModels.map(option => [option.value, option.label])),
};

export const allowedRatios = new Set(["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16", "21:9"]);
export const allowedQualities = new Set(libtvVideoModels.flatMap(option => option.qualities.map(quality => quality.value)));

export type VideoDraftSettingsInput = {
  mode?: string;
  modeLabel?: string;
  model?: string;
  modelLabel?: string;
  duration?: string;
  ratio?: string;
  ratioLabel?: string;
  quality?: string;
  qualityLabel?: string;
};

export type NormalizedVideoSettings = {
  modelKey: string;
  model: string;
  ratio: string;
  resolution: string;
  duration: number;
  count: number;
};

/** Model-specific bounds; discrete durations are checked against the live schema. */
export function normalizeVideoSettings(settings: VideoDraftSettingsInput): NormalizedVideoSettings {
  const modelKey = settings.model ?? "star-video2";
  const model = modelNameByKey[modelKey] ?? settings.modelLabel ?? modelKey;
  const capability = getVideoModelOption(modelKey);
  const duration = Math.min(capability?.duration.max ?? 15, Math.max(capability?.duration.min ?? 4, Number.parseInt(settings.duration ?? "5s", 10) || capability?.duration.default || 5));
  const ratio = allowedRatios.has(settings.ratio ?? "") ? settings.ratio! : "16:9";
  const resolution = allowedQualities.has(settings.quality ?? "") ? settings.quality! : "720p";
  return { modelKey, model, ratio, resolution, duration, count: 1 };
}

export function sanitizeName(value: string, fallback: string) {
  return value.replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || fallback;
}

/** LibTV emits ANSI-coloured, sometimes NDJSON-ish output. This pulls out the
 *  first parseable JSON object/array/line so we never crash on formatting. */
export function parseJsonOutput<T>(stdout: string): T {
  const trimmed = stdout.replace(/\u001b\[[0-9;]*m/g, "").trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // fall through to substring extraction
  }

  const firstObject = trimmed.indexOf("{");
  const lastObject = trimmed.lastIndexOf("}");
  if (firstObject >= 0 && lastObject > firstObject) {
    try {
      return JSON.parse(trimmed.slice(firstObject, lastObject + 1)) as T;
    } catch {
      /* keep trying */
    }
  }

  const firstArray = trimmed.indexOf("[");
  const lastArray = trimmed.lastIndexOf("]");
  if (firstArray >= 0 && lastArray > firstArray) {
    try {
      return JSON.parse(trimmed.slice(firstArray, lastArray + 1)) as T;
    } catch {
      /* keep trying */
    }
  }

  const firstJsonLine = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith("{") || line.startsWith("["));

  return JSON.parse(firstJsonLine ?? trimmed) as T;
}

export async function runLibtv(args: string[], options: { signal?: AbortSignal; timeoutMs?: number } = {}) {
  return readLibtvWithRecovery(args, () => executeLibtv(args, options), options);
}

async function executeLibtv(args: string[], options: { signal?: AbortSignal; timeoutMs?: number }) {
  try {
    const { stdout, stderr } = await execFileAsync(libtvBin, args, {
      cwd: projectRoot,
      encoding: "utf8",
      maxBuffer: 1024 * 1024 * 20,
      windowsHide: true,
      signal: options.signal,
      timeout: options.timeoutMs,
    });
    return { stdout, stderr };
  } catch (error) {
    const details = error as { name?: string; code?: string | number; message?: string; stderr?: string; stdout?: string };
    if (details.name === "AbortError" || details.code === "ABORT_ERR") throw error;
    if (details.code === "ENOENT") {
      throw new LibtvCliError(503, `LibTV CLI 未安装或不可执行：${libtvBin}`);
    }

    const diagnostics = [details.stderr, details.stdout].filter(Boolean).join("\n");
    const output = [diagnostics, details.message].filter(Boolean).join("\n")
      .replace(/\u001b\[[0-9;]*m/g, "")
      .trim();
    if (isVideoWritebackAuthError(diagnostics || output)) throw new LibtvCliError(503, videoWritebackAuthMessage);
    if (isWorkspaceAccessError(output)) {
      throw new LibtvCliError(403, "当前账户无权访问该工作区，请确认账户和项目权限后重试。");
    }
    if (isLibtvAuthorizationError(diagnostics || output)) {
      throw new LibtvCliError(503, "LibTV CLI 尚未登录，请先在服务器上完成 `libtv login web`。");
    }
    if (isLibtvTransportFailure(details)) {
      throw new LibtvCliError(502, "视频生成通道网络连接中断，请稍后重试。", { transient: true });
    }

    const generationFailure = extractGenerationFailureReason(output);
    if (generationFailure) throw new LibtvCliError(502, generationFailure);
    const message = output.split(/\r?\n/).filter(Boolean).slice(-6).join("\n");
    throw new LibtvCliError(502, message || "LibTV CLI 执行失败。");
  }
}

export const videoCanvasWorkspaceName = "镜作视频生成画布";

type LibtvRunner = typeof runLibtv;

type WorkspaceListResponse = {
  folders?: Array<{ id?: number | string; name?: string }> | null;
};

/** Resolve the dedicated website workspace once. Exact-name matching prevents a
 * similarly named folder from silently receiving generated canvases. */
export async function resolveVideoCanvasWorkspaceId(
  execute: LibtvRunner = runLibtv,
  options: { signal?: AbortSignal } = {},
  teamId?: number,
) {
  const scopeArgs = teamId === undefined ? [] : ["-t", String(teamId)];
  const { stdout: listOutput } = await execute([
    "workspace",
    "list",
    "--name",
    videoCanvasWorkspaceName,
    "-s",
    "100",
    ...scopeArgs,
  ], options);
  const listed = parseJsonOutput<WorkspaceListResponse>(listOutput);
  const exactMatch = (listed.folders ?? []).find((folder) => folder.name?.trim() === videoCanvasWorkspaceName);
  const existingId = Number(exactMatch?.id);
  if (Number.isSafeInteger(existingId) && existingId > 0) return existingId;

  const { stdout: createOutput } = await execute([
    "workspace",
    "create",
    videoCanvasWorkspaceName,
    "-d",
    "镜作个人网站的统一视频生成画布文件夹",
    ...scopeArgs,
  ], options);
  const created = parseJsonOutput<{ workspaceId?: number | string }>(createOutput);
  const workspaceId = Number(created.workspaceId);
  if (!Number.isSafeInteger(workspaceId) || workspaceId <= 0) {
    throw new Error("LibTV 文件夹创建成功，但没有返回 workspaceId。");
  }
  return workspaceId;
}

const videoWorkspaceRuntimeKey = Symbol.for("jingzuo.libtv-video-workspace.v2");

type VideoWorkspaceScope = { key: string; teamId: number };
type VideoWorkspaceRuntime = { pendingByScope: Map<string, Promise<number>> };

function getVideoWorkspaceRuntime() {
  const store = globalThis as typeof globalThis & { [videoWorkspaceRuntimeKey]?: VideoWorkspaceRuntime };
  return store[videoWorkspaceRuntimeKey] ??= { pendingByScope: new Map() };
}

export function videoWorkspaceScope(value: unknown): VideoWorkspaceScope {
  const info = value as { user?: { uuid?: string; id?: number | string }; activeAccount?: { accountId?: number | string; accountType?: number | string }; teamId?: number | string | null } | null;
  const userId = String(info?.user?.uuid ?? info?.user?.id ?? "").trim();
  const accountId = String(info?.activeAccount?.accountId ?? "").trim();
  const personal = Number(info?.activeAccount?.accountType) === 1;
  const teamId = personal ? 0 : Number(info?.teamId);
  if (!userId || !accountId || !Number.isSafeInteger(teamId) || teamId < 0 || (!personal && teamId === 0)) {
    throw new LibtvCliError(503, "无法确认当前 LibTV 账户，请重新授权后再试。");
  }
  return { key: JSON.stringify([userId, accountId, teamId]), teamId };
}

/** Resolve a fresh workspace in the current account; share only in-flight
 * lookups for the same account, never a workspace ID from a previous login. */
export async function getVideoWorkspaceDestination(execute: LibtvRunner = runLibtv, options: { signal?: AbortSignal } = {}) {
  const { stdout } = await execute(["account", "info"], { ...options, timeoutMs: 12000 });
  const scope = videoWorkspaceScope(parseJsonOutput(stdout));
  const configuredId = Number(process.env.LIBTV_VIDEO_WORKSPACE_ID);
  if (Number.isSafeInteger(configuredId) && configuredId > 0) return { workspaceId: configuredId, teamId: scope.teamId };
  const runtime = getVideoWorkspaceRuntime();
  let pending = runtime.pendingByScope.get(scope.key);
  if (!pending) {
    pending = resolveVideoCanvasWorkspaceId(execute, options, scope.teamId);
    runtime.pendingByScope.set(scope.key, pending);
  }
  try { return { workspaceId: await pending, teamId: scope.teamId }; }
  finally { if (runtime.pendingByScope.get(scope.key) === pending) runtime.pendingByScope.delete(scope.key); }
}

export async function ensureVideoCanvasWorkspace(options: { signal?: AbortSignal } = {}) {
  return (await getVideoWorkspaceDestination(runLibtv, options)).workspaceId;
}

export function buildVideoProjectCreateArgs(projectName: string, workspaceId: number, teamId?: number) {
  return [
    "project",
    "create",
    projectName,
    "-d",
    `${projectName} · Ai工作台批量视频画布`,
    ...(teamId === undefined ? [] : ["-t", String(teamId)]),
    "-w",
    String(workspaceId),
  ];
}

export async function createVideoProject(stamp: number, requestedName?: string, options: { signal?: AbortSignal } = {}) {
  const projectName = sanitizeName(requestedName ?? `QYH video ${stamp}`, `QYH video ${stamp}`);
  const { workspaceId, teamId } = await getVideoWorkspaceDestination(runLibtv, options);
  const { stdout } = await runLibtv(buildVideoProjectCreateArgs(projectName, workspaceId, teamId), options);
  const created = parseJsonOutput<{ uuid?: string; projectUuid?: string; projectMeta?: { uuid?: string } }>(stdout);
  const projectUuid = created.projectMeta?.uuid ?? created.projectUuid ?? created.uuid;
  if (!projectUuid) throw new Error("LibTV 画布创建成功，但没有返回 projectUuid。");
  return projectUuid;
}

type ModelProperty = {
  enum?: unknown[];
  min?: number;
  max?: number;
  default?: string | number;
  originalField?: string;
};

type VideoModelResponse = {
  modelKey?: string;
  modelName?: string;
  schema?: {
    properties?: Record<string, ModelProperty | unknown>;
    config?: {
      settings?: string[] | Record<string, string[]>;
      generateTypes?: {
        text?: unknown;
      };
    };
  };
};

export type VideoReferenceSummary = {
  imageCount: number;
  videoCount: number;
};

export type VideoModelRuntime = {
  modelKey: string;
  modelName: string;
  modeType: string;
  settings: Array<[key: string, value: string | number]>;
};

function readModeRange(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const min = Number(value[0]);
  const max = Number(value[1]);
  return Number.isFinite(min) && Number.isFinite(max) ? [min, max] : null;
}

export function selectVideoModeType(modeItems: Record<string, unknown>, references: VideoReferenceSummary) {
  const total = references.imageCount + references.videoCount;
  const candidates = total === 0
    ? ["text2video"]
    : references.videoCount > 0 && references.imageCount > 0
    ? ["mixed2video", "videoEdit2video", "video2video"]
    : references.videoCount > 0
      ? ["video2video", "videoEdit2video", "mixed2video"]
      : references.imageCount === 1
        ? ["singleImage2video", "image2video", "mixed2video", "frames2video"]
        : ["image2video", "mixed2video", "frames2video", "singleImage2video"];

  for (const candidate of candidates) {
    const range = readModeRange(modeItems[candidate]);
    if (range && total >= range[0] && total <= range[1]) return candidate;
  }

  const supported = Object.keys(modeItems).join("、") || "无";
  throw new LibtvCliError(400, `当前模型不支持这组参考素材。可用输入模式：${supported}。`);
}

function getEnumValues(property: ModelProperty | undefined) {
  if (!Array.isArray(property?.enum)) return [];
  return property.enum
    .map((item) => {
      if (typeof item === "string" || typeof item === "number") return String(item);
      if (item && typeof item === "object" && "value" in item) return String((item as { value: unknown }).value);
      return "";
    })
    .filter(Boolean);
}

function normalizePropertyValue(property: ModelProperty | undefined, value: string, label: string) {
  const enumValues = getEnumValues(property);
  if (!enumValues.length) return value;
  const exact = enumValues.find((item) => item === value) ?? enumValues.find((item) => item.toLowerCase() === value.toLowerCase());
  if (!exact) throw new LibtvCliError(400, `${label}不支持 ${value}，可选值：${enumValues.join("、")}。`);
  return exact;
}

export async function resolveVideoModelRuntime(
  settings: NormalizedVideoSettings,
  references: VideoReferenceSummary,
  options: { signal?: AbortSignal } = {},
): Promise<VideoModelRuntime> {
  const { stdout } = await runLibtv(["model", settings.modelKey], options);
  const response = parseJsonOutput<VideoModelResponse>(stdout);
  return buildVideoModelRuntime(response, settings, references);
}

/** Use the mode's visible properties and originalField, not a generic field guess.
 * Some models show quality+auto resolution or an auto ratio only for images. */
export function buildVideoModelRuntime(response: VideoModelResponse, settings: NormalizedVideoSettings, references: VideoReferenceSummary): VideoModelRuntime {
  if (settings.modelKey === "omnihuman-1.5") throw new LibtvCliError(400, "OmniHuman 1.5 需要音频驱动素材。当前网站仅支持图片与视频参考，请在 LibTV 上传音频后生成。");
  const properties = response.schema?.properties ?? {};
  const modeItemsValue = properties.modeType;
  const modeItems = modeItemsValue && typeof modeItemsValue === "object" && "items" in modeItemsValue
    ? ((modeItemsValue as { items?: Record<string, unknown> }).items ?? {})
    : {};
  const totalReferences = references.imageCount + references.videoCount;
  const supportsTextToVideo = Boolean(response.schema?.config?.generateTypes?.text);
  const modeType = totalReferences === 0 && supportsTextToVideo
    ? "text2video"
    : selectVideoModeType(modeItems, references);
  const layout = response.schema?.config?.settings;
  const activeKeys = Array.isArray(layout) ? layout : layout?.[modeType] ?? Object.keys(properties);
  const active = activeKeys.map(key => ({ key, property: properties[key] as ModelProperty | undefined })).filter(item => item.property && typeof item.property === "object");
  const output: Array<[string, string | number]> = [];
  const qualityProperties = active.filter(item => ["quality", "resolution"].includes(item.property?.originalField ?? item.key));
  const primaryQuality = qualityProperties.find(item => getEnumValues(item.property).some(value => value.toLowerCase() === settings.resolution.toLowerCase()))
    ?? qualityProperties.find(item => !getEnumValues(item.property).every(value => value === "auto")) ?? qualityProperties[0];
  const defaultValue = (property: ModelProperty | undefined) => {
    const values = getEnumValues(property);
    return property?.default !== undefined && (!values.length || values.includes(String(property.default))) ? property.default : values[0];
  };
  for (const item of active) {
    const property = item.property;
    const field = property?.originalField ?? item.key;
    if (["ratio", "aspectRatio", "aspect_ratio"].includes(field)) {
      const values = getEnumValues(property);
      // Auto-only modes derive the aspect from the input rather than this control.
      const autoOnly = item.key.includes("auto") || values.length === 1 && ["auto", "adaptive"].includes(values[0]);
      const value = autoOnly ? defaultValue(property) : settings.ratio === "adaptive" && values.includes("auto") ? "auto" : normalizePropertyValue(property, settings.ratio, "画面比例");
      if (value !== undefined) output.push([field, value]);
    } else if (["resolution", "quality"].includes(field)) {
      const value = item === primaryQuality ? normalizePropertyValue(property, settings.resolution, "清晰度") : defaultValue(property);
      if (value !== undefined) output.push([field, value]);
    } else if (field === "duration" && !getVideoModelOption(settings.modelKey)?.duration.fromMedia) {
      if (typeof property?.min === "number" && settings.duration < property.min) throw new LibtvCliError(400, `当前模型最短支持 ${property.min} 秒。`);
      if (typeof property?.max === "number" && settings.duration > property.max) throw new LibtvCliError(400, `当前模型最长支持 ${property.max} 秒。`);
      normalizePropertyValue(property, String(settings.duration), "视频时长（秒）");
      output.push([field, settings.duration]);
    } else if (field === "enableSound" && property?.default !== undefined) output.push([field, property.default]);
  }
  const modelName = settings.model;
  return {
    modelKey: response.modelKey ?? settings.modelKey,
    modelName,
    modeType,
    settings: [
      ["model", modelName],
      ["modeType", modeType],
      ...output,
      ["count", settings.count],
    ],
  };
}

export function decodeDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("参考素材格式无效，请重新上传。");
  const mimeType = match[1]!;
  const buffer = Buffer.from(match[2]!, "base64");
  const ext = mimeType.includes("mp4")
    ? "mp4"
    : mimeType.includes("webm")
      ? "webm"
      : mimeType.includes("quicktime") || mimeType.includes("mov")
        ? "mov"
        : mimeType.includes("png")
          ? "png"
          : mimeType.includes("webp")
            ? "webp"
            : "jpg";
  const mediaType: "image" | "video" = mimeType.startsWith("video/") ? "video" : "image";
  return { buffer, ext, mimeType, mediaType };
}

export function findVideoUrl(value: unknown): string | undefined {
  if (typeof value === "string") {
    if (/^https?:\/\/.+\.(mp4|mov|webm)(\?.*)?$/i.test(value)) return value;
    if (/^https?:\/\/.+(video|mp4|webm|mov)/i.test(value)) return value;
    return undefined;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findVideoUrl(item);
      if (found) return found;
    }
    return undefined;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      const found = findVideoUrl(item);
      if (found) return found;
    }
  }
  return undefined;
}

export function findNodeKey(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  for (const key of ["nodeKey", "newNodeKey", "id", "key"]) {
    if (typeof record[key] === "string") return record[key] as string;
  }
  return undefined;
}

export type UploadedReference = { nodeName: string; mediaType: "image" | "video" };

/** Writes each reference to a temp file and uploads it to LibTV as a named
 *  node. Returns the node names so they can be referenced in the prompt. */
export async function uploadReferences(
  projectUuid: string,
  tempDir: string,
  stamp: number,
  referenceImages: Array<{ dataUrl?: string; referenceId?: string; mimeType?: string }>,
  options: { signal?: AbortSignal } = {},
): Promise<UploadedReference[]> {
  const uploaded: UploadedReference[] = [];

  for (const [index, image] of referenceImages.entries()) {
    let filePath: string;
    let mediaType: "image" | "video";
    if (image.referenceId) {
      const stagedPath = await resolveVideoReferencePath(image.referenceId);
      filePath = path.join(tempDir, `reference-video-${index + 1}${path.extname(stagedPath)}`);
      await copyFile(stagedPath, filePath);
      mediaType = "video";
    } else {
      const decoded = decodeDataUrl(image.dataUrl!);
      filePath = path.join(tempDir, `product-${index + 1}.${decoded.ext}`);
      mediaType = decoded.mediaType;
      await writeFile(filePath, decoded.buffer);
    }
    const label = mediaType === "video" ? "参考视频" : "产品参考图";
    const uploadName = sanitizeName(`${label}-${stamp}-${index + 1}`, `${label}-${index + 1}`);
    const uploadArgs = [
      "upload",
      uploadName,
      "-p",
      projectUuid,
      "-f",
      filePath,
      "-t",
      mediaType,
      "--x",
      String(index * 240),
      "--y",
      "0",
    ];
    await uploadLibtvWithRecovery({
      signal: options.signal,
      upload: () => runLibtv(uploadArgs, options),
      referenceExists: async () => {
        const { stdout } = await runLibtv(["project", projectUuid], options);
        return hasLibtvReference(parseJsonOutput(stdout), uploadName, mediaType);
      },
    });
    uploaded.push({ nodeName: uploadName, mediaType });
  }

  return uploaded;
}

export async function ensureTempDir(stamp: number) {
  const tempDir = path.join(os.tmpdir(), `qyh-libtv-${stamp}-${Math.random().toString(16).slice(2)}`);
  await mkdir(tempDir, { recursive: true });
  return {
    dir: tempDir,
    cleanup: () => rm(tempDir, { recursive: true, force: true }).catch(() => undefined),
  };
}
