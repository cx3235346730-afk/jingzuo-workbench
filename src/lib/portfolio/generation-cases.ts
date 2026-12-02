import catalog from "./cases.json";

export const caseCategoryLabels = {
  creative: "即兴创作",
  detail: "详情页",
  product: "产品精修",
  commerce: "电商主图",
  fashion: "服装提取",
  fabric: "面料展示",
} as const;
export type CaseCategory = keyof typeof caseCategoryLabels;
export type GenerationCase = {
  id: string;
  category: CaseCategory;
  categoryLabel: string;
  number: string;
  title: string;
  englishTitle: string;
  description: string;
  cover: string;
  preview: string;
  original: string;
  width: number;
  height: number;
  bytes: number;
  sourceUrl: string;
};

const descriptions: Record<CaseCategory, string> = {
  creative: "用人物、场景与产品构建视觉主题，观察构图、配色和情绪之间的关系。",
  detail: "从主视觉到产品信息，以连续版式呈现卖点、细节与使用场景。详情中可浏览完整长图。",
  product: "以光影和材质塑造产品，关注轮廓、反射与细节的清晰表达。",
  commerce: "以产品为视觉中心，把功能、使用场景和关键信息组织成一张主图。",
  fashion: "从服装轮廓到细节结构，观察造型、比例与服饰表达。",
  fabric: "以近景和多视角展示面料的纹理、颜色、褶皱与触感。",
};
const names: Record<string, { title: string; englishTitle: string; description?: string }> = {
  "creative-020": { title: "光，落在日常里", englishTitle: "LIGHT IN EVERYDAY LIFE", description: "自然光、人物与白色产品共同构成轻盈的生活场景，呈现干净而细腻的产品情绪。" },
  "creative-023": { title: "一口鲜绿", englishTitle: "A SIP OF GREEN", description: "用鲜绿、植物和人物姿态连接产品与感官，建立清新且富有生命力的画面。" },
  "creative-016": { title: "山海入梦", englishTitle: "BEYOND THE MOUNTAINS", description: "将人物与山川叠合，借助空间尺度、云雾和光线构建具有故事感的东方幻想场景。" },
  "creative-030": { title: "向旷野出发", englishTitle: "EXPLORE BEYOND LIMITS", description: "以山峰、湖水与划艇场景构成户外海报，让画面的尺度与色彩传达探索感。" },
  "detail-037": { title: "一把键盘的视觉故事", englishTitle: "A STORY IN EVERY DETAIL" },
  "product-012": { title: "透明的质感", englishTitle: "THE SHAPE OF TRANSPARENCY" },
};

export const generationCases: GenerationCase[] = catalog.map((item) => {
  const category = item.category as CaseCategory;
  const name = names[item.id];
  return { ...item, category, title: name?.title || `${item.categoryLabel} ${item.number}`, englishTitle: name?.englishTitle || `${category.toUpperCase()} / ${item.number}`, description: name?.description || descriptions[category] };
});
export const featuredCaseIds = catalog.slice(0, 6).map((item) => item.id);
export const featuredCases = featuredCaseIds.map((id) => generationCases.find((item) => item.id === id)!);
