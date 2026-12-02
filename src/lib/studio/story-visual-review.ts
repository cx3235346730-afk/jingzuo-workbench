import { buildStorySequence, productStoryFramingContract } from "./product-story";
import type { ProductStoryAnalysis, ProductStoryRequest, ProductStorySlide } from "./product-story";

type ReviewSettings = Pick<ProductStoryRequest, "firstImageMode">;

/** Keep source observations separate from the page's creative instructions. */
export function buildStoryVisualReviewContext(analysis: ProductStoryAnalysis, slide: ProductStorySlide, settings: ReviewSettings) {
  const white = slide.order === 1 && settings.firstImageMode === "white-background";
  return {
    product: analysis.product,
    sourceEvidence: analysis.imageEvidence.map(image => ({
      imageIndex: image.imageIndex,
      role: image.role,
      selectedForPage: slide.evidenceImageIndexes.includes(image.imageIndex),
      observations: image.observations,
      visibleText: image.visibleText,
      uncertainties: image.uncertainties,
    })),
    uncertainties: analysis.uncertainties,
    doNotClaim: [...new Set([...analysis.doNotClaim, ...slide.doNotClaim])],
    page: {
      title: slide.title, benefit: slide.benefit, evidence: slide.evidence,
      concept: slide.visualConcept, composition: slide.composition, modelDirection: slide.modelDirection,
      headline: slide.headline, subtitle: slide.subtitle, labels: slide.labels,
      framing: slide.productFraming, director: slide.conversionDesign,
    },
    visualWorld: white ? undefined : analysis.visualWorld,
    sequence: buildStorySequence(analysis),
  };
}

/** Instructions for visual inspection, not a text-based detector of image defects. */
export function buildStoryVisualFidelityRules() {
  return [
    "【商品保真审稿】原始产品图是事实依据；sourceEvidence中的图号、可见文字和观察只帮助定位，识别记录可能误读，仍须回看对应原图。策划、最新修改和风格参考都不能授权删除真实印刷或创造新工艺。",
    "checks分别写清裁切边界、原印刷与标识、表面材质三个核对结果：指出原图位置、成图可见区域和实际差异；不适用的项目说明原因，不制造缺陷。不能只复述方案说已按要求裁切或保留。",
    "裁切与删除必须区分：原印刷区域确实处于画框外或被真实物体遮挡，且符合本页任务，才可认定为合理未展示；同一表面区域仍在画面内而印刷消失、被抹成空白是删改，必须fail。例如原图容量位于瓶底上方，成图同一正面容量区域与瓶底仍可见但容量不见，不能以微距裁切或留白设计判pass。仅看见瓶底轮廓不能推定正面容量区域也可见，须核对朝向与真实遮挡。看不清边界或文字时标warn，不编造缺失证据。",
    "包装小字不是装饰纹理：原图可见印刷被白条、无语义行块、空线或伪字替代属于印刷改写，明确可见时必须fail，不能因没有新增功效宣称就通过。原图本身读不清的字不得补写；若只能确认排版而无法确认字符，说明核验边界并标warn，不声称已保真，也不要求猜字。真实景深或遮挡造成不可读要与人工替换区分，不把所有模糊都判为白条。",
    "微距会放大不确定性：金色高光不证明厚浮雕，反射或噪点不证明粗颗粒工艺。原图不能确认的新增厚度、立体倒角、颗粒或压纹必须说明未核验并标warn；若与原图可辨结构明确冲突则fail。正常光向、反射和尺度变化本身不是产品形变，不得为追求高级感在revisionPrompt中要求新增未经证实的材质。",
    "场景按当前页面任务审查：自然静物陈列、真实握持、实际操作都可以成立；无人物陈列本身不是缺陷，不能仅因in-use枚举就强制加人或扣分。有明确人物或操作要求时才检查是否执行；出现手部、人物或接触时检查比例、动作和受力关系。最新确认构图与修改仍优先于旧导演字段，白底首图仍不加人物。",
    "修订只针对实际观察：合理裁切不要求补回完整商品；删掉的原印刷应保留或恢复，不能继续删除来满足简洁；不确定字符和工艺应回到原图或建议人工核对，不让模型猜造。设计分数不能抵消保真warn/fail。以上是审稿要求，不代表工具已经自动识别或核实图片。",
  ].join("\n");
}

export function buildStoryVisualReviewFraming(slide: ProductStorySlide, settings: ReviewSettings) {
  return `本次最终有效的镜头硬约束（与实际生成使用同一判定）：${productStoryFramingContract(slide, settings.firstImageMode)} 当前productFraming=${slide.productFraming}；若为detail，合理裁切和局部展示不是缺少完整产品的错误，不得要求补回整瓶或完整英雄产品，也不得在revisionPrompt中反向建议。合理裁切必须依据成图中的实际边界，不能把仍可见表面上消失的印刷说成裁掉。该硬约束优先于composition、generationPrompt、visualWorld和conversionDesign里的冲突描述。除非用户明确要求单行，标题允许为准确文案合理断行；派生导演字段写“一行”不等同于用户明确禁止断行，可以评价阅读层级但不能据此自动判硬失败。仍须检查实际产品、包装印刷面、标识文字与细节模块的真实性，不能因修正镜头误判而放宽其他质量标准。`;
}
