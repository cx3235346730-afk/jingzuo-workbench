"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Brush, Eraser, Minus, Plus, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { isCanvasEraseSelection, maxErasePixels, maxReplacementTextLength, type CanvasEraseSelection, type ErasePoint, type EraseStroke } from "@/lib/canvas-image-erase";
import type { CanvasImageReference } from "@/lib/canvas-node-interactions";
import styles from "./canvas-image-erase-editor.module.css";

export function CanvasImageEraseEditor({ image, initial, onClose, onApply }: {
  image: CanvasImageReference;
  initial?: CanvasEraseSelection;
  onClose: () => void;
  onApply: (selection: CanvasEraseSelection) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drawing = useRef<{ pointer: number; stroke: EraseStroke } | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [strokes, setStrokes] = useState<EraseStroke[]>(initial?.strokes ?? []);
  const [replacementText, setReplacementText] = useState(initial?.replacementText ?? "");
  const replacement = replacementText.trim();
  const [draft, setDraft] = useState<EraseStroke | null>(null);
  const [brush, setBrush] = useState(36);
  const [zoom, setZoom] = useState(1);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [cursor, setCursor] = useState<{ point: ErasePoint; radius: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    const source = new window.Image();
    source.onload = () => {
      const width = source.naturalWidth, height = source.naturalHeight;
      if (!width || !height || width * height > maxErasePixels) setError("图片尺寸超出涂抹编辑范围。");
      else if (initial && (initial.width !== width || initial.height !== height)) setError("原图尺寸已变化，请从原图重新打开工具。");
      else setSize({ width, height });
    };
    source.onerror = () => setError("原图加载失败，请重新打开图片后再试。");
    source.src = image.source;
    return () => { source.onload = null; source.onerror = null; modal?.close(); };
  }, [image.source, initial]);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setStageSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = size && stageSize.width && stageSize.height
    ? Math.min(Math.max(1, stageSize.width - 24) / size.width, Math.max(1, stageSize.height - 24) / size.height)
    : 0;
  function changeZoom(next: number) {
    if (drawing.current) return;
    const value = Math.max(.5, Math.min(4, Math.round(next * 100) / 100));
    const element = stage.current;
    if (!element || value === zoom) return;
    const centerX = (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth;
    const centerY = (element.scrollTop + element.clientHeight / 2) / element.scrollHeight;
    setCursor(null);
    setZoom(value);
    requestAnimationFrame(() => {
      element.scrollLeft = centerX * element.scrollWidth - element.clientWidth / 2;
      element.scrollTop = centerY * element.scrollHeight - element.clientHeight / 2;
    });
  }

  function position(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix || !size) return;
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const inside = local.x >= 0 && local.y >= 0 && local.x <= size.width && local.y <= size.height;
    const point: ErasePoint = [Math.min(size.width, Math.max(0, local.x)), Math.min(size.height, Math.max(0, local.y))];
    const diameter = Math.min(2 * Math.max(size.width, size.height), brush / Math.hypot(matrix.a, matrix.b));
    return { point, inside, diameter };
  }
  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drawing.current) return;
    const here = position(event);
    if (!here?.inside) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const stroke = { diameter: here.diameter, points: [here.point] };
    drawing.current = { pointer: event.pointerId, stroke };
    setDraft(stroke); setError(""); setCursor({ point: here.point, radius: here.diameter / 2 });
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const here = position(event);
    if (!here || drawing.current && drawing.current.pointer !== event.pointerId) return;
    setCursor(here.inside ? { point: here.point, radius: here.diameter / 2 } : null);
    const active = drawing.current;
    if (!active) return;
    const last = active.stroke.points.at(-1)!;
    if (!here.inside) {
      if (last[0] !== here.point[0] || last[1] !== here.point[1]) active.stroke.points.push(here.point);
      finish(event);
      return;
    }
    if (Math.hypot(here.point[0] - last[0], here.point[1] - last[1]) < active.stroke.diameter / 30) return;
    active.stroke.points.push(here.point);
    setDraft({ ...active.stroke });
  }
  function finish(event: PointerEvent<SVGSVGElement>) {
    const active = drawing.current;
    if (!active || active.pointer !== event.pointerId) return;
    const here = position(event);
    const last = active.stroke.points.at(-1)!;
    if (event.type === "pointerup" && here && (last[0] !== here.point[0] || last[1] !== here.point[1])) active.stroke.points.push(here.point);
    drawing.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setStrokes(previous => [...previous, active.stroke]); setDraft(null);
  }
  const undo = () => { if (!drawing.current) { setStrokes(previous => previous.slice(0, -1)); setError(""); } };
  const apply = () => {
    const selection = size && { ...size, strokes, ...(replacement && { replacementText: replacement }) };
    if (!isCanvasEraseSelection(selection)) { setError("选区过于复杂，请撤销部分笔迹或清空重画。"); return; }
    onApply(selection);
  };

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="canvas-erase-title"
    style={{ "--erase-image-ratio": size ? size.width / size.height : 1 } as CSSProperties}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => {
      event.stopPropagation();
      if (!(event.target instanceof HTMLTextAreaElement) && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); }
    }}>
    <header className={styles.header}><h2 id="canvas-erase-title"><Eraser size={19} />涂抹消除</h2><button type="button" aria-label="关闭涂抹消除" onClick={onClose}><X size={18} /></button></header>
    <div className={styles.content}>
    <div ref={stage} className={styles.stage}>
      {size && fit ? <svg className={styles.drawing} aria-label="涂抹选区" viewBox={`0 0 ${size.width} ${size.height}`} style={{ width: size.width * fit * zoom, height: size.height * fit * zoom }}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onPointerLeave={() => setCursor(null)}>
        <image href={image.source} width={size.width} height={size.height} />
        <g opacity=".58" fill="#9675ff" stroke="#9675ff" pointerEvents="none" clipPath="url(#erase-image-bounds)">
          <defs><clipPath id="erase-image-bounds"><rect width={size.width} height={size.height} /></clipPath></defs>
          {(draft ? [...strokes, draft] : strokes).map(({ diameter, points }, index) => points.length === 1
            ? <circle key={index} cx={points[0][0]} cy={points[0][1]} r={diameter / 2} stroke="none" />
            : <polyline key={index} points={points.join(" ")} fill="none" strokeWidth={diameter} strokeLinecap="round" strokeLinejoin="round" />)}
        </g>
        {cursor && <circle cx={cursor.point[0]} cy={cursor.point[1]} r={cursor.radius} className={styles.cursor} vectorEffect="non-scaling-stroke" />}
      </svg> : <span role="status">{error || "正在加载原图…"}</span>}
    </div>
    <aside className={styles.tools} aria-label="涂抹消除工具">
      <div className={styles.toolGroup}>
        <h3><Brush size={16} />画笔</h3>
        <label className={styles.brushLabel} htmlFor="canvas-erase-brush">笔刷大小 <output>{brush} px</output></label>
        <input id="canvas-erase-brush" type="range" min={4} max={120} value={brush} onChange={event => setBrush(Number(event.target.value))} />
        <div className={styles.actions}>
          <button type="button" disabled={!strokes.length || !!draft} onClick={undo}><Undo2 size={15} />撤销</button>
          <button type="button" disabled={!strokes.length || !!draft} onClick={() => { setStrokes([]); setError(""); }}><Trash2 size={15} />清空</button>
        </div>
      </div>
      <div className={styles.toolGroup}>
        <h3>查看大小</h3>
        <div className={styles.zoomControls}>
          <button type="button" aria-label="缩小图片" disabled={zoom <= .5 || !!draft} onClick={() => changeZoom(zoom - .25)}><Minus size={16} /></button>
          <button type="button" className={styles.zoomValue} title="恢复适应窗口" disabled={!!draft} onClick={() => changeZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" aria-label="放大图片" disabled={zoom >= 4 || !!draft} onClick={() => changeZoom(zoom + .25)}><Plus size={16} /></button>
        </div>
        <p>放大后可滚动查看图片细节。</p>
      </div>
      <div className={styles.submit}>
        {strokes.length > 0 || replacementText ? <div className={styles.replacement}>
          <label htmlFor="canvas-erase-replacement">修改内容 <span>选填</span></label>
          <textarea id="canvas-erase-replacement" rows={3} maxLength={maxReplacementTextLength} value={replacementText}
            placeholder="例如，把涂抹的杯子改成蓝色陶瓷杯" aria-describedby="canvas-erase-hint" onChange={event => setReplacementText(event.target.value)} />
        </div> : null}
        <p id="canvas-erase-hint" aria-live="polite">{error && size ? error : strokes.length
          ? replacement ? "笔迹用于指认目标，AI 会按描述自然衔接轮廓和光影。" : "留空会消除涂抹的内容，并补全背景。"
          : "在想修改的对象上涂一笔，再选择消除或填写修改内容。"}</p>
        <button type="button" className={styles.apply} disabled={!size || !strokes.length || !!draft} onClick={apply}><Sparkles size={16} />{replacement ? "AI 修改" : "AI 消除"}</button>
      </div>
    </aside>
    </div>
  </dialog>;
}
