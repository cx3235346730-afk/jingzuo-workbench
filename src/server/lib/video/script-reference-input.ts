import type { ChatContentPart } from "../providers/types";
import { PRODUCT_REFERENCE_MAX_COUNT, PRODUCT_REFERENCE_TOTAL_MAX_BYTES, PRODUCT_REFERENCE_REQUEST_MAX_BYTES } from "@/lib/product-reference-limits";

export const SCRIPT_REFERENCE_MAX_COUNT = PRODUCT_REFERENCE_MAX_COUNT;
export const SCRIPT_REFERENCE_MAX_BYTES = PRODUCT_REFERENCE_TOTAL_MAX_BYTES;
export const SCRIPT_REQUEST_MAX_BYTES = PRODUCT_REFERENCE_REQUEST_MAX_BYTES;
export type ScriptReferenceImage = { dataUrl: string };

/** Only user-uploaded inline images; never fetch a supplied URL or local path. */
export function resolveScriptReferenceImages(value: unknown): ScriptReferenceImage[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > SCRIPT_REFERENCE_MAX_COUNT) throw new Error(`脚本分析最多使用 ${SCRIPT_REFERENCE_MAX_COUNT} 张产品图片，请减少图片后重试。`);
  let totalBytes = 0;
  return value.map((item: unknown, index) => {
    const image = item && typeof item === "object" ? item as Record<string, unknown> : null;
    const dataUrl = typeof image?.dataUrl === "string" ? image.dataUrl : "";
    const match = dataUrl.match(/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match || match[2].length % 4 !== 0) throw new Error(`第 ${index + 1} 张产品图片格式不正确，请重新上传 JPG、PNG、WebP 或静态 GIF。`);
    const bytes = Buffer.from(match[2], "base64");
    const validHeader = match[1] === "png" ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : match[1] === "jpeg" ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : match[1] === "webp" ? bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
      : /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6));
    if (!validHeader || bytes.toString("base64") !== match[2]) throw new Error(`第 ${index + 1} 张产品图片无法识别，请重新上传。`);
    if (bytes.length > 20 * 1024 * 1024) throw new Error("单张产品图片不能超过 20 MB，请压缩后重试。");
    totalBytes += bytes.length;
    if (totalBytes > SCRIPT_REFERENCE_MAX_BYTES) throw new Error(`产品图片合计不能超过 ${SCRIPT_REFERENCE_MAX_BYTES / 1024 / 1024} MB，请重新选择图片以自动优化后重试。`);
    return { dataUrl };
  });
}

export function buildVideoScriptUserContent(requirement: string, references: ScriptReferenceImage[], typeLabel: string, totalSeconds: number): ChatContentPart[] {
  if (requirement.length > 6000) throw new Error("视频制作要求请控制在 6000 字以内。");
  if (!requirement.trim() && !references.length) throw new Error("请上传产品图片或填写视频制作要求，然后生成脚本。");
  return [
    { type: "text", text: requirement.trim() || `请根据我上传的产品图片，自动分析并策划一支 ${totalSeconds} 秒的 ${typeLabel} 视频，${typeLabel === "TVC" ? `先分析适合 TVC 广告的真实卖点，再输出覆盖完整 ${totalSeconds} 秒的一段图生视频提示词${totalSeconds > 15 ? "，另外附上每段不超过 15 秒的拆分提示词" : "，不需要拆分提示词"}` : "输出分段可复制提示词"}。未提供的产品规格与功能不要猜测。` },
    ...references.map(image => ({ type: "image_url" as const, image_url: { url: image.dataUrl, detail: "high" as const } })),
  ];
}
