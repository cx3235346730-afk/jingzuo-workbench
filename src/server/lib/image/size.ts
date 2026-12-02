export type ImageSizePreset = "1k" | "2k" | "4k";
export type ImageAspect = "square" | "landscape" | "portrait";

export const imageSizePresetMap: Record<ImageSizePreset, Record<ImageAspect, string>> = {
  "1k": { square: "1024x1024", landscape: "1024x576", portrait: "576x1024" },
  "2k": { square: "2048x2048", landscape: "2048x1152", portrait: "1152x2048" },
  "4k": { square: "2880x2880", landscape: "3840x2160", portrait: "2160x3840" },
};

export function inferImageAspect(prompt: string): ImageAspect {
  if (/(?:9\s*[:：]\s*16|3\s*[:：]\s*4|竖图|竖版|纵向|手机壁纸|portrait|vertical)/i.test(prompt)) return "portrait";
  if (/(?:16\s*[:：]\s*9|4\s*[:：]\s*3|21\s*[:：]\s*9|横图|横版|横向|宽屏|landscape|horizontal)/i.test(prompt)) return "landscape";
  return "square";
}

export function normalizeExplicitImageSize(value: string | undefined) {
  const match = value?.trim().match(/^(\d{3,4})x(\d{3,4})$/i);
  if (!match) return undefined;

  const width = Number(match[1]);
  const height = Number(match[2]);
  const valid =
    width >= 512 &&
    height >= 512 &&
    width <= 3840 &&
    height <= 3840 &&
    width % 16 === 0 &&
    height % 16 === 0 &&
    width * height <= 8_294_400 &&
    Math.max(width, height) / Math.min(width, height) <= 3;

  return valid ? `${width}x${height}` : undefined;
}

export function resolveImageSize(
  prompt: string,
  sizePreset: ImageSizePreset | undefined,
  explicitSize: string | undefined,
  explicitAspect?: ImageAspect,
) {
  if (sizePreset && imageSizePresetMap[sizePreset]) {
    const aspect = explicitAspect && imageSizePresetMap[sizePreset][explicitAspect]
      ? explicitAspect
      : inferImageAspect(prompt);
    return imageSizePresetMap[sizePreset][aspect];
  }
  return normalizeExplicitImageSize(explicitSize) ?? "2048x2048";
}

export function parseImageSize(size: string) {
  const [width, height] = size.split("x").map((value) => Number.parseInt(value, 10));
  return { width: Number.isFinite(width) ? width : 2048, height: Number.isFinite(height) ? height : 2048 };
}
