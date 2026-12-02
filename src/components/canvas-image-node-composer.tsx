"use client";

import { ChevronDown, Maximize2, Minimize2, PencilLine, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { CanvasField, CanvasParam, CanvasReference, CanvasTextReference } from "@/lib/canvas-models";
import { canvasImageMentionOptions, type CanvasImageMention } from "@/lib/canvas-image-mentions";
import { parseCanvasPreviewRatio } from "@/lib/canvas-preview-ratio";
import type { CanvasComposerSize } from "@/lib/canvas-composer-size";
import { useCanvasComposerResize } from "./use-canvas-composer-resize";
import { CanvasPromptInput, type CanvasPromptInputHandle } from "./canvas-prompt-input";
import { CanvasReferenceStrip } from "./canvas-reference-strip";
import styles from "./canvas-image-node-composer.module.css";

export function getCanvasImageSettingsSummary(fields: CanvasField[], params: Record<string, CanvasParam>, countUnit = "张") {
  const rank = (field: CanvasField) => field.isDuration ? 3 : /比例|画幅|ratio/i.test(`${field.key} ${field.label}`) ? 0 : /quality|画质|清晰度/i.test(`${field.key} ${field.label}`) ? 1 : /resolution|分辨率/i.test(`${field.key} ${field.label}`) ? 2 : 4;
  return fields.filter(field => !field.advanced && (field.isDuration || /比例|画幅|画质|清晰度|分辨率|数量|ratio|quality|resolution|count/i.test(`${field.key} ${field.label}`))).sort((a, b) => rank(a) - rank(b)).map(field => {
    const value = params[field.key] ?? field.default;
    const label = field.options.find(option => JSON.stringify(option.value) === JSON.stringify(value))?.label ?? String(value ?? "");
    return field.isDuration && /^\d+(\.\d+)?$/.test(label) ? `${label}s` : /count|数量/i.test(`${field.key} ${field.label}`) && /^\d+$/.test(label) ? `${label}${countUnit}` : label.replace(/\b([124])k\b/gi, "$1K");
  }).filter(Boolean).join(" · ");
}

export const getCanvasNodeSettingsSummary = getCanvasImageSettingsSummary;

function CanvasSettingsRatioIcon({ ratio }: { ratio?: string }) {
  const parsed = parseCanvasPreviewRatio(ratio) ?? "1 / 1";

  const [ratioWidth, ratioHeight] = parsed.split(" / ").map(Number);
  const scale = 20 / Math.max(ratioWidth, ratioHeight);
  const width = ratioWidth * scale;
  const height = ratioHeight * scale;
  return <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-settings-ratio={parsed}>
    <rect x={(24 - width) / 2} y={(24 - height) / 2} width={width} height={height} rx={2} />
  </svg>;
}

export function CanvasImageNodeComposer({ prompt, onPromptChange, imageReferences = [], textReferences = [], onPreviewText, editTargetId, imageMentions, onPromptMentionChange, onReorderReference, composerSize, onComposerSizeChange, busy, modelControl, modeControl, settings, settingsSummary, settingsRatio, settingsLayout, references, referenceCount: mediaCount, referenceLabel, onAddReference, optimizeAction, generateAction, notice, extraSettings, kindLabel = "图片", placeholder = "可直接文字生图，或上传图片输入文字指令对图片进行编辑，如：将背景改为雪夜" }: {
  prompt: string;
  onPromptChange: (value: string) => void;
  imageReferences?: CanvasReference[];
  textReferences?: CanvasTextReference[];
  onPreviewText?: (id: string) => void;
  editTargetId?: string;
  imageMentions?: CanvasImageMention[];
  onPromptMentionChange?: (value: string, mentions: CanvasImageMention[]) => void;
  onReorderReference?: (from: string, to: string) => void;
  composerSize?: CanvasComposerSize;
  onComposerSizeChange?: (size?: CanvasComposerSize) => void;
  busy: boolean;
  modelControl: ReactNode;
  modeControl?: ReactNode;
  settings: ReactNode;
  settingsSummary: string;
  settingsRatio?: string;
  settingsLayout?: "video" | "text";
  references?: ReactNode;
  referenceCount: number;
  referenceLabel?: string;
  onAddReference?: () => void;
  optimizeAction: ReactNode;
  generateAction: ReactNode;
  notice?: ReactNode;
  extraSettings?: ReactNode;
  kindLabel?: string;
  placeholder?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [largePromptFont, setLargePromptFont] = useState(false);
  const promptInputRef = useRef<CanvasPromptInputHandle>(null);
  const referenceCount = mediaCount + textReferences.length;
  const imageOptions = canvasImageMentionOptions(imageReferences, imageMentions, prompt);
  const { composerRef, size, resizing, reset, resetHeight, gripProps } = useCanvasComposerResize(composerSize, onComposerSizeChange);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const settingsExitRef = useRef<HTMLElement | null>(null);
  const settingsEnterRef = useRef<Animation | null>(null);
  const clearSettingsExit = useCallback(() => {
    const exit = settingsExitRef.current;
    settingsExitRef.current = null;
    exit?.getAnimations().forEach(animation => animation.cancel());
    exit?.remove();
  }, []);
  const closeSettings = useCallback((restoreFocus = false) => {
    const details = settingsRef.current;
    if (!details?.open) return;
    const popup = details.querySelector<HTMLElement>('[data-settings-layout="video"]');
    clearSettingsExit();
    if (popup && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const bounds = popup.getBoundingClientRect();
      const computed = getComputedStyle(popup);
      const exit = popup.cloneNode(true) as HTMLElement;
      // Keep a noninteractive visual alive even if clicking the canvas unmounts the editor.
      for (const property of Array.from(computed)) {
        if (property.startsWith("--")) exit.style.setProperty(property, computed.getPropertyValue(property));
      }
      Object.assign(exit.style, {
        position: "fixed", left: `${bounds.left}px`, top: `${bounds.top}px`, right: "auto", bottom: "auto",
        width: `${bounds.width}px`, height: `${bounds.height}px`, maxHeight: "none", boxSizing: "border-box",
        font: computed.font, color: computed.color, lineHeight: computed.lineHeight, margin: "0",
        background: computed.background, border: computed.border, borderRadius: computed.borderRadius,
        padding: computed.padding, boxShadow: computed.boxShadow, overflow: computed.overflow,
        pointerEvents: "none", zIndex: "1000", transformOrigin: "bottom right",
      });
      exit.dataset.videoSettingsExit = "true";
      exit.setAttribute("aria-hidden", "true");
      exit.inert = true;
      exit.querySelectorAll("[id]").forEach(element => element.removeAttribute("id"));
      document.body.append(exit);
      exit.scrollTop = popup.scrollTop;
      settingsExitRef.current = exit;
      const animation = exit.animate([
        { opacity: computed.opacity, transform: "none", clipPath: "inset(0% 0% 0% 0% round 12px)" },
        { opacity: 0, transform: "translateY(8px) scale(.96)", clipPath: "inset(12% 0% 0% 8% round 12px)" },
      ], { duration: 180, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" });
      const removeExit = () => { exit.remove(); if (settingsExitRef.current === exit) settingsExitRef.current = null; };
      animation.onfinish = removeExit;
      animation.oncancel = removeExit;
    }
    settingsEnterRef.current?.cancel();
    settingsEnterRef.current = null;
    details.open = false;
    if (restoreFocus) details.querySelector("summary")?.focus();
  }, [clearSettingsExit]);
  useEffect(() => {
    if (settingsLayout !== "video") return;
    const dismissSettings = (event: PointerEvent) => {
      const settings = settingsRef.current;
      if (settings?.open && event.target instanceof Node && !settings.contains(event.target)) closeSettings();
    };
    // Canvas controls stop bubbling, so observe outside presses during capture.
    document.addEventListener("pointerdown", dismissSettings, true);
    return () => document.removeEventListener("pointerdown", dismissSettings, true);
  }, [settingsLayout, closeSettings]);
  useEffect(() => () => { settingsEnterRef.current?.cancel(); }, []);
  const closeOtherPopups = (element: HTMLDetailsElement) => {
    if (!element.open) return;
    element.closest('[data-compact-composer="true"]')?.querySelectorAll<HTMLDetailsElement>("details[data-composer-popup]").forEach(popup => {
      if (popup === element) return;
      if (settingsLayout === "video" && popup === settingsRef.current) closeSettings();
      else popup.open = false;
    });
    if (settingsLayout === "video" && element === settingsRef.current) {
      clearSettingsExit();
      settingsEnterRef.current?.cancel();
      const popup = element.querySelector<HTMLElement>('[data-settings-layout="video"]');
      if (popup && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        settingsEnterRef.current = popup.animate([
          { opacity: 0, transform: "translateY(8px) scale(.96)", clipPath: "inset(12% 0% 0% 8% round 12px)" },
          { opacity: 1, transform: "none", clipPath: "inset(0% 0% 0% 0% round 12px)" },
        ], { duration: 220, easing: "cubic-bezier(.16, 1, .3, 1)" });
      }
    }
  };
  const textLayout = settingsLayout === "text";
  const editorTools = <>
    <button type="button" className={styles.fontToggle} aria-label="放大提示词字体" aria-pressed={largePromptFont} title={largePromptFont ? "恢复原字号" : "提示词字体放大至 1.5 倍"} onClick={() => setLargePromptFont(value => !value)}>A<span aria-hidden="true">+</span></button>
    <button type="button" className={styles.expand} aria-label={`${expanded ? "收起" : "展开"}${kindLabel}提示词框`} aria-pressed={expanded} onClick={() => { resetHeight(); setExpanded(value => !value); }}>{expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
  </>;
  return <section ref={composerRef} className={`${styles.composer} nodrag nopan nowheel`} aria-label={`${kindLabel}节点创作设置`} data-compact-composer="true" data-composer-kind={settingsLayout} data-has-image-references={Boolean(imageOptions.length || textReferences.length)} data-expanded={expanded} data-large-prompt-font={largePromptFont} data-custom-size={Boolean(size?.height)} data-resizing={resizing} style={{ "--canvas-composer-width": size ? `${size.width}px` : undefined, "--canvas-composer-height": size?.height ? `${size.height}px` : undefined } as CSSProperties} onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    {(!textLayout || referenceCount > 0) && <div className={styles.topbar}>
      {!settingsLayout && <span className={styles.promptLabel}><PencilLine size={14} aria-hidden="true" />提示词</span>}
      {!textLayout && onAddReference && <button type="button" className={styles.reference} aria-label={settingsLayout === "video" ? "添加视频参考素材" : undefined} title={settingsLayout === "video" ? "添加图片或视频参考" : undefined} disabled={busy} onClick={onAddReference}><Plus size={settingsLayout === "video" ? 20 : 14} />{settingsLayout !== "video" && <>参考{referenceCount > 0 && <span>{referenceCount}</span>}</>}</button>}
      {referenceCount > 0 && <details className={styles.referenceDetails} data-composer-popup onToggle={event => closeOtherPopups(event.currentTarget)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}><summary><span>{(textReferences.length ? undefined : referenceLabel) ?? `已连接 ${referenceCount} 个参考`}</span><ChevronDown size={12} /></summary><div className={styles.referencePopup}><fieldset disabled={busy}>{references}</fieldset>
        {textReferences.map(ref => <details className={styles.linkedText} key={ref.id}><summary>{ref.name} · 文本</summary><p>{ref.text || "暂无正文"}</p></details>)}</div></details>}
      {!textLayout && editorTools}
    </div>}
    <CanvasReferenceStrip texts={textReferences} onPreviewText={onPreviewText} images={imageOptions} editTargetId={editTargetId} disabled={busy} onInsert={id => promptInputRef.current?.insertReference(id)} onReorder={onReorderReference} />
    <CanvasPromptInput ref={promptInputRef} prompt={prompt} mentions={imageMentions} references={imageReferences} disabled={busy} placeholder={placeholder} onChange={onPromptChange} onMention={(value, mentions) => onPromptMentionChange ? onPromptMentionChange(value, mentions) : onPromptChange(value)} onAddReference={onAddReference} />
    <div className={styles.toolbar}>
      {modeControl && <div className={styles.videoMode}>{modeControl}</div>}
      <div className={styles.model}>{modelControl}</div>
      <span className={styles.separator} aria-hidden="true" />
      <details ref={settingsRef} className={styles.settings} data-composer-popup onToggle={event => closeOtherPopups(event.currentTarget)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); closeSettings(true); } }}>
        <summary aria-label={`${kindLabel}设置`} title={settingsSummary || `${kindLabel}设置`} onClick={event => { if (settingsLayout === "video" && settingsRef.current?.open) { event.preventDefault(); closeSettings(true); } }}><CanvasSettingsRatioIcon ratio={settingsRatio} /><span>{settingsSummary || `${kindLabel}设置`}</span><ChevronDown size={12} /></summary>
        <div className={styles.settingsPopup} data-settings-layout={settingsLayout} role="group" aria-label={`${kindLabel}生成设置`}>{settingsLayout === "video" && <button type="button" className={styles.closeVideoSettings} aria-label="关闭视频设置" onClick={() => closeSettings(true)}><X size={14} /></button>}{settings}{extraSettings}{textLayout && <div className={styles.textEditorTools}>{editorTools}</div>}</div>
      </details>
      <div className={styles.actions}>{textLayout && onAddReference && <button type="button" aria-label="添加文本参考素材" title="添加图片或视频参考" disabled={busy} onClick={onAddReference}><Plus size={16} /></button>}{optimizeAction}{generateAction}</div>
    </div>
    {notice && <div className={styles.notice}>{notice}</div>}
    <button type="button" className={styles.resizeGrip} aria-label="调整提示词模块大小" title="拖动调整大小 · 双击恢复默认" {...gripProps} onDoubleClick={() => { reset(); setExpanded(false); }}>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M3 11 11 3M7 11l4-4M11 11h0" /></svg>
    </button>
  </section>;
}
