import { readFileAsDataUrl } from "./image-compression";
import { PRODUCT_REFERENCE_MAX_COUNT, PRODUCT_REFERENCE_SOURCE_MAX_BYTES, PRODUCT_REFERENCE_MAX_BYTES } from "./product-reference-limits";
export { PRODUCT_REFERENCE_MAX_COUNT, PRODUCT_REFERENCE_SOURCE_MAX_BYTES, PRODUCT_REFERENCE_MAX_BYTES } from "./product-reference-limits";

// Twenty prepared images stay below the script API's 64 MiB decoded limit,
// including Base64 expansion. This is deliberately not the chat's 1280px preset.
const MAX_EDGE = 6144;
const MAX_PIXELS = 24_000_000;
const supportedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function inlineImageBytes(dataUrl: string): number {
  const match = dataUrl.match(/^data:image\/(?:jpeg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || match[1].length % 4) throw new Error("图片格式无效，请重新上传 JPG、PNG、WebP 或 GIF。");
  return match[1].length / 4 * 3 - (match[1].endsWith("==") ? 2 : match[1].endsWith("=") ? 1 : 0);
}

function encodeCanvas(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    // WebP keeps transparency. Browsers without this encoder fall back to PNG,
    // whose actual Blob.type is used rather than mislabelling it as WebP.
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("图片处理失败，请重新上传。")), "image/webp", quality);
  });
}

/** Optimize only a copy: never mutate the user's file, and keep small images exact. */
export async function prepareProductReferenceImage(file: File) {
  if (!supportedTypes.has(file.type)) throw new Error(`${file.name}：请上传 JPG、PNG、WebP 或 GIF 图片。`);
  if (file.size > PRODUCT_REFERENCE_SOURCE_MAX_BYTES) throw new Error(`${file.name}：原图超过 50 MB，请先缩小图片。`);
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  let canvas: HTMLCanvasElement | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`${file.name}：无法识别，请转换为 JPG、PNG 或 WebP 后重试。`));
      image.src = objectUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error(`${file.name}：图片尺寸无效。`);
    if (file.size <= PRODUCT_REFERENCE_MAX_BYTES) {
      return { name: file.name, mimeType: file.type, dataUrl: await readFileAsDataUrl(file), sizeBytes: file.size, originalSizeBytes: file.size };
    }
    canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法处理图片，请更换浏览器重试。");
    let scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight), Math.sqrt(MAX_PIXELS / (image.naturalWidth * image.naturalHeight)));
    for (let attempt = 0; attempt < 6; attempt++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      // Keep high quality and reduce pixels only if the previous encoding still
      // exceeds the budget; do not blindly turn every product image into a thumbnail.
      const blob = await encodeCanvas(canvas, attempt === 0 ? 0.95 : 0.9);
      if (!supportedTypes.has(blob.type)) throw new Error("浏览器返回了不支持的图片格式，请重新上传。");
      if (blob.size <= PRODUCT_REFERENCE_MAX_BYTES) {
        const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
        return { name: `${file.name.replace(/\.[^.]+$/, "") || "product"}.${extension}`, mimeType: blob.type, dataUrl: await readFileAsDataUrl(blob), sizeBytes: blob.size, originalSizeBytes: file.size };
      }
      scale *= Math.min(0.8, Math.sqrt(PRODUCT_REFERENCE_MAX_BYTES / blob.size) * 0.9);
    }
    throw new Error(`${file.name}：图片仍然过大，请裁剪为产品图与参数细节图后上传。`);
  } finally {
    image.src = "";
    URL.revokeObjectURL(objectUrl);
    if (canvas) { canvas.width = 1; canvas.height = 1; }
  }
}

/** Also normalize references restored from older drafts that contained raw files. */
export async function prepareProductReferences<T extends { name: string; dataUrl: string; mimeType: string; sizeBytes: number }>(images: T[]): Promise<T[]> {
  if (images.length > PRODUCT_REFERENCE_MAX_COUNT) throw new Error(`最多上传 ${PRODUCT_REFERENCE_MAX_COUNT} 张产品图片，请移除多余图片后重试。`);
  const prepared: T[] = [];
  for (const image of images) {
    const bytes = inlineImageBytes(image.dataUrl);
    if (bytes <= PRODUCT_REFERENCE_MAX_BYTES) { prepared.push({ ...image, sizeBytes: bytes }); continue; }
    if (bytes > PRODUCT_REFERENCE_SOURCE_MAX_BYTES) throw new Error(`${image.name}：原图超过 50 MB，请重新选择图片。`);
    const content = image.dataUrl.slice(image.dataUrl.indexOf(",") + 1);
    const decoded = Uint8Array.from(atob(content), char => char.charCodeAt(0));
    const mimeType = image.dataUrl.slice(5, image.dataUrl.indexOf(";"));
    const optimized = await prepareProductReferenceImage(new File([decoded], image.name, { type: mimeType }));
    prepared.push({ ...image, ...optimized });
  }
  return prepared;
}
