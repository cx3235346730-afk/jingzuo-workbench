import type { ImageResult } from "@/server/lib/image/generate";

export type RetouchStatus = "queued" | "processing" | "completed" | "failed";

export type RetouchItem = {
  id: string;
  dataUrl: string;
  mimeType: string;
  name: string;
  status: RetouchStatus;
  resultUrl?: string;
  model?: string;
  dimensions?: string;
  resolutionNotice?: string;
  availabilityWarning?: string;
  loadAttempt?: number;
  error?: string;
};

export function retouchBatchAction(items: RetouchItem[]): "read" | "regenerate" | "generate" {
  if (!items.length || items.some(item => item.status !== "completed")) return "generate";
  return items.some(item => item.resultUrl && item.availabilityWarning) ? "read" : "regenerate";
}

export function retouchResultMetadata(result: Pick<Partial<ImageResult>, "images" | "model">) {
  const image = result.images?.[0];
  const validSize = image && Number.isInteger(image.width) && image.width > 0 && Number.isInteger(image.height) && image.height > 0;
  const dimensions = validSize ? `${image.width}×${image.height}` : undefined;
  const requestedQuality = image?.diagnostics?.requestedQuality?.trim().toLowerCase();
  const reportedQuality = image?.diagnostics?.reportedQuality?.trim().toLowerCase();
  const explicitQualities = ["low", "medium", "high"];
  const qualityNotice = requestedQuality && reportedQuality && explicitQualities.includes(requestedQuality) && explicitQualities.includes(reportedQuality) && requestedQuality !== reportedQuality
    ? `已请求 ${requestedQuality}，上游报告 ${reportedQuality}；质量参数不一致，未验证交付。`
    : undefined;
  const sizeNotice = validSize
    ? image.width === 2048 && image.height === 2048 ? undefined : `请求 2048×2048，实际返回 ${dimensions}；下载保留原始成图尺寸。`
    : "图片服务未返回实际尺寸，请下载后核对。";
  return {
    model: result.model?.trim() || undefined,
    dimensions,
    resolutionNotice: [sizeNotice, qualityNotice].filter(Boolean).join(" ") || undefined,
  };
}

/** A failed redraw must keep the last successful image available for download. */
export function failRetouchItem(item: RetouchItem, message: string): RetouchItem {
  return { ...item, status: "failed", error: item.resultUrl ? `本次重做未完成，上一版成图已保留。${message}` : message };
}

/** Rechecking an asset is read-only and must never resubmit a generation job. */
export async function checkRetouchResultAvailability(url: string, fetcher: typeof fetch = fetch) {
  if (!url.startsWith("/generated-images/")) return undefined;
  try {
    const response = await fetcher(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (response.ok) return undefined;
  } catch { /* Preserve the paid generation result even if the read is interrupted. */ }
  return "图片已生成，但暂时读取失败。可重新读取图片，无需重新精修。";
}
