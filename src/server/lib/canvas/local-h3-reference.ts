import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { CanvasReference } from "@/lib/canvas-models";
import { resolvePublicAssetPath } from "../paths";
import { h3VideosDir, isH3JobId } from "../video/local-h3";

const limit = 50 * 1024 * 1024;
export async function localH3VideoReference(ref: CanvasReference): Promise<string> {
  if (!/^video\/(mp4|webm|quicktime)$/.test(ref.mimeType)) throw new Error("参考视频仅支持 MP4、WebM 或 MOV。");
  if (ref.source.startsWith("data:")) return ref.source;
  const h3Id = /^\/api\/local-h3\/videos\/([^/?]+)$/.exec(ref.source)?.[1];
  const file = h3Id && isH3JobId(h3Id) ? path.join(h3VideosDir, `${h3Id}.mp4`) : resolvePublicAssetPath(ref.source);
  let bytes: Buffer;
  if (file) {
    if ((await stat(file)).size > limit) throw new Error("参考视频不能超过 50MB。");
    bytes = await readFile(file);
  } else {
    if (!/^https?:\/\//i.test(ref.source)) throw new Error("参考视频链接无效，请重新上传素材。");
    const response = await fetch(ref.source, { cache: "no-store", signal: AbortSignal.timeout(90_000) });
    if (!response.ok || !response.body) throw new Error("参考视频无法下载，请重新上传素材。");
    if (Number(response.headers.get("content-length")) > limit) { await response.body.cancel(); throw new Error("参考视频不能超过 50MB。"); }
    const chunks: Uint8Array[] = []; let length = 0;
    const reader = response.body.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read(); if (done) break;
        length += value.length;
        if (length > limit) { await reader.cancel(); throw new Error("参考视频不能超过 50MB。"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    bytes = Buffer.concat(chunks);
  }
  return `data:${ref.mimeType};base64,${bytes.toString("base64")}`;
}
