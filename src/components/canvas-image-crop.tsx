"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./canvas-image-crop.module.css";

type Box = { x: number; y: number; w: number; h: number };

export function CanvasImageCrop({ source, onClose, onApply }: { source: string; onClose: () => void; onApply: (source: string, width: number, height: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 1, h: 1 });
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  const point = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) };
  };
  const crop = () => {
    const image = img.current;
    if (!image || box.w <= 0 || box.h <= 0) return;
    try {
      const x = Math.floor(box.x * image.naturalWidth), y = Math.floor(box.y * image.naturalHeight);
      const width = Math.min(image.naturalWidth - x, Math.max(1, Math.round(box.w * image.naturalWidth)));
      const height = Math.min(image.naturalHeight - y, Math.max(1, Math.round(box.h * image.naturalHeight)));
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error();
      context.drawImage(image, x, y, width, height, 0, 0, width, height);
      onApply(canvas.toDataURL("image/png"), width, height);
    } catch { setError("无法读取图片，请先下载并上传图片后重试。"); }
  };
  return <dialog ref={dialog} className={styles.dialog} aria-label="裁剪图片" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><strong>裁剪图片</strong><button type="button" onClick={onClose} aria-label="关闭裁剪">×</button></header>
    <div className={styles.stage}><div className={styles.image} onPointerDown={event => { if (event.button !== 0) return; start.current = point(event); event.currentTarget.setPointerCapture(event.pointerId); setBox({ ...start.current, w: 0, h: 0 }); }} onPointerMove={event => {
      if (!start.current) return;
      const p = point(event), a = start.current;
      setBox({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(a.x - p.x), h: Math.abs(a.y - p.y) });
    }} onPointerUp={event => { start.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { start.current = null; }}>
      {/* The displayed image keeps its original aspect ratio so pointer coordinates map directly to pixels. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src={source} alt="待裁剪图片" draggable={false} />
      <div className={styles.selection} style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
    </div></div>
    <footer><span role="status">{error || "在图片上拖动鼠标选择裁剪范围"}</span><button type="button" onClick={onClose}>取消</button><button type="button" disabled={!box.w || !box.h} onClick={crop}>完成裁剪</button></footer>
  </dialog>;
}
