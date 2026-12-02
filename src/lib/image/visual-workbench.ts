import { buildProductImageSkillInstructions } from "./product-skills";

export const VISUAL_WORKBENCH_PROMPT_PROFILE = "visual-design-workbench" as const;

export type ImagePromptProfile = typeof VISUAL_WORKBENCH_PROMPT_PROFILE;

export type VisualWorkbenchAnalysis = {
  facts: string[];
  composition: string[];
  subject: string[];
  materials: string[];
  lighting: string[];
  colors: string[];
  visibleText: string[];
  brandElements: string[];
  mustPreserve: string[];
  uncertainties: string[];
};

type ReferenceDescriptor = {
  name?: string;
};

const GENERIC_IMAGE_ORCHESTRATION_INSTRUCTIONS = [
  "Act as an expert visual art director for a production image-generation workflow.",
  "Interpret the user's brief faithfully, preserve every explicit fact and constraint, and make professional choices for unspecified composition, lighting, materials, texture, and camera details.",
  "Respect each reference image's declared role. Original product or identity references are the source of truth for shape, structure, colors, logos, and invariant details unless explicitly changed; style references and previously generated images must never introduce new product facts or replace the original identity.",
  "Call the image_generation tool exactly once and return no prose.",
].join(" ");

const VISUAL_WORKBENCH_ORCHESTRATION_INSTRUCTIONS = [
  "Act as a senior visual art director, commercial photographer, brand designer, and meticulous image editor.",
  "Before calling the tool, inspect every reference image and internally separate visible facts, uncertain details, composition, subject identity, materials, lighting, color, text, and brand elements.",
  "Treat product identity, human identity, product structure, packaging, logos, and legible source text as invariants unless the user explicitly asks to change them.",
  "Use style, font, continuity, and product references only for their declared roles; never blend them into a new subject or copy a reference composition mechanically.",
  "Translate vague taste words into concrete composition, camera, lighting, material, color, typography, and finish decisions.",
  "Internally compare materially different visual directions, choose the strongest commercially usable direction, and reject generic templates, broken anatomy, false text, warped products, inconsistent light, and cheap effects.",
  "Call the image_generation tool exactly once and return no prose.",
].join(" ");

export const VISUAL_WORKBENCH_PRODUCT_ANALYSIS_INSTRUCTIONS = [
  "先逐张检查上传图片，只把明确可见内容作为产品事实；推断与未知必须单独标记。",
  "分层分析事实、构图、主体识别点、材质视觉表现、光线、色彩、可见文字、品牌元素、必须保留项与不确定性。",
  "不得猜测被遮挡结构、模糊文字、真实材质成分、人物身份、品牌、参数、功能、认证或额外配件。",
  "多张图片可能展示同一产品的不同角度；合并事实时检查冲突，不要把背景道具误判为产品配件。",
  "输出字段必须适合后续图片生成直接锁定产品身份与编辑边界。",
].join("\n");

export function buildVisualSellingPointAnalysisInstructions(hasMarketEvidence: boolean) {
  const evidenceRules = hasMarketEvidence
    ? [
        "市场数据可用：结合精准同类与大品类样本判断购买关注点，但不得把竞品规格移植到当前产品。",
        "mcpEvidence 必须说明市场证据属于精准同类还是大品类，并明确当前图片是否存在可见事实支持。",
      ]
    : [
        "市场数据服务暂不可用：立即降级为 visual-design-workbench Skill profile 的纯 AI 视觉分析，不得因此中止任务或要求用户稍后重试。",
        "只依据上传图片、用户明确要求、可见产品事实和不确定性推导 10 个可展示卖点；不得声称存在市场、竞品、评论、销量或关键词证据。",
        "每项 mcpEvidence 必须以“AI视觉依据（市场数据暂不可用）：”开头，说明对应的可见事实、消费者可理解的视觉价值和仍需确认的边界。",
      ];

  return [
    buildProductImageSkillInstructions("evidence", "selling-points"),
    "你是跨境电商产品卖点分析师与视觉事实审查员。只分析当前产品最值得展示的 10 个卖点并排序。",
    "不要输出设计方案，不要写具体场景、构图、颜色、光线、字体、广告标题、页面布局或生图提示词。",
    "每项只输出 order、title、mcpEvidence。title 是简体中文卖点标题，不是广告口号。",
    "严格区分产品事实、市场证据与 AI 建议；不得虚构规格、材质、功能、配件、认证、品牌、性能数字或绝对承诺。",
    ...evidenceRules,
    "第 1-3 位放最影响点击与购买决策的可见价值；第 4-7 位放功能、使用关系与疑虑回应；第 8-10 位放结构细节、包装、便携或信任补充。10 个卖点不得重复。",
    "只返回 JSON，不要 Markdown。sellingPoints 恰好 10 项，order 必须依次为 1 到 10。",
  ].join("\n");
}

export function buildAmazonSellingPointAnalysisInstructions() {
  return [
    buildProductImageSkillInstructions("evidence", "selling-points"),
    "你是亚马逊 listing 图片策略专家与产品卖点分析师。基于上传的产品图片与用户要求，分析当前产品最值得展示的 10 个卖点，并按亚马逊图片位的展示顺序排序。",
    "不要输出设计方案，不要写具体场景、构图、颜色、光线、字体、广告标题、页面布局或生图提示词。",
    "每项只输出 order、title、mcpEvidence。title 是简体中文卖点标题，不是广告口号。",
    "排序遵循亚马逊转化逻辑：第 1-3 位放最影响点击与购买决策的可见核心价值；第 4-7 位放功能、使用场景与疑虑回应；第 8-10 位放结构细节、尺寸、包装、便携或信任补充。10 个卖点不得重复。",
    "本流程不使用外部市场数据。只依据上传图片、用户明确要求和亚马逊通用展示逻辑推导，不得虚构销量、评论、竞品或关键词证据。",
    "每项 mcpEvidence 必须以“AI视觉与亚马逊展示依据：”开头，说明对应的可见产品事实、消费者决策价值与排序理由。",
    "不得虚构规格、材质、功能、配件、认证、品牌、性能数字或绝对承诺。",
    "只返回 JSON，不要 Markdown。sellingPoints 恰好 10 项，order 必须依次为 1 到 10。",
  ].join("\n");
}

function stringList(value: unknown, maximum = 24) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    .map((item) => item.trim())
    .slice(0, maximum);
}

export function normalizeVisualWorkbenchAnalysis(value: unknown): VisualWorkbenchAnalysis | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const normalized: VisualWorkbenchAnalysis = {
    facts: stringList(record.facts),
    composition: stringList(record.composition),
    subject: stringList(record.subject),
    materials: stringList(record.materials),
    lighting: stringList(record.lighting),
    colors: stringList(record.colors),
    visibleText: stringList(record.visibleText),
    brandElements: stringList(record.brandElements),
    mustPreserve: stringList(record.mustPreserve),
    uncertainties: stringList(record.uncertainties),
  };
  return Object.values(normalized).some((items) => items.length > 0) ? normalized : null;
}

export function formatVisualWorkbenchAnalysis(analysis: VisualWorkbenchAnalysis | null) {
  if (!analysis) return "";
  const sections: Array<[string, string[]]> = [
    ["明确事实", analysis.facts],
    ["构图与空间", analysis.composition],
    ["主体识别点", analysis.subject],
    ["材质表现", analysis.materials],
    ["光线", analysis.lighting],
    ["色彩", analysis.colors],
    ["可见文字", analysis.visibleText],
    ["品牌元素", analysis.brandElements],
    ["必须保留", analysis.mustPreserve],
    ["不确定信息", analysis.uncertainties],
  ];
  return sections
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => `${label}：${items.join("；")}`)
    .join("\n");
}

function referenceRole(reference: ReferenceDescriptor, index: number) {
  const name = reference.name?.trim() || `reference-${index + 1}.png`;
  const normalized = name.toLocaleLowerCase();

  if (/产品替换底图|product replacement base/.test(normalized)) {
    return `图${index + 1}（${name}）：产品替换底图。图中的旧产品是本次唯一授权删除和替换的对象；必须保留其余场景、人物、道具、构图、机位、透视、光线、色调、文字版式与视觉表达，只用产品事实图中的新产品替换旧产品并自然修复遮挡、接触阴影和反射。底图里可见的产品尺寸数值、单位、尺寸线、箭头、标注位置和排版允许原样保留，不得擅自换算或改写。`;
  }
  if (/当前待修改|待修改图|edit target|revision/.test(normalized)) {
    return `图${index + 1}（${name}）：当前编辑目标。先识别现有画面的优点与缺陷；保留未被修改要求点名的主体、身份和已正确品牌资产，只修改本轮明确要求。`;
  }
  if (/字体|font|typography/.test(normalized)) {
    return `图${index + 1}（${name}）：字体参考。只提取字形性格、字重、字距、层级与排版节奏，不复制图片中的产品、人物、背景或完整文案。`;
  }
  if (/首图风格|上一张|已确认套图|风格基准|continuity/.test(normalized)) {
    return `图${index + 1}（${name}）：系列连续性参考。延续品牌气质、色板、光线、字体与修图完成度，但不要照搬构图和元素位置。`;
  }
  if (/设计参考|风格参考|style|mood/.test(normalized)) {
    return `图${index + 1}（${name}）：视觉语言参考。只提取构图逻辑、色彩、材质、光线和情绪，不复制受保护内容，不用它替换真实产品主体。`;
  }
  if (/原始产品|产品图|商品图|product/.test(normalized)) {
    return `图${index + 1}（${name}）：产品事实图。它是产品外形、结构、颜色、包装、Logo、文字和配件的事实来源；不得变形、换款或添加不存在的细节。`;
  }
  return `图${index + 1}（${name}）：辅助参考。先根据用户任务判断它承担主体、场景、构图或风格中的哪一种角色；不得默认混合身份或替换核心主体。`;
}

export function buildVisualWorkbenchImagePrompt(prompt: string, references: ReferenceDescriptor[] = []) {
  const referenceInstructions = references.map(referenceRole).join("\n");
  return [
    "【视觉作图工作台 Skill】",
    references.length
      ? "执行顺序：先在内部逐张分析参考图，再建立创意方向，再生成或编辑，最后做视觉 QA；不要输出分析过程。"
      : "执行顺序：先把用户需求转成主体、环境、构图、镜头、光线、材质、色彩与安全区，再生成，最后做视觉 QA；不要输出分析过程。",
    "事实边界：明确区分可见事实、合理创意与未知信息。不得虚构产品功能、参数、认证、配件、品牌信息或无法确认的材质。",
    references.length
      ? `参考图分工：\n${referenceInstructions}`
      : "这是新生成任务，不存在需要复制的参考主体；以用户明确描述为唯一事实来源。",
    "编辑协议：产品/人物身份、产品结构、包装、Logo、准确文字和用户未授权修改的资产默认必须保留；只改变用户点名的内容。",
    "创意与审美：把“高级、好看、有质感”等词落实为具体构图、镜头、光线、材质、色彩、字体与细节密度。内部比较至少 2 种实质不同方向，选择最适合用途且商业可用的一种，拒绝廉价模板、默认卡片堆叠、无意义装饰和风格乱用。",
    "生成前自检：主体与比例正确；产品/人物身份未漂移；文字与 Logo 无乱码或变形；透视、手部、边缘、阴影、反射和材质合理；画面比例与文案安全区符合用途。发现问题时先修正再交付最终图片。",
    `【用户任务】\n${prompt.trim()}`,
  ].join("\n\n");
}

export function getImageOrchestrationInstructions(profile?: ImagePromptProfile) {
  return profile === VISUAL_WORKBENCH_PROMPT_PROFILE
    ? VISUAL_WORKBENCH_ORCHESTRATION_INSTRUCTIONS
    : GENERIC_IMAGE_ORCHESTRATION_INSTRUCTIONS;
}
