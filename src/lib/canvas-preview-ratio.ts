import type { CanvasField, CanvasParam } from "./canvas-models";

type Dimensions = { width: number; height: number };
type PreviewNode = {
  kind: string; previewRatio?: string; generationParams?: Record<string, CanvasParam>;
  imageRatio?: string; videoRatio?: string; imageEffect?: unknown; mimeType?: string;
};

/** Keep the short edge of a visual node the same size in either orientation. */
export function getCanvasPreviewNodeWidth(ratio?: string): number {
  const parsed = parseCanvasPreviewRatio(ratio);
  if (!parsed) return 320;
  const [width, height] = parsed.split(" / ").map(Number);
  return Math.min(960, 320 * Math.max(1, width / height));
}

/** Keep provider wire values out of layout; aliases can use their displayed ratio. */
export function parseCanvasPreviewRatio(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*[:/：]\s*(\d+(?:\.\d+)?)$/);
  if (!match) return undefined;
  const width = Number(match[1]); const height = Number(match[2]);
  return width > 0 && height > 0 && Number.isFinite(width / height) ? `${width} / ${height}` : undefined;
}

export function getCanvasModelPreviewRatio(fields: CanvasField[], params: Record<string, CanvasParam>): string {
  const field = fields.find(field => /ratio|比例|画幅/i.test(`${field.key} ${field.label}`));
  if (!field) return "auto";
  const value = params[field.key] ?? field.default;
  const option = field.options.find(option => JSON.stringify(option.value) === JSON.stringify(value));
  return parseCanvasPreviewRatio(value) ?? parseCanvasPreviewRatio(option?.label) ?? "auto";
}

function naturalRatio(dimensions?: Dimensions) {
  return dimensions && Number.isFinite(dimensions.width) && Number.isFinite(dimensions.height) && dimensions.width > 0 && dimensions.height > 0
    ? `${dimensions.width} / ${dimensions.height}` : undefined;
}

function selectedRatio(data: PreviewNode) {
  const entry = Object.entries(data.generationParams ?? {}).find(([key]) => /ratio|比例|画幅/i.test(key));
  return data.imageEffect ? data.imageRatio : data.previewRatio ?? entry?.[1] ?? (data.kind === "image" ? data.imageRatio : data.videoRatio);
}

/** Avoid reading the full graph when an explicit or result ratio already wins. */
export function canvasPreviewNeedsReferenceDimensions(data: PreviewNode, result?: Dimensions) {
  const video = data.kind === "video" || data.kind === "video-clip" || data.kind === "media" && data.mimeType?.startsWith("video/");
  return (data.kind === "image" || Boolean(video)) && !naturalRatio(result) && !parseCanvasPreviewRatio(selectedRatio(data));
}

export function getCanvasNodePreviewRatio(data: PreviewNode, result?: Dimensions, reference?: Dimensions): string | undefined {
  const video = data.kind === "video" || data.kind === "video-clip" || data.kind === "media" && data.mimeType?.startsWith("video/");
  if (data.kind !== "image" && !video) return undefined;
  // Old drafts store the provider's original or aliased ratio key without a UI hint.
  const selected = selectedRatio(data);
  // Display existing videos at their true dimensions even when the next generation
  // is configured for a different aspect ratio. Keep all pixels visible.
  return (video ? naturalRatio(result) : undefined) ?? parseCanvasPreviewRatio(selected) ?? naturalRatio(result) ?? naturalRatio(reference) ?? (data.kind === "image" ? "1 / 1" : "16 / 9");
}
