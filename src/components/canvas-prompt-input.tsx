"use client";

import { forwardRef, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { CanvasReference } from "@/lib/canvas-models";
import { canvasImageMentionOptions, canvasMentionSegments, findCanvasMentionQuery, type CanvasImageMention, type CanvasImageMentionOption } from "@/lib/canvas-image-mentions";
import { canvasPromptFromDom, createCanvasMentionElement, renderCanvasPrompt, updateCanvasMentionThumbnails } from "@/lib/canvas-prompt-dom";
import styles from "./canvas-prompt-input.module.css";

type MentionQuery = { range: Range; query: string; withoutQuery: string };
export type CanvasPromptInputHandle = { insertReference: (id: string) => void };

function currentRange(editor: HTMLElement): Range | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return editor.contains(range.startContainer) && editor.contains(range.endContainer) ? range.cloneRange() : null;
}

function queryAtRange(editor: HTMLElement, range: Range | null): MentionQuery | null {
  if (!range?.collapsed || range.startContainer.nodeType !== Node.TEXT_NODE) return null;
  const value = range.startContainer.textContent ?? "";
  const found = findCanvasMentionQuery(value, range.startOffset);
  if (!found) return null;
  const match = range.cloneRange();
  match.setStart(range.startContainer, found.start);
  const before = document.createRange();
  before.selectNodeContents(editor);
  before.setEnd(match.startContainer, match.startOffset);
  const after = document.createRange();
  after.selectNodeContents(editor);
  after.setStart(match.endContainer, match.endOffset);
  return { range: match, query: found.query, withoutQuery: canvasPromptFromDom(before.cloneContents()) + canvasPromptFromDom(after.cloneContents()) };
}

export const CanvasPromptInput = forwardRef<CanvasPromptInputHandle, {
  prompt: string;
  mentions?: CanvasImageMention[];
  references: CanvasReference[];
  disabled: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
  onMention: (value: string, mentions: CanvasImageMention[]) => void;
  onAddReference?: () => void;
}>(function CanvasPromptInput({ prompt, mentions = [], references, disabled, placeholder, onChange, onMention, onAddReference }, ref) {
  const editor = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [initialPrompt] = useState(prompt);
  const initialized = useRef(false);
  const pendingPrompt = useRef<string | null>(null);
  const composing = useRef(false);
  const lastRange = useRef<Range | null>(null);
  const lastQuery = useRef<MentionQuery | null>(null);
  const [query, setQuery] = useState<MentionQuery | null>(null);
  const [active, setActive] = useState(0);
  const menuId = useId();

  useLayoutEffect(() => {
    const input = editor.current;
    if (!input || composing.current) return;
    if (initialized.current && pendingPrompt.current !== null) {
      if (prompt !== pendingPrompt.current) return;
      pendingPrompt.current = null;
    }
    if (!initialized.current || canvasPromptFromDom(input) !== prompt) {
      renderCanvasPrompt(input, prompt, mentions, styles.mention, styles.mentionIcon);
      initialized.current = true;
      lastRange.current = null;
      lastQuery.current = null;
    }
    updateCanvasMentionThumbnails(input, mentions, references);
  }, [prompt, mentions, references]);

  const updateSelection = () => {
    const input = editor.current;
    if (!input || composing.current) return;
    const range = currentRange(input);
    if (!range) return;
    lastRange.current = range;
    const next = queryAtRange(input, range);
    if (next?.query !== lastQuery.current?.query || next?.range.startContainer !== lastQuery.current?.range.startContainer || next?.range.startOffset !== lastQuery.current?.range.startOffset) setActive(0);
    lastQuery.current = next;
    setQuery(next);
  };

  const options = canvasImageMentionOptions(references, mentions, query?.withoutQuery ?? prompt);
  const matches = query ? options.filter(option => `${option.token} ${option.name}`.toLocaleLowerCase().includes(query.query.toLocaleLowerCase())) : [];
  const selectedIndex = Math.min(active, Math.max(matches.length - 1, 0));

  useLayoutEffect(() => {
    const element = menu.current;
    if (!query || !element) return;
    const keepInViewport = () => {
      element.style.transform = "";
      const bounds = element.getBoundingClientRect();
      const scale = element.offsetWidth ? bounds.width / element.offsetWidth : 1;
      const dx = bounds.left < 8 ? 8 - bounds.left : bounds.right > window.innerWidth - 8 ? window.innerWidth - 8 - bounds.right : 0;
      const dy = bounds.top < 72 ? 72 - bounds.top : bounds.bottom > window.innerHeight - 8 ? window.innerHeight - 8 - bounds.bottom : 0;
      element.style.transform = `translate(${dx / scale}px, ${dy / scale}px)`;
    };
    keepInViewport();
    window.addEventListener("resize", keepInViewport);
    document.addEventListener("scroll", keepInViewport, true);
    return () => { window.removeEventListener("resize", keepInViewport); document.removeEventListener("scroll", keepInViewport, true); };
  }, [query, matches.length]);

  const insert = (choice: CanvasImageMentionOption, range: Range | null) => {
    const input = editor.current;
    if (!input || disabled) return;
    const target = range && input.contains(range.startContainer) && input.contains(range.endContainer) ? range.cloneRange() : document.createRange();
    if (!input.contains(target.startContainer)) { target.selectNodeContents(input); target.collapse(false); }
    input.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(target);
    const chip = createCanvasMentionElement(choice.token, styles.mention, styles.mentionIcon);
    const marker = `mention-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    chip.dataset.mentionInsertion = marker;
    // Browser editing commands preserve the native undo stack and use constant, locally generated HTML.
    const before = input.innerHTML;
    const inserted = document.execCommand("insertHTML", false, `${chip.outerHTML} `);
    if (!inserted && input.innerHTML === before) {
      target.deleteContents();
      const space = document.createTextNode(" ");
      target.insertNode(space);
      target.insertNode(chip);
      target.setStartAfter(space);
      target.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(target);
    }
    const insertedChip = input.querySelector<HTMLElement>(`[data-mention-insertion="${marker}"]`);
    if (insertedChip) {
      delete insertedChip.dataset.mentionInsertion;
      const after = document.createRange();
      const next = insertedChip.nextSibling;
      if (next?.nodeType === Node.TEXT_NODE && /^\s/.test(next.textContent ?? "")) after.setStart(next, 1);
      else after.setStartAfter(insertedChip);
      after.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(after);
    }
    const next = mentions.some(mention => mention.referenceId === choice.id) ? mentions : [...mentions, { token: choice.token, referenceId: choice.id }];
    updateCanvasMentionThumbnails(input, next, references);
    lastRange.current = currentRange(input);
    lastQuery.current = null;
    setQuery(null);
    const value = canvasPromptFromDom(input);
    pendingPrompt.current = value;
    onMention(value, next);
  };
  const choose = (index: number) => { if (query && matches[index]) insert(matches[index], query.range); };
  useImperativeHandle(ref, () => ({ insertReference(id) {
    const input = editor.current;
    if (!input || disabled) return;
    const range = currentRange(input) ?? lastRange.current;
    const current = queryAtRange(input, range);
    const withoutQuery = current?.withoutQuery ?? prompt;
    const choice = canvasImageMentionOptions(references, mentions, withoutQuery).find(option => option.id === id);
    if (choice) insert(choice, current?.range ?? range);
  } }));

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (query && event.key === "Escape") { event.preventDefault(); setQuery(null); lastQuery.current = null; }
    else if (query && matches.length && event.key === "ArrowDown") { event.preventDefault(); setActive((selectedIndex + 1) % matches.length); }
    else if (query && matches.length && event.key === "ArrowUp") { event.preventDefault(); setActive((selectedIndex + matches.length - 1) % matches.length); }
    else if (query && matches.length && (event.key === "Enter" || event.key === "Tab")) { event.preventDefault(); choose(selectedIndex); }
  };
  const copySelection = (event: ClipboardEvent<HTMLDivElement>) => {
    const input = editor.current;
    const range = input && currentRange(input);
    if (!range || range.collapsed) return false;
    event.preventDefault();
    event.clipboardData.setData("text/plain", canvasPromptFromDom(range.cloneContents()));
    return true;
  };
  const pasteText = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    const input = editor.current;
    const text = event.clipboardData.getData("text/plain");
    if (!input || !text) return;
    const pieces = canvasMentionSegments(text, mentions);
    const content = document.createElement("div");
    for (const piece of pieces) content.append(piece.mention ? createCanvasMentionElement(piece.text, styles.mention, styles.mentionIcon) : document.createTextNode(piece.text));
    const before = input.innerHTML;
    const inserted = pieces.some(piece => piece.mention) ? document.execCommand("insertHTML", false, content.innerHTML) : document.execCommand("insertText", false, text);
    if (!inserted && input.innerHTML === before) {
      const range = currentRange(input);
      if (!range) return;
      range.deleteContents();
      const fragment = document.createDocumentFragment();
      while (content.firstChild) fragment.append(content.firstChild);
      const last = fragment.lastChild;
      range.insertNode(fragment);
      if (last) { range.setStartAfter(last); range.collapse(true); window.getSelection()?.removeAllRanges(); window.getSelection()?.addRange(range); }
      const value = canvasPromptFromDom(input);
      pendingPrompt.current = value;
      onChange(value);
      updateSelection();
    }
    updateCanvasMentionThumbnails(input, mentions, references);
  };

  return <>
    <div ref={editor} data-node-prompt="true" data-empty={!prompt} data-placeholder={placeholder} role="textbox" aria-label="生成提示词" aria-disabled={disabled} aria-multiline="true" aria-autocomplete="list" aria-controls={query ? menuId : undefined} aria-activedescendant={query && matches.length ? `${menuId}-${selectedIndex}` : undefined} className={styles.input} contentEditable={!disabled} suppressContentEditableWarning onInput={event => { const value = canvasPromptFromDom(event.currentTarget); pendingPrompt.current = value === prompt ? null : value; onChange(value); updateSelection(); }} onKeyDown={handleKeyDown} onKeyUp={updateSelection} onMouseUp={updateSelection} onFocus={updateSelection} onCompositionStart={() => { composing.current = true; setQuery(null); }} onCompositionEnd={event => { composing.current = false; const value = canvasPromptFromDom(event.currentTarget); pendingPrompt.current = value === prompt ? null : value; onChange(value); updateSelection(); }} onBlur={() => { const input = editor.current; if (input) lastRange.current = currentRange(input) ?? lastRange.current; setQuery(null); }} onPaste={pasteText} onCopy={copySelection} onCut={event => { if (copySelection(event)) document.execCommand("delete"); }} onDrop={event => event.preventDefault()}>{initialPrompt}</div>
    {query && <div ref={menu} className={styles.menu} role="listbox" aria-label="选择参考图片" id={menuId} onMouseDown={event => event.preventDefault()}>
      <div className={styles.heading}>引用参考图片 <span>↑↓ 选择 · Enter 确认</span></div>
      {matches.map((option, index) => <button type="button" role="option" aria-selected={index === selectedIndex} id={`${menuId}-${index}`} key={option.id} className={styles.option} onMouseEnter={() => setActive(index)} onClick={() => choose(index)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- References may be uploaded data URLs. */}
        <img src={option.source} alt="" /><span className={styles.description}><strong>{option.token}</strong><small>{option.name}</small></span>
      </button>)}
      {!matches.length && <div className={styles.empty}>{options.length ? "没有匹配的参考图片" : "请先添加或连接参考图片"}{!options.length && onAddReference && <button type="button" onClick={() => { setQuery(null); onAddReference(); }}>添加图片</button>}</div>}
    </div>}
  </>;
});
