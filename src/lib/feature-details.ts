export type FeatureDetail = {
  id: string;
  name: string;
  english: string;
  title: [string, string];
  description: string;
  image: string;
  video?: string;
  tags: string[];
  statement: string;
  body: string;
  capabilities: { title: string; text: string }[];
  steps: { title: string; text: string }[];
  examples: { image: string; title: string; category: string }[];
  questions: { title: string; text: string }[];
};

const asset = (file: string) => `/qingyehui/${file}`;
export const featureDetails: FeatureDetail[] = [
  {
    id: "image", name: "商品视觉", english: "PRODUCT IMAGERY",
    title: ["从产品素材，", "到完整创意内容。"],
    description: "商品视频、AI 作图与成套详情页，从图片出发，让产品的故事拥有更多表达。通过真实案例，探索从灵感到画面的完整过程。",
    image: asset("thirdpage-demo-video-icon-1-1-3500884a.jpg"),
    tags: ["产品视频", "AI 视觉", "成套详情"],
    statement: "一张参考图，\n不止一种表达。",
    body: "将真实产品放进合适的光线、材质与使用情境。美妆、数码、家居等不同品类，从各自的产品证据出发规划画面：一眼能看懂的主图、解释细节的卖点配图，以及让人产生共鸣的生活场景。",
    capabilities: [
      { title: "先看懂产品", text: "识别参考图中的结构、材质与可读文字，整理确定的事实和需要补充的信息。" },
      { title: "再设计购买理由", text: "围绕目标人群和重点卖点，规划主图、细节图与场景图的表达顺序。" },
      { title: "让每张图各司其职", text: "结合目标平台、语言和画幅生成方案；确认后逐张创作，并检查产品细节。" },
    ],
    steps: [{ title: "上传产品图", text: "添加清晰的白底图、实拍图或细节图，提供尽可能完整的产品证据。" }, { title: "确认视觉方案", text: "选择平台与语言，补充卖点和风格，检查每一张图的策划内容。" }, { title: "创作与验收", text: "按方案生成画面，检查文字、结构与材质，再下载用于商品展示。" }],
    examples: [{ image: asset("thirdpage-demo-video-icon-1-2-8c1c94dd.jpg"), title: "从真实空间出发", category: "REFERENCE / 家居场景" }, { image: asset("thirdpage-demo-video-icon-1-1-3500884a.jpg"), title: "让场景成为想象", category: "EXPLORATION / 创意表达" }],
    questions: [{ title: "需要准备什么素材？", text: "建议提供正面、侧面和细节实拍。包装文字、规格和材质信息越清晰，方案越有依据。" }, { title: "生成结果可以直接上架吗？", text: "请先检查产品结构、标签文字、功能描述及平台要求。AI 画面是创作结果，不替代对商品真实性的审核。" }],
  },
  {
    id: "video", name: "动态影像", english: "CREATIVE MOTION",
    title: ["静态产品，", "动态叙事。"],
    description: "上传产品图片，规划展示、种草或品牌广告的镜头表达。从画面、节奏到运镜，让一个想法拥有自己的下一幕。",
    image: "/videos/cinematic/hero-video-3-720p.mp4", video: "/videos/cinematic/hero-video-3-720p.mp4",
    tags: ["产品展示", "创意短片", "视频复刻"],
    statement: "从一张图，\n到一段故事。",
    body: "产品图片是起点，展示、介绍与广告是不同的表达方向。用多角度镜头呈现设计，用生活场景讲清用途，或用氛围短片建立品牌印象。在创作前先确定产品、镜头与使用场景，让影像的每一秒都有方向。",
    capabilities: [{ title: "产品是叙事中心", text: "把参考图片与创作描述结合起来，明确外形、材质和需要展示的重点。" }, { title: "为想法安排镜头", text: "描述动作、场景、节奏和运镜，探索产品展示、生活方式或品牌氛围短片。" }, { title: "参考节奏，再创作", text: "在视频复刻工具中分析参考内容，结合自己的素材重新组织表达。" }],
    steps: [{ title: "准备参考素材", text: "选择产品图片；如需复刻，准备拥有使用权限的参考视频。" }, { title: "描述镜头方向", text: "写清楚产品动作、场景、画幅和镜头语言，选择可用的生成配置。" }, { title: "预览与下载", text: "提交后查看生成状态，预览成片并检查产品一致性，再下载使用。" }],
    examples: [{ image: asset("homepage-demo-video-icon-2-5f4b08cd.png"), title: "气息的形状", category: "BRAND FILM / 品牌氛围" }, { image: asset("homepage-demo-video-icon-3-e3760fb8.png"), title: "细节，自有力量", category: "PRODUCT FILM / 产品展示" }],
    questions: [{ title: "适合制作哪些内容？", text: "产品多角度展示、使用情境、创意广告和生活方式短片。最终效果与参考素材、提示词及所选模型有关。" }, { title: "多久能够生成？", text: "耗时由模型、视频长度和服务状态决定，工具会展示实际任务状态，不承诺固定出片时间。" }],
  },
  {
    id: "retouch", name: "产品精修", english: "DETAILS MATTER",
    title: ["把杂乱留在原图，", "把质感留给产品。"],
    description: "让白底、光影与材质回到恰当的位置。用更干净的画面呈现真实产品，为后续主图、套图和短片准备素材。",
    image: "/images/ai-workbench-hero-studio.webp",
    tags: ["白底精修", "材质与光影", "批量处理"],
    statement: "好视觉，\n从好素材开始。",
    body: "聚焦白底产品精修：清理背景、整理光影、优化产品观感。让轮廓更加清楚，让材质更有层次，让标签与细节成为画面的重点。先把基础素材打磨好，再进入更自由的场景创作。",
    capabilities: [{ title: "干净的白底", text: "减少背景对产品的干扰，突出轮廓，让后续排版和合成更容易。" }, { title: "克制的光影", text: "在保留原有产品结构的前提下，优化材质与光影表现。" }, { title: "清晰的任务状态", text: "多张素材统一管理，查看每张图的处理进度，预览与下载已完成结果。" }],
    steps: [{ title: "上传实拍素材", text: "选取清晰、无遮挡的产品图。低分辨率或模糊图片会影响精修效果。" }, { title: "启动白底精修", text: "确认素材列表后处理，查看每张图片的进度；失败任务可以重试。" }, { title: "检查细节并下载", text: "放大核对边缘、标签和结构，保存合格素材用于后续创作。" }],
    examples: [{ image: "/images/ai-workbench-hero-studio.webp", title: "光影里的产品秩序", category: "VISUAL DIRECTION / 材质参考" }, { image: asset("thirdpage-demo-video-icon-1-2-8c1c94dd.jpg"), title: "干净画面的力量", category: "VISUAL DIRECTION / 场景参考" }],
    questions: [{ title: "这里包含换装或换脸吗？", text: "此页面介绍的是当前网站已有的白底产品精修，不将参考网站的换装、换脸等功能当作本站能力。" }, { title: "精修会修改产品吗？", text: "目标是保留产品形态并优化素材。生成结果仍需逐张检查，尤其是包装文字、接口和细小结构。" }],
  },
  {
    id: "workflow", name: "成套详情页", english: "ONE COHERENT STORY",
    title: ["不止一张好图，", "而是一整套表达。"],
    description: "从一张或多张产品图出发，将产品卖点、视觉方向与详情配图连接起来。让每一张画面都有目的，让整套内容说同一种语言。",
    image: "/images/ai-workbench-hero-studio.webp",
    tags: ["卖点分析", "成套配图", "电商详情页"],
    statement: "把零散素材，\n组织成完整逻辑。",
    body: "从产品白底图到完整的电商详情内容，将复杂工作拆成清楚的步骤：先分析产品，再规划信息层级，最后创作配套画面。用一致的配色、材质与版式连接不同卖点，适合上新、品牌视觉整理与详情内容更新。",
    capabilities: [{ title: "围绕产品证据", text: "上传图片或使用工具支持的商品链接，整理真实卖点与关键细节。" }, { title: "先规划，再出图", text: "为主图和补充图确定信息、文案、构图与视觉重点，避免重复表达。" }, { title: "统一整套方向", text: "用同一套风格与产品事实串联各张画面，保留方案以便继续迭代。" }],
    steps: [{ title: "汇集产品信息", text: "准备白底图、细节图与商品资料，选择清晰且可核实的素材。" }, { title: "规划详情逻辑", text: "确认卖点与设计方案，按品牌、目标人群和平台要求调整表达。" }, { title: "制作配套内容", text: "依照方案创作主图和补充图，检查整套一致性后保存与使用。" }],
    examples: [{ image: asset("dashboard-case-4.webp"), title: "从质感到购买理由", category: "BEAUTY / 护肤详情参考" }, { image: asset("dashboard-case-5.webp"), title: "让信息沿着画面展开", category: "LIFESTYLE / 家居详情参考" }, { image: asset("dashboard-case-9.webp"), title: "把细节讲清楚", category: "TECHNOLOGY / 数码详情参考" }],
    questions: [{ title: "输入一张图片就够了吗？", text: "可以从一张图开始。若需要完整详情内容，建议补充多角度照片、尺寸与功能信息，避免将推测写成产品事实。" }, { title: "输出是可发布的网页吗？", text: "当前工具提供设计方案与配套图片，不自动发布商品详情 HTML，也不直接修改店铺。需要在对应平台整理与发布。" }],
  },
  {
    id: "canvas", name: "自由画布", english: "SPACE FOR IDEAS",
    title: ["让想法相遇，", "让创意自然生长。"],
    description: "在同一个空间里整理参考、连接素材与创作节点。从零散灵感到清晰方向，不必把思路挤进一条线。",
    image: asset("thirdpage-demo-video-icon-1-1-3500884a.jpg"), tags: ["素材整理", "无限画布", "节点创作"],
    statement: "创意需要的，\n是空间。",
    body: "把参考图片、创作节点与不同探索方向放在一起，用可视化方式组织项目。素材、过程和结果不再散落各处：从整张画布看方向，从单个节点看细节，让每一次探索都有迹可循。",
    capabilities: [{ title: "让素材有位置", text: "围绕项目整理图片、参考和不同方向，保留思路之间的关系。" }, { title: "用节点表达过程", text: "将输入、创作和结果组织成可读的节点结构，理解每一步的来处。" }, { title: "保存，继续探索", text: "从项目库打开已有画布，继续推敲方向，让探索保持连续。" }],
    steps: [{ title: "打开画布项目", text: "新建创作空间，或在项目库中选择已有项目继续编辑。" }, { title: "整理与连接", text: "加入素材与创作节点，按自己的工作习惯组织布局与关系。" }, { title: "继续迭代", text: "保存项目，回到想法发生的位置，继续探索新的视觉方向。" }],
    examples: [{ image: asset("thirdpage-demo-video-icon-1-1-3500884a.jpg"), title: "把世界当作参考", category: "INSPIRATION / 场景探索" }, { image: "/images/ai-workbench-hero-studio.webp", title: "让想法有迹可循", category: "INSPIRATION / 产品方向" }],
    questions: [{ title: "画布与生成工具有什么不同？", text: "画布适合整理创作关系和探索多个方向；主图、精修与视频工具适合完成单项任务。可以按需要选择入口。" }, { title: "能继续编辑已有项目吗？", text: "可以从画布项目库打开已保存项目。实际节点能力与服务可用性以工作台当前显示为准。" }],
  },
];

export function getFeatureDetail(id: string) {
  return featureDetails.find(feature => feature.id === id);
}
