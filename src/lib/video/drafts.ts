export type ParsedVideoDraft = {
  id: string;
  title: string;
  content: string;
  selected: boolean;
  confirmed: boolean;
};

export const videoDraftPageSize = 10;

export function getVideoDraftPage<T>(drafts: T[], pageIndex: number, pageSize = videoDraftPageSize) {
  const safePageIndex = Math.max(0, Math.min(pageIndex, Math.max(0, Math.ceil(drafts.length / pageSize) - 1)));
  const start = safePageIndex * pageSize;
  return drafts.slice(start, start + pageSize);
}

/** Selecting a full page clears selections on other pages so the existing
 * ten-video batch limit cannot be exceeded. Deselecting only affects the
 * current page. Confirmed drafts are never changed back into selectable ones. */
export function setVideoDraftPageSelection<T extends { confirmed: boolean; selected: boolean }>(
  drafts: T[],
  pageIndex: number,
  selectPage: boolean,
  pageSize = videoDraftPageSize,
) {
  const start = Math.max(0, pageIndex) * pageSize;
  const end = start + pageSize;

  return drafts.map((draft, index) => {
    if (draft.confirmed) return draft;
    if (index >= start && index < end) return { ...draft, selected: selectPage };
    return selectPage && draft.selected ? { ...draft, selected: false } : draft;
  });
}

type ExistingVideoDraft = Pick<ParsedVideoDraft, "title" | "content">;

const chineseDraftTitleFallbacks = [
  "痛点直击款",
  "反差开场款",
  "健身场景款",
  "舒适面料款",
  "清凉透气款",
  "高转化展示款",
  "达人种草款",
  "限时优惠款",
  "生活方式款",
  "爆款冲刺款",
];

function getChineseDraftTitle(rawTitle: string | undefined, index: number) {
  const cleaned = (rawTitle ?? "")
    .replace(/\([^)]*[A-Za-z][^)]*\)/g, "")
    .replace(/（[^）]*[A-Za-z][^）]*）/g, "")
    .replace(/[A-Za-z][A-Za-z0-9'’\s/&+-]*/g, "")
    .replace(/[｜|:/：\-\u2014]+$/g, "")
    .trim();
  const fallback = chineseDraftTitleFallbacks[index % chineseDraftTitleFallbacks.length] ?? "视频方案";

  return /[\u4e00-\u9fff]/.test(cleaned) ? cleaned : fallback;
}

function createVideoDraft(
  content: string,
  rawTitle: string | undefined,
  batchIndex: number,
  startIndex: number,
): ParsedVideoDraft {
  const globalIndex = startIndex + batchIndex;

  return {
    id: `video-draft-${globalIndex + 1}`,
    title: `版本 ${globalIndex + 1} - ${getChineseDraftTitle(rawTitle, globalIndex)}`,
    content,
    selected: false,
    confirmed: false,
  };
}

/** Splits one AI response into up to ten drafts and gives appended batches
 * globally unique ids/titles (11–20, 21–30, and so on). */
export function parseVideoDraftVersions(text: string, startIndex = 0): ParsedVideoDraft[] {
  const normalized = text.trim();
  if (!normalized) return [];

  const matches = [...normalized.matchAll(
    /(?:^|\n)\s*(?:>\s*)?(?:[-*+]\s+)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*(?:版本|Version)\s*([0-9一二三四五六七八九十]+)\s*[\u2014\-：:｜|]?\s*([^\n]*?)(?:\*\*|__)?\s*(?=\n|$)/gi,
  )];

  if (matches.length >= 2) {
    return matches.slice(0, 10).map((match, batchIndex) => {
      const start = match.index ?? 0;
      const end = matches[batchIndex + 1]?.index ?? normalized.length;
      return createVideoDraft(normalized.slice(start, end).trim(), match[2], batchIndex, startIndex);
    });
  }

  const numberedMatches = [...normalized.matchAll(/(?:^|\n)\s*(\d{1,2})[.、]\s*([^\n]+)/g)];
  if (numberedMatches.length >= 2) {
    return numberedMatches.slice(0, 10).map((match, batchIndex) => {
      const start = match.index ?? 0;
      const end = numberedMatches[batchIndex + 1]?.index ?? normalized.length;
      return createVideoDraft(normalized.slice(start, end).trim(), match[2], batchIndex, startIndex);
    });
  }

  return [createVideoDraft(normalized, "完整分析结果", 0, startIndex)];
}

/** Gives the model a compact memory of previous directions so a continuation
 * batch is genuinely new instead of ten lightly reworded duplicates. */
export function buildVideoDraftDifferenceConstraint(
  existingDrafts: ExistingVideoDraft[],
  startIndex: number,
) {
  if (!existingDrafts.length) return "";

  const catalog = existingDrafts
    .slice(-50)
    .map((draft, index) => {
      const summary = draft.content.replace(/\s+/g, " ").trim().slice(0, 180);
      return `${Math.max(1, existingDrafts.length - 49) + index}. ${draft.title}｜${summary}`;
    })
    .join("\n");
  const firstVersion = startIndex + 1;
  const lastVersion = startIndex + 10;

  return [
    "【续写批次差异化约束】",
    `当前已经完成 ${existingDrafts.length} 个版本。本次只生成新的版本 ${firstVersion}–${lastVersion}，保留旧版本，不要重复或同义改写。`,
    "新版本与已有版本相比，至少要在钩子类型、人物身份、使用场景、产品演示、镜头语言、心理触发点、CTA 中有 4 项明显不同；同一批 10 个版本之间也必须互不重复。",
    "以下是已有方向摘要，必须主动避开：",
    catalog,
  ].join("\n");
}
