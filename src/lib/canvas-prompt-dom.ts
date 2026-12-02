import { canvasMentionSegments, type CanvasImageMention } from "./canvas-image-mentions";
import type { CanvasReference } from "./canvas-models";

/** Preserve the stored plain-text token while displaying an atomic inline label. */
export function createCanvasMentionElement(token: string, className: string, iconClassName: string) {
  const span = document.createElement("span");
  span.contentEditable = "false";
  span.dataset.mentionToken = token;
  span.className = className;
  const icon = document.createElement("span");
  icon.className = iconClassName;
  icon.setAttribute("aria-hidden", "true");
  const thumbnail = document.createElement("img");
  thumbnail.dataset.mentionThumbnail = "true";
  thumbnail.alt = "";
  thumbnail.draggable = false;
  icon.append(thumbnail);
  const label = document.createElement("span");
  label.textContent = token.replace(/^@图片/, "图片 ");
  span.append(icon, label);
  return span;
}

/** Update thumbnails in place so a reference change never resets the cursor or undo history. */
export function updateCanvasMentionThumbnails(element: HTMLElement, mentions: CanvasImageMention[], references: CanvasReference[]) {
  const referenceIds = new Map(mentions.map(mention => [mention.token, mention.referenceId]));
  const sources = new Map(references.filter(reference => reference.mimeType.startsWith("image/")).map(reference => [reference.id, reference.source]));
  for (const chip of element.querySelectorAll<HTMLElement>("[data-mention-token]")) {
    const image = chip.querySelector<HTMLImageElement>("[data-mention-thumbnail]");
    if (!image) continue;
    const source = sources.get(referenceIds.get(chip.dataset.mentionToken ?? "") ?? "");
    if (source && image.getAttribute("src") !== source) image.setAttribute("src", source);
    else if (!source && image.hasAttribute("src")) image.removeAttribute("src");
  }
}

/** Read editable text and chips without leaking the visual label into requests. */
export function canvasPromptFromDom(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return "";
  const element = node as HTMLElement;
  if (element.dataset?.mentionToken) return element.dataset.mentionToken;
  if (element.tagName === "BR") return "\n";
  if (element.isContentEditable && node.childNodes.length === 1 && (node.firstChild as HTMLElement)?.tagName === "BR") return "";
  let value = "";
  let previousBlock = false;
  Array.from(node.childNodes).forEach((child, index) => {
    const tag = child.nodeType === Node.ELEMENT_NODE ? (child as HTMLElement).tagName : "";
    const block = tag === "DIV" || tag === "P";
    if (index > 0 && (block || previousBlock)) value += "\n";
    const emptyBlock = block && child.childNodes.length === 1 && (child.firstChild as HTMLElement)?.tagName === "BR";
    if (!emptyBlock) value += canvasPromptFromDom(child);
    previousBlock = block;
  });
  return value;
}

export function renderCanvasPrompt(element: HTMLElement, prompt: string, mentions: CanvasImageMention[], className: string, iconClassName: string) {
  const fragment = document.createDocumentFragment();
  for (const segment of canvasMentionSegments(prompt, mentions)) {
    fragment.append(segment.mention ? createCanvasMentionElement(segment.text, className, iconClassName) : document.createTextNode(segment.text));
  }
  element.replaceChildren(fragment);
}
