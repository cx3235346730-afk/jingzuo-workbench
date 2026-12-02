import { z } from "zod";
import { normalizeProductStoryReview, productImageSchema, productStoryAnalysisSchema, productStoryRequestSchema, productStoryReviewSchema, validateStoryCoverage, type ProductStoryAnalysis } from "./product-story";
import { selectStoryStyleReference, summarizeVisualScores } from "./conversion-design";
import type { ImageDeliveryReview } from "./image-review";
import { storyImageSizes } from "./story-image-size";
import { productImageSkills } from "../image/product-skills";

const boundedText = z.string().max(6000);
const settingsSchema = productStoryRequestSchema.omit({ productImages: true });
const qualitySchema = z.enum(["1k", "2k", "4k"]);
const revisionsSchema = z.record(z.string().regex(/^(?:[1-9]|10)$/), z.string().max(4000));
export const storyProductImageSchema = z.object({
  id: z.string().min(1).max(128),
  dataUrl: productImageSchema,
  name: z.string().min(1).max(1024),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
}).strict();
export const storyJobSchema = z.object({
  id: z.string().min(1).max(128),
  order: z.number().int().min(1).max(10),
  title: z.string().min(1).max(6100),
  prompt: z.string().min(1).max(1_000_000),
  status: z.enum(["running", "reviewing", "completed", "failed"]),
  url: productImageSchema.optional(),
  previousUrls: z.array(productImageSchema).max(100).optional(),
  revision: z.string().max(12000).optional(),
  planEdited: z.boolean().optional(),
  error: boundedText.optional(),
  saved: z.boolean().optional(),
  review: productStoryReviewSchema.transform(normalizeProductStoryReview).optional(),
  historicalReview: productStoryReviewSchema.transform(normalizeProductStoryReview).optional(),
  reviewContext: z.string().max(128).optional(),
  reviewStyleReference: productImageSchema.optional(),
  reviewError: boundedText.optional(),
  model: z.string().max(256).optional(),
  dimensions: z.string().max(100).optional(),
  resolutionNotice: boundedText.optional(),
  approvedStyleUrl: productImageSchema.optional(),
}).strict().superRefine((job, context) => {
  if ((job.status === "completed" || job.status === "reviewing") && !job.url) context.addIssue({ code: "custom", message: "已完成的图片记录缺少成图地址", path: ["url"] });
});
const jobsSchema = z.array(storyJobSchema).max(10).superRefine((jobs, context) => {
  if (new Set(jobs.map(job => job.id)).size !== jobs.length || new Set(jobs.map(job => job.order)).size !== jobs.length) context.addIssue({ code: "custom", message: "图片记录的编号或标识重复" });
});
const draftSchema = z.object({
  images: z.array(storyProductImageSchema).max(12),
  settings: settingsSchema,
  analysis: productStoryAnalysisSchema.nullish(),
  analysisKey: z.string().max(16000).default(""),
  model: z.string().max(256).default(""),
  jobs: jobsSchema.default([]),
  quality: qualitySchema.default("2k"),
  revisions: revisionsSchema.default({}),
}).strict();
const importSchema = z.object({
  settings: settingsSchema,
  productImages: productStoryRequestSchema.shape.productImages,
  analysis: productStoryAnalysisSchema,
  model: z.string().max(256).optional(),
  jobs: jobsSchema.default([]),
  quality: qualitySchema.default("2k"),
  revisions: revisionsSchema.default({}),
}).strict();

export type StoryJob = z.infer<typeof storyJobSchema>;

export function changeStoryDeliveryTarget(jobs: StoryJob[], previousTarget: string, target: string): StoryJob[] {
  if (previousTarget === target) return jobs;
  return jobs.map(job => !job.url ? job : {
    ...job, saved: false, historicalReview: job.review || job.historicalReview,
    review: undefined, reviewContext: undefined, reviewStyleReference: undefined,
    reviewError: `交付目标已改为 ${target.replace("x", " × ")}，旧审稿已转为历史记录；请按新目标重新验收。`,
    resolutionNotice: `当前目标 ${target.replace("x", " × ")} 尚未核验；成图及实际尺寸记录已保留。`,
  });
}

export function getApprovedStoryStyle(jobs: StoryJob[], firstImageMode: "design" | "white-background", excludedOrder?: number) {
  return jobs.find(job => job.url && job.approvedStyleUrl === job.url && job.order !== excludedOrder && !(job.order === 1 && firstImageMode === "white-background"));
}

export function getStoryDeliveryReview(job: StoryJob): ImageDeliveryReview {
  const notice = job.resolutionNotice ? { resolutionNotice: job.resolutionNotice } : {};
  if (job.review) {
    const passed = job.review.passed && summarizeVisualScores(job.review.visualScores).passed && !job.resolutionNotice;
    return { status: passed ? "passed" : "needs-revision", summary: job.review.summary, ...notice };
  }
  return { status: job.reviewError ? "unavailable" : "pending", summary: job.reviewError || "图片已生成，尚未完成视觉验收。", ...notice };
}
export type StoryProductImage = z.infer<typeof storyProductImageSchema>;
type ReviewBase = { analysis: ProductStoryAnalysis; settings: z.infer<typeof settingsSchema>; productImages: string[]; targetSize?: string };
// Bump when effective review rules change; both hash stages share this policy.
const reviewContextPolicy = "story-review-v3";

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).filter(key => object[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(",")}}`;
}

async function digest(value: string) {
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function reviewBaseDigest(input: ReviewBase) {
  // Hash large reference strings once per restoration, not once per image job.
  // Only a small digest is persisted; no duplicate base64 snapshots enter each job.
  const products = await Promise.all(input.productImages.map(digest));
  return digest(stableJson({ policy: reviewContextPolicy, skill: productImageSkills.sourceSha256, analysis: input.analysis, settings: input.settings, products, targetSize: input.targetSize || storyImageSizes["2k"][input.settings.aspect] }));
}

async function reviewJobDigest(base: string, input: ReviewBase, job: StoryJob, styleReference?: string) {
  const slide = input.analysis.slides.find(slide => slide.order === job.order);
  const effectiveStyle = slide ? selectStoryStyleReference(slide, styleReference, input.settings.firstImageMode) : undefined;
  return `${reviewContextPolicy}:${await digest(stableJson({ base, slide, revision: job.planEdited ? "" : job.revision || "", generatedImage: job.url, styleReference: effectiveStyle || "" }))}`;
}

export async function createStoryReviewContext(input: ReviewBase & { job: StoryJob; styleReference?: string }) {
  return reviewJobDigest(await reviewBaseDigest(input), input, input.job, input.styleReference);
}

async function restoreReviewContexts(jobs: StoryJob[], input: ReviewBase) {
  const base = jobs.some(job => job.review && job.reviewContext) ? await reviewBaseDigest(input) : "";
  return Promise.all(jobs.map(async original => {
    const job = restoreStoryJob(original);
    if (!job.review) return job;
    const expected = job.reviewContext ? await reviewJobDigest(base, input, job, job.reviewStyleReference) : undefined;
    if (expected && expected === job.reviewContext) return job;
    const reviewError = !job.reviewContext
      ? "历史审稿未绑定当前方案，不能作为当前验收结论；图片已保留，请重新验收。"
      : !job.reviewContext.startsWith(`${reviewContextPolicy}:`)
        ? "审稿规则已更新，旧审稿已过期；图片已保留，请按新规则重新验收。"
        : "产品素材、方案、修改要求或成图已改变，旧审稿已过期；图片已保留，请重新验收。";
    return { ...job, approvedStyleUrl: undefined, historicalReview: job.review, review: undefined, reviewContext: undefined, reviewStyleReference: undefined, reviewError };
  }));
}

export function storyAnalysisKey(settings: z.infer<typeof settingsSchema>, images: Pick<StoryProductImage, "id">[]) {
  return JSON.stringify({ settings, imageIds: images.map(image => image.id) });
}

function validateImageBudget(images: string[]) {
  if (images.reduce((total, image) => total + image.length, 0) > 48 * 1024 * 1024) throw new Error("参考图总量超过48MB，请减少图片后重试。");
}

export function restoreStoryJob(job: StoryJob): StoryJob {
  return job.status === "running" || job.status === "reviewing" ? { ...job, status: job.url ? "completed" : "failed", error: job.url ? "上次流程被中断，已保留上次成图，可继续创作或重新验收。" : "上次流程被中断，可继续或重试。" } : job;
}

export async function parseStoryDraft(value: unknown) {
  const draft = draftSchema.parse(value);
  validateImageBudget(draft.images.map(image => image.dataUrl));
  if (new Set(draft.images.map(image => image.id)).size !== draft.images.length) throw new Error("草稿参考图标识重复。");
  if (draft.analysis && draft.analysisKey === storyAnalysisKey(draft.settings, draft.images)) validateStoryCoverage(draft.analysis, { ...draft.settings, productImages: draft.images.map(image => image.dataUrl) });
  if (draft.jobs.some(job => !draft.analysis?.slides.some(slide => slide.order === job.order))) throw new Error("草稿图片记录没有对应的逐图方案。");
  return { ...draft, jobs: draft.analysis ? await restoreReviewContexts(draft.jobs, { analysis: draft.analysis, settings: draft.settings, productImages: draft.images.map(image => image.dataUrl), targetSize: storyImageSizes[draft.quality][draft.settings.aspect] }) : draft.jobs.map(restoreStoryJob) };
}

export async function parseStoryImport(value: unknown) {
  const plan = importSchema.parse(value);
  validateImageBudget(plan.productImages);
  validateStoryCoverage(plan.analysis, { ...plan.settings, productImages: plan.productImages });
  if (plan.jobs.some(job => job.order > plan.settings.count)) throw new Error("图片记录超出方案数量。");
  return { ...plan, jobs: await restoreReviewContexts(plan.jobs, { analysis: plan.analysis, settings: plan.settings, productImages: plan.productImages, targetSize: storyImageSizes[plan.quality][plan.settings.aspect] }) };
}

export function preserveFailedStoryJob(attempt: StoryJob, previous: StoryJob | undefined, error: string): StoryJob {
  return previous?.url && !attempt.url
    ? { ...previous, status: "completed", error: `本次重绘未完成，已保留上一张成图与验收结果。${error}` }
    : { ...attempt, status: "failed", error };
}

export function storyResolution(target: string, actual?: { width: number; height: number; upscaled: boolean; diagnostics?: { requestedQuality?: string; reportedQuality?: string } }) {
  const requestedQuality = actual?.diagnostics?.requestedQuality?.trim().toLowerCase();
  const reportedQuality = actual?.diagnostics?.reportedQuality?.trim().toLowerCase();
  const explicitQualities = ["low", "medium", "high"];
  const qualityNotice = requestedQuality && reportedQuality && explicitQualities.includes(requestedQuality) && explicitQualities.includes(reportedQuality) && requestedQuality !== reportedQuality
    ? `已请求 ${requestedQuality}，上游报告 ${reportedQuality}；质量参数不一致，未验证交付。`
    : undefined;
  const validSize = actual && Number.isSafeInteger(actual.width) && Number.isSafeInteger(actual.height) && actual.width > 0 && actual.height > 0;
  const dimensions = validSize ? `${actual.width} × ${actual.height}` : "实际尺寸未核实";
  const [width, height] = target.split("x").map(Number);
  let sizeNotice: string | undefined;
  if (!validSize) sizeNotice = `网关未返回可验证的实际尺寸，不能确认达到所选目标 ${target.replace("x", " × ")}。`;
  else if (actual.upscaled) sizeNotice = `网关返回 ${dimensions}，此结果经过放大，不能视为同尺寸原生出图。`;
  else if (actual.width !== width || actual.height !== height) sizeNotice = `网关返回实际 ${dimensions}，${actual.width < width || actual.height < height ? "未达到" : "不等于"}所选目标 ${width} × ${height}；未进行插值放大。`;
  return { dimensions, resolutionNotice: [sizeNotice, qualityNotice].filter(Boolean).join(" ") || undefined };
}
