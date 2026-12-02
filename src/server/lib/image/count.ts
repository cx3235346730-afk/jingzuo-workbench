/**
 * Parses "how many images" the user wants from a free-text prompt.
 *
 * Accepts explicit numbers (1–10), Arabic digit + 量词 ("3 张"), and Chinese
 * numerals ("十张", "两张"). Anything unresolvable defaults to 1. Always clamps
 * to the 1–10 ceiling enforced everywhere (chat gallery, workflow jobs, ...).
 */
const chineseNumbers: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

export function clampImageCount(value: number) {
  return Math.max(1, Math.min(10, Math.floor(value)));
}

export function getRequestedImageCount(prompt: string, value?: number) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return clampImageCount(value);
  }

  const arabicMatch = prompt.match(/(?:生成|出|做|画|制作)?\s*(\d{1,2})\s*(?:张|个|幅)/);
  if (arabicMatch) return clampImageCount(Number(arabicMatch[1]));

  const chineseMatch = prompt.match(/(?:生成|出|做|画|制作)?\s*(十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅)/);
  if (chineseMatch) {
    const token = chineseMatch[1]!;
    const parsed = token.startsWith("十") && token.length > 1 ? 10 + (chineseNumbers[token.slice(1)] ?? 0) : chineseNumbers[token];
    return clampImageCount(parsed ?? 1);
  }

  return 1;
}

export function enhancePrompt(prompt: string, count: number, index: number) {
  if (count <= 1) return prompt;
  return `${prompt}\n\n这是 ${count} 张独立图片中的第 ${index} 张。请只生成一个完整场景，不要拼贴图、不要九宫格、不要分屏、不要把多张场景合成在同一张图里。请让这一张和其他张在场景、构图或环境上有明显差异。`;
}

export function normalizePromptForBatch(prompt: string) {
  return prompt
    .replace(/(生成|出|做|画|制作)\s*(\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(张|个|幅)/g, "$1一$3")
    .replace(/(\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(张|个|幅)(?=.{0,8}(?:图片|图|照片|场景|主图|海报|封面|效果图|应用图))/g, "一$2");
}

export function enhanceBatchPrompt(prompt: string, count: number) {
  if (count <= 1) return prompt;
  return [
    normalizePromptForBatch(prompt),
    "",
    `本次接口会返回 ${count} 个独立图片结果。`,
    "每个结果只生成一张完整图片，不要拼贴图、不要九宫格、不要分屏、不要联系表、不要把多张图合成在同一张画布里。",
    "请让每个独立结果在场景、构图、角度、环境或细节上有明显差异，但保持同一主题和质量要求。",
  ].join("\n");
}

export function addResolutionInstruction(prompt: string, size: string, sizePreset: "1k" | "2k" | "4k" | undefined) {
  if (!sizePreset) return prompt;
  return `${prompt}\n\nResolution requirement: generate natively at ${size} (${sizePreset.toUpperCase()} preset), with crisp details, high-frequency texture, clean edges, and no upscaled blur.`;
}
