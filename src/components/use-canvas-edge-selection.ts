"use client";

import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { useStoreApi, type Edge, type Node } from "@xyflow/react";
import { canvasBoundsMayIntersectSelection, canvasLineIntersectsSelection, type CanvasPoint, type CanvasSelectionRect } from "@/lib/canvas-edge-selection";

export function useCanvasEdgeSelection<N extends Node, E extends Edge>({ viewportRef, setEdges }: {
  viewportRef: RefObject<HTMLDivElement | null>;
  setEdges: Dispatch<SetStateAction<E[]>>;
}) {
  const store = useStoreApi<N, E>();

  useEffect(() => {
    let frame: number | null = null;
    let pending: CanvasSelectionRect | null = null;
    let cache = new WeakMap<SVGPathElement, { d: string | null; bounds: CanvasSelectionRect | null; points?: CanvasPoint[] }>();
    const updateSelection = () => {
      frame = null;
      const element = viewportRef.current;
      const rect = pending;
      pending = null;
      if (!element || !rect || (rect.width === 0 && rect.height === 0)) return;
      const viewport = element.getBoundingClientRect();
      const screenRect = { ...rect, x: rect.x + viewport.left, y: rect.y + viewport.top };
      const selected = new Set<string>();
      for (const path of element.querySelectorAll<SVGPathElement>(".react-flow__edge-path")) {
        const id = path.closest(".react-flow__edge")?.getAttribute("data-id");
        const matrix = path.getScreenCTM();
        if (!id || !matrix) continue;
        const d = path.getAttribute("d");
        let sampled = cache.get(path);
        if (!sampled || sampled.d !== d) {
          let bounds: CanvasSelectionRect | null = null;
          try { const box = path.getBBox(); bounds = { x: box.x, y: box.y, width: box.width, height: box.height }; } catch { /* Fall back to testing the curve directly. */ }
          sampled = { d, bounds };
          cache.set(path, sampled);
        }
        if (sampled.bounds && !canvasBoundsMayIntersectSelection(sampled.bounds, matrix, screenRect)) continue;
        if (!sampled.points) {
          const length = path.getTotalLength();
          const steps = Math.max(1, Math.min(4096, Math.ceil(length * Math.hypot(matrix.a, matrix.b) / 2)));
          sampled.points = Array.from({ length: steps + 1 }, (_, index) => {
            const point = path.getPointAtLength(length * index / steps);
            return { x: point.x, y: point.y };
          });
        }
        if (canvasLineIntersectsSelection(sampled.points, screenRect, 3, matrix)) selected.add(id);
      }
      setEdges(current => {
        let changed = false;
        const next = current.map(edge => {
          const active = edge.selectable !== false && selected.has(edge.id);
          if (Boolean(edge.selected) === active) return edge;
          changed = true;
          return { ...edge, selected: active };
        });
        return changed ? next : current;
      });
    };
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.userSelectionRect && state.userSelectionRect !== previous.userSelectionRect) {
        if (!previous.userSelectionRect) cache = new WeakMap();
        pending = state.userSelectionRect;
        if (frame === null) frame = requestAnimationFrame(updateSelection);
      } else if (!state.userSelectionRect && previous.userSelectionRect && pending) {
        if (frame !== null) cancelAnimationFrame(frame);
        updateSelection();
      }
    });
    return () => { unsubscribe(); if (frame !== null) cancelAnimationFrame(frame); };
  }, [store, viewportRef, setEdges]);

  // React Flow otherwise selects every incident edge of a boxed node, even
  // when the reference curve lies entirely outside the selection rectangle.
  return () => Boolean(store.getState().userSelectionRect);
}
