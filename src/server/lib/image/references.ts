import { readFile } from "node:fs/promises";
import { resolvePublicAssetPath } from "../paths";

export type ParsedReferenceImage = { blob: Blob; filename: string };

export type ReferenceImageInput = {
  role?: "product" | "style" | "previous" | "edit-reference" | "edit-target";
  name?: string;
  mimeType?: string;
  dataUrl?: string;
};

export function mimeTypeFromFilename(filename: string, fallback = "image/png") {
  const normalized = filename.toLowerCase().split("?")[0]!;
  if (normalized.endsWith(".jpg") || normalized.endsWith(".jpeg")) return "image/jpeg";
  if (normalized.endsWith(".webp")) return "image/webp";
  if (normalized.endsWith(".gif")) return "image/gif";
  if (normalized.endsWith(".avif")) return "image/avif";
  return normalized.endsWith(".png") ? "image/png" : fallback;
}

async function bufferFromImageUrl(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(90_000) });
  if (!response.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

/** Builds the shared instruction prepended when reference images are attached,
 *  so the model treats each slot as a distinct role instead of blending them. */
export function buildReferenceImageRolePrompt(prompt: string, references: { name?: string; role?: ReferenceImageInput["role"] }[]) {
  if (!references.length) return prompt;
  if (references.some(image => image.role === "edit-target")) {
    const roles = references.map((image, index) => `图${index + 1}：${image.role === "edit-target" ? "待修改图，以这张图为底图完成编辑，保留用户未要求改动的内容。" : "参考图，从中提取用户指定的元素、外观或风格。"}`);
    return [prompt, "本次编辑的图片顺序与用途", ...roles].join("\n");
  }
  const roles = references.map((reference, index) => `图${index + 1}（${reference.name ?? `reference-${index + 1}.png`}）：${reference.role === "style" ? "仅为风格参考，延续色板、字体与摄影质感，不复制构图，不作为产品事实或配件依据。" : reference.role === "previous" ? "待修改成图；保留正确内容，按修改指令修正；产品真实性以原始产品参考为准。" : "原始产品事实参考，保持SKU、主体结构、真实颜色、标识与配件，不凭空改造产品。"}`).join("\n");
  return `${prompt}\n\n参考图角色说明：\n${roles}\n\n请按每张图片的明确角色使用参考；产品事实以原始产品图为准，不能从风格图新增商品或功能。本页确认的光线、机位、尺度和背景优先于风格图；不可用样张的暖色、窗影或主体位置覆盖当前页执行要求。`;
}

export async function imageInputToReference(image: ReferenceImageInput): Promise<ParsedReferenceImage | null> {
  if (!image.dataUrl) return null;

  const match = image.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    const mimeType = match[1] || image.mimeType || "image/png";
    return {
      blob: new Blob([Buffer.from(match[2]!, "base64")], { type: mimeType }),
      filename: image.name || `reference.${mimeType.split("/")[1] || "png"}`,
    };
  }

  const localPath = resolvePublicAssetPath(image.dataUrl);
  const buffer = localPath ? await readFile(localPath).catch(() => null) : /^https?:\/\//i.test(image.dataUrl) ? await bufferFromImageUrl(image.dataUrl) : null;
  if (!buffer) return null;

  const mimeType = image.mimeType || mimeTypeFromFilename(image.dataUrl);
  return {
    blob: new Blob([buffer], { type: mimeType }),
    filename: image.name || `reference.${mimeType.split("/")[1] || "png"}`,
  };
}
