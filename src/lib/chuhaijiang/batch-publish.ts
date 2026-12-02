import { z } from "zod";

export const platformNames: Record<string, string> = {
  tiktok: "TikTok", "tiktok-shop-pc": "TikTok Shop", instagram: "Instagram",
  youtube: "YouTube", facebook: "Facebook", twitter: "X",
};
export const targetSchema = z.object({
  id: z.number().int().positive(), name: z.string().min(1), platform: z.enum(["tiktok","tiktok-shop-pc","instagram","youtube","facebook","twitter"]),
});
export type PublishTarget = z.infer<typeof targetSchema>;
export type DirectoryTarget = PublishTarget & { store?: string; group?: string; username?: string };
export type PublishDirectory = { targets: DirectoryTarget[]; stores: { store: string; total: number }[] };
export function shopProductId(input: string): string {
  const value = input.trim();
  if (/^\d+$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || !/(^|\.)(tiktok\.com|tiktokshop\.com)$/i.test(url.hostname)) return "";
    const fromPath = url.pathname.match(/\/(?:view\/product|product|pdp)\/(?:[^/]+\/)?(\d+)\/?$/i);
    if (fromPath) return fromPath[1];
    return [url.searchParams.get("product_id"), url.searchParams.get("productId")].find(id => id && /^\d+$/.test(id)) ?? "";
  } catch { return ""; }
}

export const itemSchema = z.object({
  id: z.string().uuid(), filename: z.string().min(1), size: z.number().int().positive(),
  mime: z.string().regex(/^video\/[a-zA-Z0-9.+-]+$/), title: z.string().trim().min(1, "请填写发布标题。"),
  description: z.string(), scheduled: z.number().int().positive().nullable(),
  targets: z.array(targetSchema).min(1, "请为每条视频选择发布账号。"), ai: z.boolean(), precheck:z.boolean().optional(),
  productId: z.string().trim(), productTitle: z.string().trim(),
}).superRefine((item, ctx) => {
  const issue = (field: keyof typeof item, message: string) => ctx.addIssue({ code: "custom", path:[field], message });
  if (new Set(item.targets.map(t => t.id)).size !== item.targets.length) issue("targets", "发布账号重复。");
  if (item.targets.some(t => t.platform === "tiktok-shop-pc")) {
    if (!item.productId) issue("productId", "请填写挂车商品链接或数字 ID。");
    if (!/^[\p{L}\p{N} ]{1,30}$/u.test(item.productTitle)) issue("productTitle", "请填写商品标题（1 至 30 字，仅限文字、数字和空格）。");
  }
  if (item.targets.some(t => t.platform === "facebook") && new TextEncoder().encode(item.title).length > 255) issue("title", "Facebook 视频标题超过 255 字节。");
});
export type PublishItem = z.infer<typeof itemSchema>;
export const planSchema = z.object({ id: z.string().uuid(), items: z.array(itemSchema).min(1, "请添加视频。") })
  .refine(plan => new Set(plan.items.map(item => item.id)).size === plan.items.length, "视频行重复。");

export function scheduleError(seconds: number | null, now = Date.now()) {
  if (seconds === null) return "";
  const delta = seconds - now / 1000;
  return Number.isFinite(delta) && delta > 300 && delta <= 90 * 86400 ? "" : "定时发布须在 5 分钟后、90 天内，请调整时间。";
}

export function videoPublishParams(item: PublishItem, bucket: string, key: string) {
  return {
    content_type: "video", video_title: item.title, bucket_name: bucket, bucket_key: key, file_size: item.size,
    publications: item.targets.map(t => ({
      platform_account_id: t.id, title: item.title, description: item.description,
      ...(item.scheduled !== null ? { scheduled_at: item.scheduled } : {}),
      ...(t.platform === "tiktok-shop-pc" ? { platform_config: { product_id: item.productId, product_title: item.productTitle, is_ai_generated: item.ai, ...(item.precheck===undefined ? {} : {enable_precheck:item.precheck}) } } :
        t.platform === "tiktok" ? { platform_config: { is_aigc: item.ai } } :
        t.platform === "instagram" ? { platform_config: { media_type: "REELS" } } : {}),
    })),
  };
}

export type PublishResult = {
  state: "ready" | "uploading" | "upload_failed" | "submitting" | "unknown" | "accepted" | "completed" | "failed";
  message: string; session?: string;
  details?: { label: string; status: string; url?: string }[];
};
export type PublishReceipt = { batch: string; item: PublishItem; result: PublishResult };
export const initialResult: PublishResult = { state: "ready", message: "等待上传" };

export function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
