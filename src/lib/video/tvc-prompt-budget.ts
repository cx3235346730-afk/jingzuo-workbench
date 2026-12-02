/** Generation clips stay below the upstream 6000-character prompt cap. */
export const TVC_CLIP_PROMPT_MAX_CHARACTERS = 5900;

/** A long-ad master brief is displayed/copied; generation uses its bounded clips. */
export function getTvcFullPromptMaxCharacters(segmentCount: number) {
  return TVC_CLIP_PROMPT_MAX_CHARACTERS * segmentCount;
}

/** Up to 30s can run as one video, so its complete prompt must also fit a single submission. */
export function getExecutableScriptFullPromptMaxCharacters(totalSeconds: number, segmentCount: number) {
  return totalSeconds <= 30 ? TVC_CLIP_PROMPT_MAX_CHARACTERS : getTvcFullPromptMaxCharacters(segmentCount);
}

export function normalizeTvcPrompt(prompt: string) {
  return prompt.trim().replace(/\s+/g, " ");
}

export type TvcPromptIssue = {
  target: "fullPrompt" | "segment";
  /** Full prompt is 0; split clips use their 1-based index. */
  index: number;
  reason: "missing" | "too_long";
  actualCharacters: number;
  maxCharacters: number;
  prefix: string;
};

export function getTvcPromptIssue(value: unknown, target: TvcPromptIssue["target"], index: number, prefix: string, maxCharacters: number): TvcPromptIssue | undefined {
  const prompt = typeof value === "string" ? normalizeTvcPrompt(value) : "";
  if (!prompt || prompt.length + prefix.length > maxCharacters) {
    return { target, index, prefix, maxCharacters, actualCharacters: prompt ? prompt.length + prefix.length : 0, reason: prompt ? "too_long" : "missing" };
  }
}

/** Only prompt defects may be repaired; malformed analysis or timing still fails. */
export class TvcPromptValidationError extends Error {
  readonly issues: TvcPromptIssue[];

  constructor(issues: TvcPromptIssue[]) {
    const first = issues[0];
    const label = first.target === "fullPrompt" ? "完整广告提示词" : `第 ${first.index} 段片段提示词`;
    super(first.reason === "missing" ? `${label}未返回，请重新生成方案。` : `${label}为 ${first.actualCharacters} 个字符，超过本次 ${first.maxCharacters} 字符限制，请重新生成方案。`);
    this.name = "TvcPromptValidationError";
    this.issues = issues;
  }
}
