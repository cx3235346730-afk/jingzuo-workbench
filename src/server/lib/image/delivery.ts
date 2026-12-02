import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { normalizeProductStoryReview, productImageSchema, type ProductStoryReview } from "@/lib/studio/product-story";
import { dataDir, resolvePublicAssetPath } from "../paths";
import { resolveGeneratedImagePath } from "./generated-asset";

export const imageDeliveryTargetSchema = z.string().regex(/^[1-9]\d{0,3}x[1-9]\d{0,3}$/).refine(value => value.split("x").every(dimension => Number(dimension) <= 8192), "目标尺寸每边须为1至8192像素");
export const imageDeliveryCheckCategory = "交付规格（服务器核验）";
const receiptDir = path.join(dataDir, "image-delivery");
const pixel = z.number().int().positive();
const quality = z.string().trim().min(1).max(256);
const receiptSchema = z.object({
  version: z.literal(1), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  width: pixel, height: pixel, originalWidth: pixel.nullable(), originalHeight: pixel.nullable(),
  upscaled: z.boolean(), requestedSize: imageDeliveryTargetSchema,
  requestedQuality: quality.optional(), reportedQuality: quality.optional(),
}).strict();
type Receipt = z.infer<typeof receiptSchema>;
type ReceiptInput = Omit<Receipt, "version" | "sha256">;
export type ImageDeliveryInspection = {
  actualWidth: number | null; actualHeight: number | null;
  targetSize?: string; generationRequestedSize?: string;
  originalWidth: number | null; originalHeight: number | null;
  upscaled: boolean | null; requestedQuality?: string; reportedQuality?: string;
  sha256?: string; provenance: "verified" | "unknown";
  status: "pass" | "warn" | "fail"; detail: string;
};

function generatedFilename(reference: string) {
  const filename = reference.match(/^\/generated-images\/([^/]+)$/)?.[1];
  return filename && resolveGeneratedImagePath(filename) ? filename : undefined;
}

function receiptPath(reference: string) {
  const filename = generatedFilename(reference);
  return filename ? path.join(receiptDir, `${filename}.json`) : undefined;
}

function sha256(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** A private receipt describes server processing, not proof of the upstream's native resolution. */
export async function writeImageDeliveryMetadata(reference: string, buffer: Buffer, input: ReceiptInput) {
  const destination = receiptPath(reference);
  if (!destination) return false;
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    // Explicit allowlist: never persist prompts, provider bodies or credentials.
    const receipt = receiptSchema.parse({
      version: 1, sha256: sha256(buffer), width: input.width, height: input.height,
      originalWidth: input.originalWidth, originalHeight: input.originalHeight,
      upscaled: input.upscaled, requestedSize: input.requestedSize,
      requestedQuality: input.requestedQuality, reportedQuality: input.reportedQuality,
    });
    await mkdir(receiptDir, { recursive: true });
    await writeFile(temporary, JSON.stringify(receipt), { mode: 0o600, flag: "wx" });
    await rename(temporary, destination);
    return true;
  } catch {
    // Receipt failure must not discard an already-saved image or trigger paid retries.
    await unlink(temporary).catch(() => {});
    return false;
  }
}

async function readImageBytes(reference: string) {
  if (!productImageSchema.safeParse(reference).success) return null;
  const data = reference.match(/^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=\r\n]+)$/);
  if (data) return Buffer.from(data[1], "base64");
  const filename = generatedFilename(reference);
  const filenamePath = filename ? resolveGeneratedImagePath(filename) : resolvePublicAssetPath(reference);
  if (!filenamePath) return null;
  const info = await stat(filenamePath);
  if (!info.isFile() || info.size > 64 * 1024 * 1024) return null;
  return readFile(filenamePath);
}

/** Read pixels from bytes; client-supplied dimensions and processing claims are never inputs. */
export async function inspectImageDelivery(reference: string, targetSize?: string): Promise<ImageDeliveryInspection> {
  if (targetSize !== undefined) imageDeliveryTargetSchema.parse(targetSize);
  let actualWidth: number | null = null;
  let actualHeight: number | null = null;
  let hash: string | undefined;
  let receipt: Receipt | undefined;
  try {
    const buffer = await readImageBytes(reference);
    if (buffer?.length) {
      const measured = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
      // JPEG orientation can swap displayed dimensions without changing the encoded pixels.
      const rotated = measured.orientation !== undefined && measured.orientation >= 5 && measured.orientation <= 8;
      actualWidth = (rotated ? measured.height : measured.width) || null;
      actualHeight = (rotated ? measured.width : measured.height) || null;
      hash = sha256(buffer);
      const filename = receiptPath(reference);
      if (filename) {
        const parsed = receiptSchema.safeParse(JSON.parse(await readFile(filename, "utf8")));
        if (parsed.success && parsed.data.sha256 === hash && parsed.data.width === actualWidth && parsed.data.height === actualHeight) receipt = parsed.data;
      }
    }
  } catch {
    // Missing, malformed or mismatched receipts leave measured pixels usable but provenance unknown.
  }
  const inspection: ImageDeliveryInspection = {
    actualWidth, actualHeight, targetSize, sha256: hash,
    generationRequestedSize: receipt?.requestedSize,
    originalWidth: receipt?.originalWidth ?? null, originalHeight: receipt?.originalHeight ?? null,
    upscaled: receipt ? receipt.upscaled || Boolean(receipt.originalWidth && receipt.originalHeight && actualWidth && actualHeight && (receipt.originalWidth < actualWidth || receipt.originalHeight < actualHeight)) : null,
    requestedQuality: receipt?.requestedQuality, reportedQuality: receipt?.reportedQuality,
    provenance: receipt ? "verified" : "unknown", status: "pass", detail: "",
  };
  const failures: string[] = [];
  const unknowns: string[] = [];
  const facts: string[] = [];
  if (actualWidth && actualHeight) facts.push(`服务器读取实际 ${actualWidth} × ${actualHeight} 像素。`);
  else unknowns.push("服务器无法核实成图像素，不能确认交付尺寸。");
  if (!targetSize) unknowns.push("本次未提供交付目标尺寸，不能确认达到所选目标。");
  else if (actualWidth && actualHeight) {
    const [width, height] = targetSize.split("x").map(Number);
    if (actualWidth !== width || actualHeight !== height) failures.push(`实际尺寸${actualWidth < width || actualHeight < height ? "未达到" : "不等于"}本次目标 ${width} × ${height}。`);
    else facts.push(`符合本次目标 ${width} × ${height}。`);
  }
  if (inspection.upscaled) failures.push("生成记录显示经过放大，不能作为同尺寸原生出图通过。");
  else if (!receipt || !receipt.originalWidth || !receipt.originalHeight) unknowns.push("缺少与当前文件匹配的完整生成记录，原始尺寸与放大历史未核实，不能认证原生出图。");
  else facts.push(`生成记录的上游返回像素为 ${receipt.originalWidth} × ${receipt.originalHeight}，站内未放大；这不证明上游自身未放大。`);
  const requestedQuality = receipt?.requestedQuality?.toLowerCase();
  const reportedQuality = receipt?.reportedQuality?.toLowerCase();
  const explicit = ["low", "medium", "high"];
  if (requestedQuality && reportedQuality && explicit.includes(requestedQuality) && explicit.includes(reportedQuality) && requestedQuality !== reportedQuality) failures.push(`已请求 ${requestedQuality}，上游报告 ${reportedQuality}；质量参数不一致，未验证交付。`);
  inspection.status = failures.length ? "fail" : unknowns.length ? "warn" : "pass";
  inspection.detail = [...facts, ...failures, ...unknowns].join(" ");
  return inspection;
}

export function applyImageDeliveryReview(review: ProductStoryReview, delivery: ImageDeliveryInspection): ProductStoryReview {
  const severity = { fail: 0, warn: 1, pass: 2 };
  // Reserve one slot without dropping a failure in favor of a pass. The model cannot replace this check.
  const checks = review.checks.map(check => check.category === imageDeliveryCheckCategory ? { ...check, category: "模型交付观察（非服务器核验）" } : check)
    .map((check, index) => ({ check, index }))
    .sort((a, b) => severity[a.check.status] - severity[b.check.status] || a.index - b.index)
    .slice(0, 9).sort((a, b) => a.index - b.index).map(item => item.check);
  checks.push({ category: imageDeliveryCheckCategory, status: delivery.status, detail: delivery.detail });
  return normalizeProductStoryReview({
    ...review, checks,
    summary: delivery.status === "pass" ? review.summary : `交付规格${delivery.status === "fail" ? "未通过" : "待核验"}：${delivery.detail}\n模型视觉审稿意见（不代表交付通过）：${review.summary}`.slice(0, 6000),
  });
}
