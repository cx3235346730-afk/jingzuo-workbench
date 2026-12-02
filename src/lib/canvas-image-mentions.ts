import type { CanvasReference } from "./canvas-models";

/** A visible alias is pinned to a canvas node, not its current position in the list. */
export type CanvasImageMention = { token: string; referenceId: string };
export type CanvasImageMentionOption = CanvasReference & { token: string };

const tokenPattern = /@图片[1-9]\d*/g;

export function reorderCanvasReferenceIds(ids: string[], from: string, to: string) {
  const source = ids.indexOf(from), target = ids.indexOf(to);
  if (source < 0 || target < 0 || source === target) return ids;
  const next = [...ids];
  next.splice(source, 1);
  next.splice(target, 0, from);
  return next;
}

export function canvasMentionSegments(prompt: string, mentions: CanvasImageMention[] = []) {
  const known = new Set(mentions.map(mention => mention.token));
  const result: Array<{ text: string; mention: boolean }> = [];
  let cursor = 0;
  for (const match of prompt.matchAll(tokenPattern)) {
    if (!known.has(match[0])) continue;
    if (match.index > cursor) result.push({ text: prompt.slice(cursor, match.index), mention: false });
    result.push({ text: match[0], mention: true });
    cursor = match.index + match[0].length;
  }
  if (cursor < prompt.length) result.push({ text: prompt.slice(cursor), mention: false });
  return result;
}

export function findCanvasMentionQuery(value: string, caret: number, selectionEnd = caret) {
  if (caret !== selectionEnd || caret <= 0 || caret > value.length) return null;
  const start = value.lastIndexOf("@", caret - 1);
  if (start < 0 || (start > 0 && /[a-z\d._%+\-]/i.test(value[start - 1]))) return null;
  const query = value.slice(start + 1, caret);
  if (/[\s@,，。！!；;:：()（）]/.test(query)) return null;
  return { start, end: caret, query };
}

export function canvasImageMentionOptions(references: CanvasReference[], mentions: CanvasImageMention[] = [], prompt = ""): CanvasImageMentionOption[] {
  const reserved = new Set([...mentions.map(mention => mention.token), ...(prompt.match(tokenPattern) ?? [])]);
  let next = 1;
  return references.filter(ref => ref.mimeType.startsWith("image/")).map(ref => {
    let token = mentions.find(mention => mention.referenceId === ref.id)?.token;
    if (!token) {
      while (reserved.has(`@图片${next}`)) next++;
      token = `@图片${next++}`;
      reserved.add(token);
    }
    return { ...ref, token };
  });
}

export function canvasImageMentionError(prompt: string, mentions: unknown, references: CanvasReference[]): string {
  if (mentions === undefined) return "";
  if (!Array.isArray(mentions) || mentions.length > 100) return "图片引用信息无效，请重新选择参考图片。";
  const tokens = new Map<string, string>();
  for (const mention of mentions) {
    if (!mention || typeof mention !== "object" || typeof mention.token !== "string" || !/^@图片[1-9]\d*$/.test(mention.token) || typeof mention.referenceId !== "string" || !mention.referenceId || mention.referenceId.length > 300) return "图片引用信息无效，请重新选择参考图片。";
    if (tokens.has(mention.token) && tokens.get(mention.token) !== mention.referenceId) return "图片引用存在冲突，请重新选择参考图片。";
    tokens.set(mention.token, mention.referenceId);
  }
  for (const token of new Set(prompt.match(tokenPattern) ?? [])) {
    const id = tokens.get(token);
    if (id && !references.some(ref => ref.id === id && ref.mimeType.startsWith("image/"))) return `${token} 的参考图片已移除或未勾选，请重新连接图片或删除该引用。`;
  }
  return "";
}

export function replaceCanvasImageMentions(prompt: string, mentions: CanvasImageMention[] | undefined, references: CanvasReference[], render: (reference: CanvasReference, index: number) => string) {
  const error = canvasImageMentionError(prompt, mentions, references);
  if (error) throw new Error(error);
  const ids = new Map((mentions ?? []).map(mention => [mention.token, mention.referenceId]));
  return prompt.replace(tokenPattern, token => {
    const id = ids.get(token);
    if (!id) return token; // Preserve existing plain text that was never selected as a reference.
    const index = references.findIndex(ref => ref.id === id && ref.mimeType.startsWith("image/"));
    return render(references[index], index);
  });
}
