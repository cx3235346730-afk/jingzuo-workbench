import { z } from "zod";

const detail = z.string().trim().min(1).max(3000);
const points = z.array(detail).min(1).max(12);
const executionDetail = z.string().trim().min(1).max(600);
export const visualExecutionSchema = z.object({
  lighting: executionDetail,
  camera: executionDetail,
  subjectScale: executionDetail,
  background: executionDetail,
  styleReference: z.enum(["finish-only", "design-language"]),
});
export const layoutFamilySchema = z.enum(["hero", "lifestyle", "demonstration", "macro", "editorial-grid", "component", "diagram", "specification", "comparison", "kit", "closing"]);
export const visualWorldSchema = z.object({
  version: z.literal(1),
  emotionalGoal: detail,
  visualMotif: detail,
  artDirection: detail,
  typography: z.object({ personality: detail, headlineTreatment: detail, bodyTreatment: detail, avoid: points }),
  colorLogic: detail,
  spatialLogic: detail,
  energyControl: detail,
  consistencyRules: points,
  exclusions: points,
});
export const conversionDesignSchema = z.object({
  funnelStage: z.enum(["recognition", "core-value", "proof", "detail", "range", "component", "reassurance", "practical", "emotion", "decision"]),
  emotionalIntent: detail,
  layoutFamily: layoutFamilySchema,
  visualHook: detail,
  subjectAction: detail,
  worldInteraction: detail,
  evidenceModules: z.array(z.object({
    format: z.enum(["detail-crop", "interaction", "sequence", "comparison", "material", "annotation", "scale", "contents"]),
    visual: detail,
    sourceImageIndexes: z.array(z.number().int().min(1).max(12)).min(1).max(12),
    claimBoundary: detail,
  })).max(4),
  textHierarchy: detail,
  viewingJourney: detail,
  compositionSignature: detail,
  visualWeight: z.object({ attraction: z.number().int().min(0).max(100), evidence: z.number().int().min(0).max(100), copy: z.number().int().min(0).max(100) }),
  claimBoundary: detail,
  visualExecution: visualExecutionSchema.optional(),
});
export const visualScoreDimensions = ["emotion", "typography", "evidence", "integration", "hierarchy", "variety"] as const;
export const visualScoresSchema = z.array(z.object({ dimension: z.enum(visualScoreDimensions), score: z.number().int().min(0).max(5), reason: detail })).length(6);
export const visualScoreLabels: Record<typeof visualScoreDimensions[number], string> = { emotion: "品类情绪", typography: "字体性格", evidence: "卖点可视化", integration: "空间融合", hierarchy: "阅读层级", variety: "表达差异" };
export const layoutFamilyLabels: Record<z.infer<typeof layoutFamilySchema>, string> = { hero: "主视觉", lifestyle: "生活场景", demonstration: "使用演示", macro: "局部特写", "editorial-grid": "多模块编辑", component: "核心部件", diagram: "流程示意", specification: "理性规格", comparison: "有据对比", kit: "套装清单", closing: "成交收束" };

type ConversionSlide = { order: number; buyerQuestion: string; headline?: string; productFraming: string; evidenceImageIndexes: number[]; conversionDesign?: z.infer<typeof conversionDesignSchema> };
type ConversionPlan = { visualWorld?: z.infer<typeof visualWorldSchema>; slides: ConversionSlide[] };
export function selectStoryStyleReference(slide: { order?: number; conversionDesign?: { visualExecution?: Pick<z.infer<typeof visualExecutionSchema>, "styleReference"> } }, approvedUrl: string | undefined, firstImageMode: "design" | "white-background" = "design") {
  return slide.order === 1 && firstImageMode === "white-background" || slide.conversionDesign?.visualExecution?.styleReference === "finish-only" ? undefined : approvedUrl;
}
export function isConversionReady(plan: ConversionPlan | null | undefined) {
  return Boolean(plan?.visualWorld && plan.slides.length && plan.slides.every(slide => slide.conversionDesign));
}
export function validateConversionDesign(plan: ConversionPlan, imageCount: number, firstImageMode: string, noCopy = false) {
  if (!isConversionReady(plan)) throw new Error("方案缺少品类视觉母题或逐图转化设计，请重新分析升级。");
  const questions = new Set<string>();
  const headlines = new Set<string>();
  const signatures = new Set<string>();
  const families = new Set<string>();
  for (const slide of plan.slides) {
    const design = slide.conversionDesign!;
    const white = slide.order === 1 && firstImageMode === "white-background";
    const question = slide.buyerQuestion.replace(/[\s\p{P}]/gu, "").toLowerCase();
    const signature = design.compositionSignature.replace(/[\s\p{P}]/gu, "").toLowerCase();
    const headline = slide.headline?.replace(/[\s\p{P}]/gu, "").toLowerCase();
    if (questions.has(question) || signatures.has(signature)) throw new Error(`第${slide.order}张重复已有购买问题或版式，请重新设计而非换标题。`);
    if (headline && headlines.has(headline)) throw new Error(`第${slide.order}张重复已有主标题，请明确本张独立购买利益并重写文案。`);
    if (headline) headlines.add(headline);
    questions.add(question); signatures.add(signature); families.add(design.layoutFamily);
    if (Object.values(design.visualWeight).reduce((sum, value) => sum + value, 0) !== 100) throw new Error(`第${slide.order}张视觉注意力比例须合计100。`);
    if (design.visualWeight.copy > 25) throw new Error(`第${slide.order}张文字权重过高，请以画面和证据说明利益。`);
    if (noCopy && design.visualWeight.copy !== 0) throw new Error(`第${slide.order}张已选择不添加文案，文字注意力权重必须为0。`);
    // A carefully lit main photograph or real interaction can itself be the proof.
    // Additional crops are optional; forcing them makes every page an infographic.
    if (design.evidenceModules.some(module => module.sourceImageIndexes.some(index => index > imageCount))) throw new Error(`第${slide.order}张视觉模块引用不存在的原图。`);
    if (design.evidenceModules.some(module => module.sourceImageIndexes.some(index => !slide.evidenceImageIndexes.includes(index)))) throw new Error(`第${slide.order}张视觉模块的原图来源必须包含在本张卖点证据图号中。`);
    if (white && (design.evidenceModules.length || design.visualWeight.copy !== 0)) throw new Error("白底首图不能带额外证据模块或广告文字。");
  }
  // Distinct buying tasks need visual variety, but a ten-page set need not invent
  // six unrelated page types for a simple product with limited evidence.
  const minimumFamilies = plan.slides.length >= 8 ? 4 : plan.slides.length >= 4 ? 3 : 1;
  if (families.size < minimumFamilies) throw new Error(`套图至少需要${minimumFamilies}种实际不同的表达方式，不能重复同一模板。`);
}

export function buildConversionArtDirection(world: z.infer<typeof visualWorldSchema> | undefined, design: z.infer<typeof conversionDesignSchema> | undefined, white: boolean, noCopy = false) {
  if (white) return "白底主图例外：只保证完整SKU、真实光影与快速识别；不得为了情绪、70/20/10或统一套图而加场景、文字、装饰与证据小窗。";
  return [
    "【本页视觉导演合同】一个概念、一个视觉重心、一条阅读路径。主摄影、原始细节和使用关系可以承担视觉证据；完整执行已批准的信息模块、事实标注和局部关系。evidenceModules为空时不自行添加证据小窗，已批准的文字版面、色块和非事实图形仍按composition执行。",
    world ? `视觉语言：${JSON.stringify({ emotion: world.emotionalGoal, artDirection: world.artDirection, motif: world.visualMotif, color: world.colorLogic, space: world.spatialLogic, energyControl: world.energyControl, consistencyRules: world.consistencyRules, exclusions: world.exclusions, ...(noCopy ? {} : { typography: world.typography }) })}` : "从产品与用户要求选择适合的视觉语言，不预设奢华、运动或极简风。",
    design ? `本页执行：${JSON.stringify({ hook: design.visualHook, action: design.subjectAction, interaction: design.worldInteraction, evidenceModules: design.evidenceModules, ...(design.visualExecution ? { visualExecution: design.visualExecution } : {}), ...(noCopy ? {} : { type: design.textHierarchy }), claimBoundary: design.claimBoundary })}` : "由当前构图决定主体、空间与证据的关系。",
    "光色、负空间和尺度对比共同建立记忆点。写实物件共享合理的透视、共同地面或接触面、光源与阴影；图形化海报可以有明确设计的平面关系，不强制三层景深或固定数量道具。避免同形胶囊与装饰性证据窗稀释主视觉。",
    noCopy ? "不添加文案，以摄影、形态和留白建立视觉节奏。" : "让字体成为构图的一部分，按品类选择字形、尺度、字距和有意的断行；可极简、可大胆，重点是与主体的空间关系及可读性，不按固定标题位置或70/20/10面积排版。",
    "情绪创意不是性能证据。允许大胆的抽象图形、环境色光和形式表达，产品事实、结构与原色保持准确；不借未知功能、内部结构或虚构测试制造吸引力。",
  ].join("\n\n");
}

export function summarizeVisualScores(scores: z.infer<typeof visualScoresSchema> | undefined) {
  if (!scores || scores.length !== visualScoreDimensions.length || new Set(scores.map(item => item.dimension)).size !== visualScoreDimensions.length) return { ready: false, passed: false, average: 0 };
  const average = scores.reduce((sum, item) => sum + item.score, 0) / scores.length;
  return { ready: true, passed: average >= 4 && scores.every(item => item.score >= 3), average: Math.round(average * 10) / 10 };
}
