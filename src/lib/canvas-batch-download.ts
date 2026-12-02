import { getCanvasNodePreviewItems, type CanvasPreviewItem } from "./canvas-node-interactions";
import { fetchDownloadBlob, saveBlobAsDownload } from "./video/browser-download";

type CanvasDownloadData = Parameters<typeof getCanvasNodePreviewItems>[0] & { recordId?: string };
export type CanvasBatchItem = CanvasPreviewItem & { nodeId: string; recordId?: string };

/** Export actual node results and uploaded media, never a placeholder prompt. */
export function collectCanvasBatchItems(nodes: Array<{ id: string; data: CanvasDownloadData }>): CanvasBatchItem[] {
  return nodes.flatMap(node => {
    const textNode = ["text", "script", "storyboard"].includes(node.data.kind);
    if (textNode && !node.data.text?.trim() && !node.data.rows?.length) return [];
    return getCanvasNodePreviewItems(node.data)
      .filter(item => item.type !== "text" || textNode)
      .map(item => ({ ...item, nodeId: node.id, recordId: node.data.recordId }));
  });
}

function extensionFor(item: CanvasBatchItem, blob: Blob) {
  const type = blob.type.toLowerCase();
  if (item.type === "text") return "txt";
  if (type.includes("jpeg")) return "jpg";
  if (type.includes("webp")) return "webp";
  if (type.includes("gif")) return "gif";
  if (type.includes("png")) return "png";
  if (type.includes("webm")) return "webm";
  if (type.includes("quicktime")) return "mov";
  if (type.includes("wav")) return "wav";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("mpeg") && item.type === "audio") return "mp3";
  if (type.includes("mp4")) return item.type === "audio" ? "m4a" : "mp4";
  const original = `${item.title} ${item.source.split(/[?#]/, 1)[0]}`.match(/\.(png|jpe?g|webp|gif|mp4|webm|mov|m4a|mp3|wav|ogg)(?:\s|$)/i)?.[1];
  return original?.toLowerCase() || (item.type === "video" ? "mp4" : item.type === "audio" ? "mp3" : "png");
}

export function canvasBatchFilename(item: CanvasBatchItem, blob: Blob, used: Set<string>) {
  const extension = extensionFor(item, blob);
  const stem = item.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/\.(png|jpe?g|webp|gif|mp4|webm|mov|m4a|mp3|wav|ogg|txt)$/i, "").trim().slice(0, 100) || "画布素材";
  let name = `${stem}.${extension}`;
  let suffix = 2;
  while (used.has(name.toLocaleLowerCase())) name = `${stem} (${suffix++}).${extension}`;
  used.add(name.toLocaleLowerCase());
  return name;
}

export async function loadCanvasBatchItem(item: CanvasBatchItem, fetcher: typeof fetch = fetch) {
  if (item.type === "text") return new Blob([item.source], { type: "text/plain;charset=utf-8" });
  let source = item.source;
  if (/^https:\/\//i.test(source)) {
    const url = new URL(source);
    if (url.hostname === "liblib.art" || url.hostname.endsWith(".liblib.art")) {
      if (item.type === "video") {
        const query = new URLSearchParams({ id: item.recordId || "canvas-preview", name: item.title, url: source });
        source = `/api/videos/download?${query}`;
      } else if (item.type === "image") {
        const { blob } = await fetchDownloadBlob("/api/images/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageUrls: [source], name: item.title, single: true }) }, "media", fetcher);
        return blob;
      }
    }
  }
  return (await fetchDownloadBlob(source, {}, item.type === "video" ? "video" : "media", fetcher)).blob;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
async function crc32(blob: Blob) {
  let crc = 0xffffffff;
  const reader = blob.stream().getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const byte of value) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    }
  } finally { reader.releaseLock(); }
  return (crc ^ 0xffffffff) >>> 0;
}
function header(size: number, write: (view: DataView) => void) {
  const bytes = new Uint8Array(size); write(new DataView(bytes.buffer)); return bytes;
}

/** Store-only ZIP: media are already compressed; compute CRC in chunks. */
export async function createCanvasBatchZip(entries: Array<{ name: string; blob: Blob }>) {
  if (!entries.length || entries.length > 100) throw new Error("请选择 1 至 100 个素材进行打包。");
  const parts: BlobPart[] = []; const central: Uint8Array<ArrayBuffer>[] = []; const encoder = new TextEncoder(); let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name); const size = entry.blob.size;
    if (size > 0xffffffff || offset + size > 0xffffffff) throw new Error("下载包过大，请分批下载。");
    const crc = await crc32(entry.blob);
    const local = header(30, v => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint32(14, crc, true); v.setUint32(18, size, true); v.setUint32(22, size, true); v.setUint16(26, name.length, true); });
    const directory = header(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x800, true); v.setUint32(16, crc, true); v.setUint32(20, size, true); v.setUint32(24, size, true); v.setUint16(28, name.length, true); v.setUint32(42, offset, true); });
    parts.push(local, name, entry.blob); central.push(directory, name); offset += local.length + name.length + size;
  }
  const directorySize = central.reduce((total, part) => total + part.length, 0);
  const end = header(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, directorySize, true); v.setUint32(16, offset, true); });
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}

export type CanvasBatchMode = "individual" | "archive";
export type CanvasPreparedFile = { name: string; blob: Blob };

export async function downloadCanvasBatch(items: CanvasBatchItem[], mode: CanvasBatchMode, options: { fetcher?: typeof fetch; save?: (blob: Blob, name: string) => void; onProgress?: (current: number, total: number) => void } = {}) {
  if (!items.length) throw new Error("所选节点没有可下载的内容。");
  if (items.length > 100) throw new Error("单次最多下载 100 个素材，请分批选择。");
  const used = new Set<string>();
  const save = options.save ?? saveBlobAsDownload;
  const entries: CanvasPreparedFile[] = [];
  const failed: Array<{ title: string; message: string }> = [];
  for (const [index, item] of items.entries()) {
    options.onProgress?.(index + 1, items.length);
    try {
      const blob = await loadCanvasBatchItem(item, options.fetcher);
      const name = canvasBatchFilename(item, blob, used);
      if (mode === "individual") save(blob, name);
      else entries.push({ name, blob });
    } catch (error) { failed.push({ title: item.title, message: error instanceof Error ? error.message : "下载失败" }); }
  }
  if (mode === "archive" && !failed.length) save(await createCanvasBatchZip(entries), "画布素材.zip");
  return { completed: mode === "archive" && failed.length ? 0 : items.length - failed.length, failed };
}
