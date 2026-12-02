import { z } from "zod";
import { buildProductImageSkillInstructions } from "../image/product-skills";
import { buildConversionArtDirection, conversionDesignSchema, summarizeVisualScores, validateConversionDesign, visualExecutionSchema, visualScoresSchema, visualWorldSchema } from "./conversion-design";
export { isConversionReady } from "./conversion-design";

const text = z.string().trim().min(1).max(6000);
const texts = z.array(text).max(32);
export const productImageSchema = z.string().max(12_000_000).refine(value =>
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\r\n]+$/.test(value) ||
  /^\/(workspace-assets|generated-images|images)\/[\w/.-]+\.(png|jpe?g|webp)$/i.test(value) && !value.includes(".."),
"请使用上传的 PNG、JPG、WEBP 产品图");
export const productStoryRequestSchema = z.object({
  productImages: z.array(productImageSchema).min(1).max(12),
  platform: text, language: text, aspect: z.enum(["1:1", "4:5", "3:4", "9:16", "16:9"]),
  count: z.number().int().min(1).max(10), requirement: z.string().max(8000),
  firstImageMode: z.enum(["design", "white-background"]),
});
export const productEvidenceSchema = z.object({
  product: z.object({ name: text, category: text, identity: text, sameProductAssessment: text, mustPreserve: texts }),
  imageEvidence: z.array(z.object({ imageIndex: z.number().int().min(1).max(12), role: text, observations: texts, visibleText: texts, facts: texts, uncertainties: texts })).min(1).max(12),
  visibleFacts: texts, uncertainties: texts, doNotClaim: texts,
});
export const productStorySlideSchema = z.object({
  order: z.number().int().min(1).max(10), title: text, buyerQuestion: text, benefit: text,
  evidenceImageIndexes: z.array(z.number().int().min(1).max(12)).min(1).max(12),
  evidence: text, rankReason: text, visualConcept: text, composition: text,
  productFraming: z.enum(["full", "detail", "in-use", "packaging"]),
  headline: z.string().max(240), subtitle: z.string().max(400), labels: z.array(z.string().max(180)).max(6),
  modelDirection: text, doNotClaim: texts, generationPrompt: text,
  conversionDesign: conversionDesignSchema.optional(),
});
export const productStoryPlanSchema = z.object({
  audience: z.array(z.object({ segment: text, painPoint: text, purchaseMotivation: text })).min(1).max(6),
  strategy: z.object({ positioning: text, funnel: text, sequenceRationale: text, detailImageCount: z.number().int().min(0).max(10) }),
  styleGuide: z.object({ direction: text, palette: z.array(z.object({ name: text, color: text, usage: text })).min(1).max(8), typography: text, lighting: text, skinTones: text, compositionRules: texts, consistencyRules: texts }),
  slides: z.array(productStorySlideSchema).min(1).max(10),
  visualWorld: visualWorldSchema.optional(),
});
export const productStoryConversionPlanSchema = productStoryPlanSchema.extend({
  visualWorld: visualWorldSchema,
  slides: z.array(productStorySlideSchema.extend({ conversionDesign: conversionDesignSchema.extend({ visualExecution: visualExecutionSchema }) })).min(1).max(10),
});
export const productStoryAnalysisSchema = productEvidenceSchema.extend(productStoryPlanSchema.shape);
export const productStoryReviewSchema = z.object({
  passed: z.boolean(), summary: text,
  checks: z.array(z.object({ category: text, status: z.enum(["pass", "warn", "fail"]), detail: text })).min(5).max(10),
  revisionPrompt: z.string().max(6000),
  visualScores: visualScoresSchema.optional(),
});
export type ProductStoryRequest = z.infer<typeof productStoryRequestSchema>;
export type ProductStoryAnalysis = z.infer<typeof productStoryAnalysisSchema>;
export type ProductStorySlide = z.infer<typeof productStorySlideSchema>;
export type ProductStoryReview = z.infer<typeof productStoryReviewSchema>;

export function normalizeProductStoryReview(review: ProductStoryReview): ProductStoryReview {
  const visual = summarizeVisualScores(review.visualScores);
  return { ...review, passed: review.checks.every(check => check.status === "pass") && visual.ready && visual.passed };
}

export function validateConversionReadiness(analysis: ProductStoryAnalysis, request: ProductStoryRequest) {
  validateStoryCoverage(analysis, request);
  validateConversionDesign(analysis, request.productImages.length, request.firstImageMode, request.language === "不添加文案");
}

export function validateProductEvidenceCoverage(evidence: z.infer<typeof productEvidenceSchema>, imageCount: number) {
  if (evidence.imageEvidence.length !== imageCount || new Set(evidence.imageEvidence.map(image => image.imageIndex)).size !== imageCount) throw new Error("模型未完整检查全部参考图，请重新分析。");
  if (evidence.imageEvidence.some(image => image.imageIndex > imageCount)) throw new Error("方案引用了不存在的产品图，请重新分析。");
}

export function validateStoryCoverage(analysis: ProductStoryAnalysis, request: ProductStoryRequest) {
  if (analysis.slides.length !== request.count || analysis.slides.some((s, i) => s.order !== i + 1)) throw new Error("逐图方案数量或顺序不完整，请重新分析。");
  validateProductEvidenceCoverage(analysis, request.productImages.length);
  if (analysis.slides.some(s => s.evidenceImageIndexes.some(i => i > request.productImages.length))) throw new Error("方案引用了不存在的产品图，请重新分析。");
  if (request.firstImageMode === "white-background" && (analysis.slides[0].headline || analysis.slides[0].subtitle || analysis.slides[0].labels.length)) throw new Error("纯白底首图不能含营销文案，请重新分析。");
  if (request.firstImageMode === "white-background" && analysis.slides[0].productFraming !== "full") throw new Error("纯白底首图必须完整展示产品，请重新分析。");
  if (request.language === "不添加文案" && analysis.slides.some(slide => slide.headline || slide.subtitle || slide.labels.length)) throw new Error("已选择不添加文案，但方案含额外文案，请重新分析。");
}

/** Generation and review must apply the same effective framing, even when an older composition conflicts. */
export function productStoryFramingContract(slide: ProductStorySlide, firstImageMode: ProductStoryRequest["firstImageMode"]) {
  if (slide.order === 1 && firstImageMode === "white-background") return "纯白底首图必须完整展示真实产品，不裁切、不加人物；此要求优先于旧版构图描述。";
  if (slide.productFraming === "detail") return "局部/配件/结构特写为主体，禁止出现完整产品的英雄式大特写，包括角落小图也不要补完整主产品。";
  if (slide.productFraming === "in-use") return "自然真实的使用情景或已确认的静物陈列，产品与环境有可信的尺度、支撑和接触阴影；静态场景不强制添加人物。方案明确要求人物或操作时，动作与产品有真实物理关系，不能变成悬浮产品大特写。";
  return slide.composition;
}

export function buildStorySequence(analysis: ProductStoryAnalysis) {
  return analysis.slides.map(page => ({
    page: page.order, task: page.title, framing: page.productFraming,
    family: page.conversionDesign?.layoutFamily,
    signature: page.conversionDesign?.compositionSignature,
    copyWeight: page.conversionDesign?.visualWeight.copy,
  }));
}

export function buildProductStoryPrompt(analysis: ProductStoryAnalysis, slide: ProductStorySlide, request: Omit<ProductStoryRequest, "productImages">, options: { hasStyleReference?: boolean; revision?: string } = {}) {
  const white = slide.order === 1 && request.firstImageMode === "white-background";
  const noCopy = request.language === "不添加文案";
  const facts = {
    name: analysis.product.name,
    identity: analysis.product.identity,
    preserve: analysis.product.mustPreserve,
    // Keep the actual product and unresolved facts, not the research commentary.
    sourceText: analysis.imageEvidence.filter(image => slide.evidenceImageIndexes.includes(image.imageIndex)).map(image => ({ image: image.imageIndex, text: image.visibleText })),
    unknown: analysis.uncertainties,
    forbiddenClaims: [...new Set([...analysis.doNotClaim, ...(slide.doNotClaim ?? [])])],
  };
  const currentPage = {
    concept: slide.visualConcept,
    composition: slide.composition,
    subject: slide.modelDirection,
    // Older imported plans can still render without a director contract.
    ...(slide.conversionDesign ? {} : { generationPrompt: slide.generationPrompt }),
  };
  return [
    buildProductImageSkillInstructions(white ? "art-direction" : "poster", ...(!white && (request.count > 1 || options.hasStyleReference) ? ["series" as const] : [])),
    `制作第 ${slide.order}/${request.count} 张完整商品视觉，只生成这一张。`,
    `平台：${request.platform}；文案语言与销售地区：${request.language}；画幅：${request.aspect}。用户要求：${request.requirement || "由产品特点决定合适的视觉风格"}`,
    buildConversionArtDirection(analysis.visualWorld, slide.conversionDesign, white, noCopy),
    `当前页已确认构图：${JSON.stringify(currentPage)}`,
    analysis.slides.length > 1 ? `整套分工（只用于保持连续性和避免重复，不在图中渲染）：${JSON.stringify(buildStorySequence(analysis))}` : "",
    !white && analysis.styleGuide ? `视觉方向：${JSON.stringify(analysis.visualWorld ? { lighting: analysis.styleGuide.lighting, skinTones: analysis.styleGuide.skinTones } : analysis.styleGuide)}。本页visualExecution具体光线优先；系列统一不等于每页同色温、同背景或同窗影，不能让氛围光改变商品原色。` : "",
    `唯一产品事实来源：前面的原始产品参考图，图号按上传顺序。原图决定真实轮廓、比例、原色、标识、结构和包装面关系。以下只作锁定；无法读清的小字不补写：\n${JSON.stringify(facts)}`,
    "【原印刷保留】无法读清的小字不等于可删除或改画：保留原图可见的字形、行距、疏密和所在表面，不用白条、无语义行块、伪字、空线或空白替代。真实裁切或合理景深可以让文字不可读，但不能抹掉仍在画内的印刷。即使旧方案或导演字段要求行块、去字或简化，也以原印刷保留为准；不猜补缺失字符。",
    white ? "纯白底首图：纯白背景，只展示真实售卖产品；不要额外文字、标签、边框、人物、场景道具。完整不裁切。不得沿用风格图的广告文字。" : `本页目标：${slide.benefit || slide.title}。完整执行已批准的主副标题、labels短文、图形、标注线、信息组与证据模块，按composition和textHierarchy建立层级，不能以极简为由删除副标题或辅助设计；未批准的模块和事实不能临时添加。`,
    `镜头硬约束：${productStoryFramingContract(slide, request.firstImageMode)}`,
    !white && !noCopy ? `仅允许这些广告文案，空字段不补字：${JSON.stringify({ headline: slide.headline, subtitle: slide.subtitle, labels: slide.labels })}。合理断行、拼写和重音准确，产品原标识不翻译；分析说明和事实边界不印上图。` : "",
    !white && !noCopy && (slide.subtitle || slide.labels.length) ? "【图文执行】本页不是单一标题配产品照：已批准的副标题与短说明必须实际排入画面，以清楚的字号差、行距、分组和对齐建立读序；图形和引导线依批准构图执行，不能遮挡原品牌、容量或关键结构。保持手机可读，不将说明缩为无法阅读的小字。" : "",
    "用户可编辑的headline、subtitle、composition为最终确认版本，优先于generationPrompt以及conversionDesign、visualWorld、styleGuide的派生安排（subjectAction、worldInteraction、compositionSignature、textHierarchy与viewingJourney，以及visualExecution）。以最新构图协调旧导演字段，仍遵守原始产品真实性、首图用途、无文案模式与productFraming。",
    noCopy ? "【不添加文案硬约束】本次不得添加任何广告文字、标题、副标题、标签、参数标注或文字水印。即使旧headline、subtitle、labels、导演合同、字体规则或最新修改提到文案，也以当前不添加文案模式为准；只保留真实产品和原包装上本来存在的标识文字，不删改这些事实。文字注意力权重为0，通过主体、空间、光影与视觉证据建立阅读层级，不因缺少广告字体而补字。" : "",
    options.hasStyleReference ? "标为风格参考的成图只延续核心色板、字体气质、摄影与精致度，不是产品事实证据；不复制其版式、文案或错误细节。当前页的光线、机位、主体尺度和背景优先于样张，不能因样张有暖光、窗影或大产品就覆盖本页。" : "",
    options.revision ? `最新确认的定向修改：${options.revision}。本次修改优先于上文旧版headline、subtitle、composition、generationPrompt，以及conversionDesign、visualWorld、styleGuide对应的派生安排；不能突破原始产品真实性、不编造性能规格、用户所选首图用途、不添加文案模式与本张productFraming镜头硬约束。保留正确内容，只修复指出的问题。` : "",
  ].filter(Boolean).join("\n\n");
}
