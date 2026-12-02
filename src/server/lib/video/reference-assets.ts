import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { maxReplicateVideoBytes } from "@/lib/video/replicate";
import { videoReferencesDir } from "../paths";

const videoReferenceLifetimeMs = 24 * 60 * 60 * 1000;
const referenceIdPattern = /^[0-9a-f-]{36}\.(?:mp4|webm|mov|m4v)$/i;

export class VideoReferenceAssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VideoReferenceAssetError";
  }
}

function getVideoReferenceExtension(file: Pick<File, "name" | "type">) {
  const mimeType = file.type.toLowerCase();
  if (mimeType === "video/mp4") return "mp4";
  if (mimeType === "video/webm") return "webm";
  if (mimeType === "video/quicktime") return "mov";
  if (mimeType === "video/x-m4v") return "m4v";
  const extension = file.name.split(".").pop()?.toLowerCase();
  return extension === "mp4" || extension === "webm" || extension === "mov" || extension === "m4v"
    ? extension
    : null;
}

export function normalizeVideoReferenceId(value: unknown) {
  if (typeof value !== "string" || !referenceIdPattern.test(value)) return null;
  return value.toLowerCase();
}

export async function cleanupExpiredVideoReferences(now = Date.now()) {
  await mkdir(videoReferencesDir, { recursive: true });
  const entries = await readdir(videoReferencesDir, { withFileTypes: true });
  await Promise.all(entries.flatMap((entry) => {
    if (!entry.isFile() || !normalizeVideoReferenceId(entry.name)) return [];
    const filePath = path.join(videoReferencesDir, entry.name);
    return [stat(filePath)
      .then((metadata) => now - metadata.mtimeMs > videoReferenceLifetimeMs ? rm(filePath, { force: true }) : undefined)
      .catch(() => undefined)];
  }));
}

export async function saveVideoReference(file: File) {
  const extension = getVideoReferenceExtension(file);
  if (!extension) throw new VideoReferenceAssetError("参考视频仅支持 MP4、WebM、MOV 或 M4V 格式。");
  if (file.size <= 0) throw new VideoReferenceAssetError("参考视频为空，请重新选择有效文件。");
  if (file.size > maxReplicateVideoBytes) throw new VideoReferenceAssetError("参考视频不能超过 250MB，请压缩后重试。");

  await cleanupExpiredVideoReferences().catch(() => undefined);
  await mkdir(videoReferencesDir, { recursive: true });
  const referenceId = `${randomUUID()}.${extension}`;
  const filePath = path.join(videoReferencesDir, referenceId);
  await writeFile(filePath, Buffer.from(await file.arrayBuffer()), { flag: "wx" });

  return {
    referenceId,
    name: file.name,
    mimeType: file.type || `video/${extension === "mov" ? "quicktime" : extension}`,
    sizeBytes: file.size,
  };
}

export async function resolveVideoReferencePath(value: unknown) {
  const referenceId = normalizeVideoReferenceId(value);
  if (!referenceId) throw new VideoReferenceAssetError("参考视频编号无效，请重新上传视频。");
  const filePath = path.resolve(videoReferencesDir, referenceId);
  if (!filePath.startsWith(`${path.resolve(videoReferencesDir)}${path.sep}`)) {
    throw new VideoReferenceAssetError("参考视频编号无效，请重新上传视频。");
  }

  try {
    const metadata = await stat(filePath);
    if (!metadata.isFile()) throw new Error("not a file");
    if (Date.now() - metadata.mtimeMs > videoReferenceLifetimeMs) {
      await rm(filePath, { force: true }).catch(() => undefined);
      throw new VideoReferenceAssetError("参考视频已过期，请重新上传后再生成。");
    }
    return filePath;
  } catch (error) {
    if (error instanceof VideoReferenceAssetError) throw error;
    throw new VideoReferenceAssetError("参考视频不存在或已被清理，请重新上传后再生成。");
  }
}

export async function deleteVideoReference(value: unknown) {
  const referenceId = normalizeVideoReferenceId(value);
  if (!referenceId) return false;
  await rm(path.join(videoReferencesDir, referenceId), { force: true });
  return true;
}
