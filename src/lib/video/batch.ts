const genericReferenceName = /^(?:img|image|photo|picture|product|产品|图片|照片|截图|微信图片|untitled|未命名)[-_\s]*\d*$/i;

function cleanProductCandidate(value: string) {
  return value
    .replace(/[*_`#\[\]]/g, "")
    .replace(/^[-–—:：\s]+|[-–—:：\s]+$/g, "")
    .replace(/^(?:品牌|Brand)\s*(?:\([^)]*\))?\s*[:：]\s*/i, "")
    .split(/[，,；;。|｜\n]/, 1)[0]!
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 36);
}

/** Removes analysis-only numbering from a script title. The cleaned title is
 *  reused for the UI, LibTV node, in-video title instruction, and download. */
export function cleanVideoOutputTitle(value: string | undefined, fallback = "商品短视频") {
  const cleaned = (value ?? "")
    .replace(/^[#>*_`\s-]*/g, "")
    .replace(/^\d{1,2}\s*[|｜]\s*/i, "")
    .replace(/^(?:(?:版本|版|version|video)\s*[一二三四五六七八九十\d]+|\d{1,2})\s*(?:[—–\-:：|｜、.．]\s*)*/i, "")
    .replace(/^[—–\-:：|｜、.．\s]+|[—–\-:：|｜、.．\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

const semanticVariantSuffixes = ["另一种呈现", "反差表达", "场景表达", "细节表达", "体验表达", "转化表达", "生活方式表达", "实测表达", "情绪表达"];

export function makeUniqueVideoOutputTitle(value: string | undefined, usedTitles: Set<string>, variantIndex = 0) {
  const baseTitle = cleanVideoOutputTitle(value);
  let candidate = baseTitle;
  let suffixIndex = variantIndex;
  while (usedTitles.has(candidate.toLocaleLowerCase())) {
    const variant = semanticVariantSuffixes[suffixIndex % semanticVariantSuffixes.length];
    const cycle = Math.floor(suffixIndex / semanticVariantSuffixes.length);
    const suffix = ` · ${variant}${cycle ? ` ${cycle + 1}` : ""}`;
    candidate = `${baseTitle.slice(0, 80 - suffix.length)}${suffix}`;
    suffixIndex += 1;
  }
  usedTitles.add(candidate.toLocaleLowerCase());
  return candidate;
}

export function buildDirectVideoDownloadTargets(
  videos: Array<{ id: string | number; title?: string; videoUrl?: string }>,
  endpoint = "/api/videos/download",
) {
  const usedTitles = new Set<string>();
  return videos.map((video) => {
    const title = makeUniqueVideoOutputTitle(video.title, usedTitles);
    const query = new URLSearchParams({ id: String(video.id), name: title });
    if (video.videoUrl) query.set("url", video.videoUrl);
    return { id: String(video.id), title, href: `${endpoint}?${query.toString()}` };
  });
}

function isUsefulProductName(value: string) {
  return value.length >= 2
    && !/^\[?(?:填入|未填写|未知|无|产品|商品|product)\]?$/i.test(value)
    && !/^(?:请|需要|制作|生成|分析|展示|面向|目标|输出)/.test(value)
    && !/(?:TikTok|Amazon|LibTV|短视频|视频脚本|目标时长)/i.test(value);
}

export function inferVideoProductName(input: {
  requirement?: string;
  draftTexts?: string[];
  referenceNames?: string[];
}) {
  for (const text of input.draftTexts ?? []) {
    const match = text.match(/(?:^|\n)\s*(?:核心产品|产品|Primary Product|Product)\s*(?:\([^)]*\))?\s*[:：]\s*([^\n]+)/i);
    const candidate = cleanProductCandidate(match?.[1] ?? "");
    if (isUsefulProductName(candidate)) return candidate;
  }

  const requirementCandidate = cleanProductCandidate(input.requirement ?? "");
  if (isUsefulProductName(requirementCandidate)) return requirementCandidate;

  for (const name of input.referenceNames ?? []) {
    const stem = name.replace(/\.[a-z0-9]{2,5}$/i, "").trim();
    if (genericReferenceName.test(stem)) continue;
    const candidate = cleanProductCandidate(stem);
    if (isUsefulProductName(candidate)) return candidate;
  }

  return "商品";
}

export function buildVideoCanvasName(productName: string) {
  return `${cleanProductCandidate(productName) || "商品"}｜短视频方案`;
}

export function buildVideoNodeTitle(title: string | undefined) {
  return cleanVideoOutputTitle(title);
}

export function buildVideoTitleConstraint(
  title: string,
  options: { problemSolutionCover?: boolean } = {},
) {
  if (!options.problemSolutionCover) {
    return `视频标题：${title}。最终成片必须有清晰可见的西班牙语标题：将此方案标题本土化为自然的拉美西班牙语，并在首帧或开场上方固定字幕中展示；不要把中文方案名直接放进成片。`;
  }

  return [
    `方案标题：${title}。此标题只用于识别创意方向，不得直接作为封面文案。`,
    "封面标题必须从已确认脚本与产品事实中提炼该产品能解决的最具体、最有共鸣的问题，写成 3-7 个自然的拉美西班牙语单词，优先使用疑问句或痛点短句；不要使用产品名称、方案名称、功能列表、优惠口号或空泛卖点，不得虚构未经产品事实证明的问题或效果。",
    "封面标题必须在第一帧立即出现并置于画面上方安全区域，使用醒目的超粗展示字体（ExtraBold/Black）、大字号、高对比配色和紧凑字距；复杂背景下可使用克制的描边或实色底衬保证手机端一眼可读，但不得遮挡产品、人物面部或关键动作。",
  ].join("\n");
}
