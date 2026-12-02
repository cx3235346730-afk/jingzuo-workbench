"use client";

import { ArrowLeft, ArrowRight, FileText } from "lucide-react";
import { useRef } from "react";
import type { CanvasImageMentionOption } from "@/lib/canvas-image-mentions";
import type { CanvasTextReference } from "@/lib/canvas-models";
import styles from "./canvas-reference-strip.module.css";

export function CanvasReferenceStrip({ images, texts = [], onPreviewText, editTargetId, disabled, onInsert, onReorder }: {
  images: CanvasImageMentionOption[];
  texts?: CanvasTextReference[];
  onPreviewText?: (id: string) => void;
  editTargetId?: string;
  disabled: boolean;
  onInsert: (id: string) => void;
  onReorder?: (from: string, to: string) => void;
}) {
  const dragging = useRef<string | null>(null);
  if (!images.length && !texts.length) return null;
  return <div className={styles.strip} role="list" aria-label={texts.length ? "已连接的参考素材" : "参考图片排序"}>
    {texts.map(ref => <div role="listitem" className={styles.textItem} key={ref.id}>
      <button type="button" className={styles.textThumbnail} title={ref.name} aria-label={`查看文本参考 ${ref.name}`} disabled={!ref.text || !onPreviewText} onClick={() => onPreviewText?.(ref.id)}>
        <span className={styles.textTitle}><FileText size={12} aria-hidden="true" /><strong>{ref.name}</strong></span>
        <span className={styles.textExcerpt}>{ref.text.slice(0, 100) || "暂无正文"}</span>
      </button>
    </div>)}
    {images.map((image, index) => <div className={styles.item} role="listitem" key={image.id} draggable={Boolean(onReorder && !disabled)} onDragStart={event => { event.stopPropagation(); dragging.current = image.id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", image.id); }} onDragEnd={() => { dragging.current = null; }} onDragOver={event => { if (dragging.current && dragging.current !== image.id) event.preventDefault(); }} onDrop={event => { event.preventDefault(); event.stopPropagation(); if (dragging.current && dragging.current !== image.id) onReorder?.(dragging.current, image.id); dragging.current = null; }}>
      <button type="button" className={styles.thumbnail} disabled={disabled} title={`${image.name} · 点击引用${onReorder ? "，拖动调整顺序" : ""}`} aria-label={`在提示词中引用 ${image.token.slice(1)} ${image.name}`} onClick={() => onInsert(image.id)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- References can be uploaded data URLs. */}
        <img src={image.source} alt="" draggable={false} /><span>{image.token.replace("@图片", "")}</span>
        {editTargetId && <small className={styles.editRole}>{image.id === editTargetId ? "待修改图" : "参考图"}</small>}
      </button>
      {onReorder && images.length > 1 && <div className={styles.actions}>
        <button type="button" disabled={disabled || index === 0} aria-label={`左移参考图 ${image.name}`} onClick={() => onReorder(image.id, images[index - 1].id)}><ArrowLeft size={12} /></button>
        <button type="button" disabled={disabled || index === images.length - 1} aria-label={`右移参考图 ${image.name}`} onClick={() => onReorder(image.id, images[index + 1].id)}><ArrowRight size={12} /></button>
      </div>}
    </div>)}
  </div>;
}
