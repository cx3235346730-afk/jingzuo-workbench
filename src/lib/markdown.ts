/**
 * Minimal, dependency-free Markdown block parser for assistant replies.
 *
 * Supports headings, ordered/unordered lists, fenced code blocks, tables,
 * paragraphs and inline `code` / **bold**. This is intentionally not a full
 * CommonMark implementation — it matches what the ChatGPT-style reply renderer
 * needs (short paragraphs, lists, tables, code blocks) and is fully testable
 * without React.
 */

export type MarkdownBlock =
  | { type: "code"; content: string; language: string }
  | { type: "heading"; content: string; level: number }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "paragraph"; content: string }
  | { type: "table"; rows: string[][] };

export function parseMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let code: { language: string; lines: string[] } | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: "paragraph", content: paragraph.join("\n").trim() });
    paragraph = [];
  };

  const flushList = () => {
    if (!list) return;
    blocks.push({ type: "list", ordered: list.ordered, items: list.items });
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    const fenceMatch = line.match(/^```([\w-]*)\s*$/);

    if (fenceMatch) {
      if (code) {
        blocks.push({ type: "code", content: code.lines.join("\n"), language: code.language });
        code = null;
      } else {
        flushParagraph();
        flushList();
        code = { language: fenceMatch[1] ?? "", lines: [] };
      }
      continue;
    }

    if (code) {
      code.lines.push(rawLine);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", level: headingMatch[1]!.length, content: headingMatch[2]!.trim() });
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      const ordered = /^\d/.test(listMatch[2]!);
      if (!list || list.ordered !== ordered) flushList();
      list = list ?? { ordered, items: [] };
      list.items.push(listMatch[3]!.trim());
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  if (code) blocks.push({ type: "code", content: code.lines.join("\n"), language: code.language });
  flushParagraph();
  flushList();

  return blocks.flatMap<MarkdownBlock>((block): MarkdownBlock[] => {
    if (block.type !== "paragraph") return [block];
    const tableLines = block.content.split("\n").filter((line) => line.trim().startsWith("|") && line.trim().endsWith("|"));
    if (tableLines.length < 2 || !tableLines[1]!.replace(/\|/g, "").trim().match(/^:?-+:?(?:\s*:?-+:?)*$/)) return [block];

    const rows = tableLines
      .filter((_, index) => index !== 1)
      .map((line) =>
        line
          .trim()
          .slice(1, -1)
          .split("|")
          .map((cell) => cell.trim()),
      );

    return [{ type: "table", rows }];
  });
}
