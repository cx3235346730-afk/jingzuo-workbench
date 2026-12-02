import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { VisualWorkbenchAnalysis } from "@/lib/image/visual-workbench";
import { resolvePublicAssetPath } from "@/server/lib/paths";

type LocalImageSignal = {
  width: number;
  height: number;
  format: string;
  averageRgb: [number, number, number];
  averageLuminance: number;
  averageSaturation: number;
  tonalContrast: number;
  hasAlpha: boolean;
};

type LocalSellingPoint = {
  order: number;
  title: string;
  mcpEvidence: string;
};

const LOCAL_EVIDENCE_PREFIX = "本地 Skill 视觉依据（远程 AI 与市场数据暂不可用）：";

function imageBufferFromReference(reference: string) {
  const dataUrl = reference.match(/^data:image\/(?:png|jpe?g|webp|avif);base64,(.+)$/i);
  if (dataUrl) return Promise.resolve(Buffer.from(dataUrl[1]!, "base64"));

  const localPath = resolvePublicAssetPath(reference);
  return localPath ? readFile(localPath) : Promise.resolve(null);
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function rgbToHex([red, green, blue]: [number, number, number]) {
  return `#${[red, green, blue].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function colorName([red, green, blue]: [number, number, number]) {
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 510;
  const saturation = delta === 0 ? 0 : delta / (255 - Math.abs(maximum + minimum - 255));

  if (saturation < 0.12) {
    if (lightness > 0.85) return "亮白/浅灰";
    if (lightness < 0.18) return "黑色/深灰";
    return "中性灰";
  }

  let hue = 0;
  if (maximum === red) hue = ((green - blue) / delta) % 6;
  else if (maximum === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  hue = (hue * 60 + 360) % 360;

  if (hue < 15 || hue >= 345) return "红色系";
  if (hue < 45) return "橙色系";
  if (hue < 70) return "黄色系";
  if (hue < 165) return "绿色系";
  if (hue < 200) return "青色系";
  if (hue < 255) return "蓝色系";
  if (hue < 290) return "紫色系";
  if (hue < 345) return "洋红/粉色系";
  return "中性色";
}

function orientation(signal: LocalImageSignal) {
  const ratio = signal.width / signal.height;
  if (ratio > 1.15) return "横向";
  if (ratio < 0.87) return "纵向";
  return "近方形";
}

async function inspectImage(buffer: Buffer): Promise<LocalImageSignal> {
  const pipeline = sharp(buffer, { failOn: "none", limitInputPixels: 40_000_000, sequentialRead: true }).rotate();
  const metadata = await pipeline.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (!width || !height) throw new Error("无法读取商品图片尺寸");

  const { data, info } = await pipeline
    .clone()
    .resize({ width: 96, height: 96, fit: "inside", withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let redTotal = 0;
  let greenTotal = 0;
  let blueTotal = 0;
  let luminanceTotal = 0;
  let luminanceSquaredTotal = 0;
  let saturationTotal = 0;
  const pixels = info.width * info.height;

  for (let offset = 0; offset < data.length; offset += info.channels) {
    const red = data[offset] ?? 0;
    const green = data[offset + 1] ?? red;
    const blue = data[offset + 2] ?? red;
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    redTotal += red;
    greenTotal += green;
    blueTotal += blue;
    luminanceTotal += luminance;
    luminanceSquaredTotal += luminance * luminance;
    saturationTotal += maximum === 0 ? 0 : (maximum - minimum) / maximum;
  }

  const averageLuminance = luminanceTotal / pixels;
  return {
    width,
    height,
    format: metadata.format ?? "image",
    averageRgb: [redTotal / pixels, greenTotal / pixels, blueTotal / pixels],
    averageLuminance: round(averageLuminance / 255),
    averageSaturation: round(saturationTotal / pixels),
    tonalContrast: round(Math.sqrt(Math.max(0, luminanceSquaredTotal / pixels - averageLuminance ** 2)) / 255),
    hasAlpha: metadata.hasAlpha ?? false,
  };
}

function unique<T>(items: T[]) {
  return [...new Set(items)];
}

function visualAnalysisFromSignals(signals: LocalImageSignal[], creativeRequirement: string): VisualWorkbenchAnalysis {
  const formatSummary = unique(signals.map((signal) => signal.format.toUpperCase())).join("、");
  const colorSummary = unique(signals.map((signal) => `${colorName(signal.averageRgb)} ${rgbToHex(signal.averageRgb)}`));
  const averageBrightness = signals.reduce((total, signal) => total + signal.averageLuminance, 0) / signals.length;
  const averageSaturation = signals.reduce((total, signal) => total + signal.averageSaturation, 0) / signals.length;
  const averageContrast = signals.reduce((total, signal) => total + signal.tonalContrast, 0) / signals.length;
  const requirementFact = creativeRequirement.trim()
    ? ["用户已提供创作要求；该文字应作为语义补充，但不得据此虚构图片中不可见的产品事实。"]
    : [];

  return {
    facts: [
      `已读取 ${signals.length} 张商品参考图，格式为 ${formatSummary}。`,
      ...signals.map((signal, index) => `图 ${index + 1} 为 ${signal.width}×${signal.height} 像素的${orientation(signal)}画幅。`),
      `图像整体平均亮度约 ${Math.round(averageBrightness * 100)}%，平均饱和度约 ${Math.round(averageSaturation * 100)}%。`,
      ...requirementFact,
    ],
    composition: [
      `参考图以${unique(signals.map(orientation)).join("、")}画幅为主，后续作图需重新检查平台裁切安全区。`,
      averageContrast > 0.22 ? "原图明暗层次较明显，生成时应保留主体边缘与细节分离。" : "原图整体反差较柔和，生成时需避免主体与背景进一步粘连。",
    ],
    subject: [
      `检测到 ${signals.length} 张待分析商品图；本地 Skill 仅锁定像素层面的主体参考，不猜测具体品类、型号或功能。`,
    ],
    materials: [],
    lighting: [
      averageBrightness > 0.68 ? "整体影调偏明亮。" : averageBrightness < 0.32 ? "整体影调偏暗。" : "整体影调处于中等亮度。",
      `像素明暗变化约 ${Math.round(averageContrast * 100)}%，只能用于约束画面对比度，不能据此断定真实灯位。`,
    ],
    colors: colorSummary.map((color) => `参考图平均综合色接近 ${color}；该数值包含背景，只作为色调校验线索。`),
    visibleText: [],
    brandElements: [],
    mustPreserve: [
      "保留上传图中的商品轮廓、比例、主色关系与可见结构，不得凭空换款。",
      "品牌、文字、包装与配件只能按原图清晰可见内容保留；看不清时不得补写。",
      "生成后逐项检查主体边缘、透视、阴影、反射和平台安全区。",
    ],
    uncertainties: [
      "远程视觉 AI 当前不可用，因此具体品类、材质、功能、规格、配件、品牌与文字内容均未自动判定。",
      "平均色与亮度会受背景影响，不能视为商品本体的精确色值或材质证明。",
      ...(signals.some((signal) => signal.hasAlpha) ? ["至少一张图片带透明通道，需确认透明区域是否属于抠图背景。"] : []),
    ],
  };
}

function sellingPointsFromAnalysis(analysis: VisualWorkbenchAnalysis): LocalSellingPoint[] {
  const prefix = LOCAL_EVIDENCE_PREFIX;
  const imageFact = analysis.facts[0] ?? "已读取上传商品图。";
  const colorFact = analysis.colors[0] ?? "已记录参考图综合色调。";
  return [
    { order: 1, title: "商品主体辨识度", mcpEvidence: `${prefix}${imageFact} 首图应优先让商品主体清晰、完整且一眼可辨。` },
    { order: 2, title: "外观轮廓与比例", mcpEvidence: `${prefix}上传图是商品外形与比例的唯一事实来源，作图时必须避免变形、换款或错误透视。` },
    { order: 3, title: "核心结构完整呈现", mcpEvidence: `${prefix}应优先保留原图中清晰可见的结构关系；被遮挡或模糊的部分不得自行补成产品事实。` },
    { order: 4, title: "主色与视觉记忆", mcpEvidence: `${prefix}${colorFact} 后续生成需以原图主色关系为约束，并人工复核背景造成的色偏。` },
    { order: 5, title: "表面细节清晰度", mcpEvidence: `${prefix}应通过清晰边缘、合理反射与适度对比展示可见细节，但不把像素外观误写成真实材质成分。` },
    { order: 6, title: "尺寸关系可理解", mcpEvidence: `${prefix}图片本身不能证明实际尺寸；如需尺寸卖点，必须由用户补充规格或加入可靠参照物后再展示。` },
    { order: 7, title: "使用方式易理解", mcpEvidence: `${prefix}当前仅能确认上传图的视觉信息；使用方式必须依据用户要求或清晰可见动作表达，不能自行发明功能。` },
    { order: 8, title: "多角度信息补充", mcpEvidence: `${prefix}多图可作为不同角度的事实参考；生成系列图时应保持同一商品身份与结构一致。` },
    { order: 9, title: "包装配件边界核验", mcpEvidence: `${prefix}背景道具、包装和配件必须与商品本体分开核验，未清晰出现的内容不得默认随产品附赠。` },
    { order: 10, title: "品牌文字合规校对", mcpEvidence: `${prefix}远程 OCR 与语义识别不可用；Logo、标签和广告文案必须以清晰原图或用户确认内容为准，生成后人工校字。` },
  ];
}

export async function buildLocalVisualSkillFallback(productImages: string[], creativeRequirement: string) {
  const signals: LocalImageSignal[] = [];
  for (const reference of productImages) {
    const buffer = await imageBufferFromReference(reference);
    if (!buffer?.length) continue;
    signals.push(await inspectImage(buffer));
  }
  if (!signals.length) throw new Error("本地 Skill 无法读取商品图片");

  const productVisualAnalysis = visualAnalysisFromSignals(signals, creativeRequirement);
  return {
    sellingPoints: sellingPointsFromAnalysis(productVisualAnalysis),
    productVisualAnalysis,
    marketSource: {
      provider: "Local visual-design-workbench Skill",
      benchmark: "本地图片像素分析 + 用户创作要求",
      toolsUsed: ["sharp:metadata", "sharp:pixel-statistics", "visual-design-workbench"],
      competitorCount: 0,
      reviewSampleCount: 0,
      generatedAt: new Date().toISOString(),
      degraded: true,
      notice: "远程 AI 与市场服务当前不可用，已自动切换为本地 Skill 视觉分析。结果可继续用于作图，但具体品类、材质、功能、规格、品牌与文字需人工确认。",
    },
  };
}
