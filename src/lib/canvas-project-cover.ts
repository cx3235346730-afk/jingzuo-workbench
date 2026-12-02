import { getCanvasImageIndex } from "./canvas-node-interactions";

export type CanvasCoverItem = { id: string; type: "image" | "video" | "text"; source: string; poster?: string };

type CoverNode = {
  id: string;
  data: {
    kind: string;
    source?: string;
    mimeType?: string;
    imageUrls?: string[];
    videoUrl?: string;
    videoUrls?: string[];
    videoReference?: { source: string };
    activeImageIndex?: number;
    poster?: string;
    text?: string;
    analysis?: string;
    prompt?: string;
    rows?: unknown[];
  };
};

function mediaSource(value: unknown, mimeType?: string) {
  if (typeof value !== "string") return undefined;
  let source = value.trim();
  // Files with an empty browser MIME type can be imported by extension. Restore
  // their recorded type for preview without changing the saved source.
  if (/^data:(?:application\/octet-stream)?;base64,/i.test(source) && /^(?:image|video)\//i.test(mimeType ?? "")) source = source.replace(/^data:(?:application\/octet-stream)?(?=;base64,)/i, `data:${mimeType}`);
  return /^(?:https?:\/\/|blob:|data:(?:image|video)\/|\/(?!\/))/i.test(source) ? source : undefined;
}

function firstText(data: CoverNode["data"]) {
  const row = Array.isArray(data.rows) ? data.rows.find(item => item && typeof item === "object" && typeof (item as Record<string, unknown>).plotDescription === "string") as Record<string, unknown> | undefined : undefined;
  const value = [data.text, data.analysis, data.prompt, row?.plotDescription].find(item => typeof item === "string" && item.trim());
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 160) : "";
}

/** Select a few actual visible assets from a saved canvas; never mutate its nodes. */
export function getCanvasProjectCover(nodes: readonly CoverNode[], limit = 3): CanvasCoverItem[] {
  const max = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 3;
  if (!max) return [];
  const visual: CanvasCoverItem[] = [];
  const text: CanvasCoverItem[] = [];
  const seen = new Set<string>();
  for (const node of nodes) {
    const data = node.data;
    let type: "image" | "video" | undefined;
    let source: string | undefined;
    let poster: string | undefined;
    if (data.kind === "media" && data.mimeType?.startsWith("image/")) { type = "image"; source = mediaSource(data.source, data.mimeType); }
    else if (data.kind === "media" && data.mimeType?.startsWith("video/")) { type = "video"; source = mediaSource(data.source, data.mimeType); poster = mediaSource(data.poster); }
    else if (data.kind === "image" && Array.isArray(data.imageUrls) && data.imageUrls.length) {
      type = "image";
      source = mediaSource(data.imageUrls[getCanvasImageIndex(data.activeImageIndex, data.imageUrls.length)]) ?? data.imageUrls.map(value => mediaSource(value)).find(Boolean);
    } else if (data.kind === "video" || data.kind === "video-clip") {
      type = "video";
      const urls = Array.isArray(data.videoUrls) && data.videoUrls.length ? data.videoUrls : [data.videoUrl];
      const result = mediaSource(urls[getCanvasImageIndex(data.activeImageIndex, urls.length)]) ?? mediaSource(data.videoUrl);
      source = result ?? mediaSource(data.videoReference?.source);
      poster = result ? mediaSource(data.poster) : undefined;
    }
    if (type && source && !seen.has(source)) {
      seen.add(source);
      visual.push({ id: node.id, type, source, ...(poster ? { poster } : {}) });
      if (visual.length === max) return visual;
    }
    if (["text", "script", "storyboard"].includes(data.kind)) {
      const content = firstText(data);
      if (content && !seen.has(content) && text.length < max) { seen.add(content); text.push({ id: node.id, type: "text", source: content }); }
    }
  }
  return [...visual, ...text].slice(0, max);
}
