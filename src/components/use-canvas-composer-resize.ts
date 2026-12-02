"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { getCanvasComposerBounds, normalizeCanvasComposerSize, resizeCanvasComposer, type CanvasComposerBounds, type CanvasComposerSize } from "@/lib/canvas-composer-size";

type ResizeSession = { pointerId: number; x: number; y: number; width: number; height: number; bounds: CanvasComposerBounds; previous?: CanvasComposerSize };

export function useCanvasComposerResize(initialSize?: CanvasComposerSize, onSizeChange?: (size?: CanvasComposerSize) => void) {
  const composerRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState(() => normalizeCanvasComposerSize(initialSize));
  const [resizing, setResizing] = useState(false);
  const sizeRef = useRef(size);
  const sessionRef = useRef<ResizeSession | null>(null);
  const update = (next?: CanvasComposerSize) => { sizeRef.current = next; setSize(next); };
  const measure = () => {
    const composer = composerRef.current;
    if (!composer) return;
    const rect = composer.getBoundingClientRect();
    const viewTools = document.querySelector('[role="toolbar"][aria-label="画布视图工具"]');
    const bottom = Math.min(window.innerHeight, viewTools?.getBoundingClientRect().top ?? window.innerHeight);
    return { rect, bounds: getCanvasComposerBounds(rect, { width: window.innerWidth, height: bottom }, composer.querySelector("textarea")?.getBoundingClientRect().height ?? 80) };
  };
  const finish = (event: PointerEvent<HTMLButtonElement>, cancel = false) => {
    const session = sessionRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    sessionRef.current = null;
    setResizing(false);
    if (cancel) update(session.previous);
    else onSizeChange?.(sizeRef.current);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const reset = () => { update(); onSizeChange?.(undefined); };
  return {
    composerRef, size, resizing, reset,
    resetHeight: () => { const next = sizeRef.current ? { width: sizeRef.current.width } : undefined; update(next); onSizeChange?.(next); },
    gripProps: {
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const measured = measure();
        if (!measured) return;
        event.preventDefault(); event.stopPropagation();
        event.currentTarget.focus({ preventScroll: true });
        sessionRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: measured.rect.width, height: measured.rect.height, bounds: measured.bounds, previous: sizeRef.current };
        event.currentTarget.setPointerCapture(event.pointerId);
        setResizing(true);
      },
      onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
        const session = sessionRef.current;
        if (!session || session.pointerId !== event.pointerId) return;
        event.preventDefault(); event.stopPropagation();
        update(resizeCanvasComposer(session, { x: event.clientX - session.x, y: event.clientY - session.y }, session.bounds));
      },
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => finish(event),
      onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => finish(event, true),
      onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => finish(event),
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === "Escape" && sessionRef.current) {
          event.preventDefault();
          const session = sessionRef.current;
          sessionRef.current = null; setResizing(false); update(session.previous);
          if (event.currentTarget.hasPointerCapture(session.pointerId)) event.currentTarget.releasePointerCapture(session.pointerId);
          return;
        }
        if (event.key === "Home") { event.preventDefault(); reset(); return; }
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const measured = measure();
        if (!measured) return;
        const step = event.shiftKey ? 48 : 16;
        const next = resizeCanvasComposer(measured.rect, { x: event.key === "ArrowLeft" ? -step / 2 : event.key === "ArrowRight" ? step / 2 : 0, y: event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0 }, measured.bounds);
        update(next); onSizeChange?.(next);
      },
    },
  };
}
