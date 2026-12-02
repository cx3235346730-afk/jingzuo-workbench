import type { CanvasReference, ModelSchema } from "./canvas-models";

export type CanvasVideoReference = { name: string; mimeType: string; source: string };

/** A video added inside a video node is still an input, not a generated result. */
export function canvasOwnVideoReference(nodeId: string, reference?: CanvasVideoReference): CanvasReference | undefined {
  if (!reference?.source || !reference.mimeType.startsWith("video/")) return undefined;
  return { id: `${nodeId}:video-reference`, ...reference };
}

export function canvasVideoInputCounts(textInputs: readonly string[], assets: readonly CanvasReference[]) {
  return {
    text: textInputs.filter(value => value.trim()).length,
    image: assets.filter(asset => asset.mimeType.startsWith("image/")).length,
    video: assets.filter(asset => asset.mimeType.startsWith("video/")).length,
  };
}

export function canvasVideoInputLimits(schema: ModelSchema) {
  const props = schema.properties ?? {};
  const modeType = props.modeType && typeof props.modeType === "object" ? props.modeType as Record<string, unknown> : {};
  const rootConfig = props.mixed2videoConfig && typeof props.mixed2videoConfig === "object" ? props.mixed2videoConfig as Record<string, unknown> : {};
  const modeConfig = modeType.mixed2videoConfig && typeof modeType.mixed2videoConfig === "object" ? modeType.mixed2videoConfig as Record<string, unknown> : {};
  const config = { ...rootConfig, ...modeConfig };
  const limit = (key: string) => typeof config[key] === "number" && Number.isFinite(config[key]) && Number(config[key]) >= 0 ? Number(config[key]) : undefined;
  return { text: limit("textMax"), image: limit("imageMax"), video: limit("videoMax") };
}

export function canvasVideoTargetHandle(data?: { kind: string; mimeType?: string }): string | undefined {
  if (!data) return undefined;
  if (data.kind === "image" || data.kind === "media" && data.mimeType?.startsWith("image/")) return "image";
  if (data.kind === "video" || data.kind === "video-clip" || data.kind === "media" && data.mimeType?.startsWith("video/")) return "video";
  return undefined;
}

export function canvasVideoMimeType(source: string) {
  const declared = /^data:(video\/[\w.+-]+);/i.exec(source)?.[1];
  if (declared) return declared.toLowerCase();
  if (/\.webm(?:[?#]|$)/i.test(source)) return "video/webm";
  if (/\.mov(?:[?#]|$)/i.test(source)) return "video/quicktime";
  return "video/mp4";
}
