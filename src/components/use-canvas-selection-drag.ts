"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { type Node, type XYPosition } from "@xyflow/react";

type NodeMove = { id: string; position: XYPosition };
type SelectionPress = {
  pointerId: number;
  element: HTMLDivElement;
  start: XYPosition;
  latest: XYPosition;
  origins: NodeMove[];
  active: boolean;
};

// The selection outline is intentionally transparent to node controls. Handle
// its empty interior on the viewport instead of putting an overlay over nodes.
export function useCanvasSelectionDrag<N extends Node>({
  nodes, enabled, zoom, gutter, longPressMs, screenToFlowPosition, getNodesBounds, moveNodes, clearSelection,
}: {
  nodes: N[];
  enabled: boolean;
  zoom: number;
  gutter: number;
  longPressMs: number;
  screenToFlowPosition: (point: XYPosition) => XYPosition;
  getNodesBounds: (nodes: N[]) => XYPosition & { width: number; height: number };
  moveNodes: (updates: NodeMove[]) => void;
  clearSelection: () => void;
}) {
  const [phase, setPhase] = useState<"ready" | "pending" | "moving" | undefined>();
  const press = useRef<SelectionPress | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef<number | null>(null);
  const queued = useRef<NodeMove[] | null>(null);
  const suppressClick = useRef(false);

  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const flush = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const updates = queued.current;
    queued.current = null;
    if (updates) moveNodes(updates);
  };
  const queueMove = (state: SelectionPress) => {
    const start = screenToFlowPosition(state.start);
    const current = screenToFlowPosition(state.latest);
    queued.current = state.origins.map(node => ({
      id: node.id,
      position: { x: node.position.x + current.x - start.x, y: node.position.y + current.y - start.y },
    }));
    if (frame.current === null) frame.current = requestAnimationFrame(flush);
  };
  const insideSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled || !(event.target instanceof Element)) return false;
    // Node cards already drag their selected peers. Leave their clicks and
    // interactive controls to the card so a selected node can be singled out.
    const nodeElement = event.target.closest(".react-flow__node");
    if (nodeElement || !event.target.matches(".react-flow__pane, .react-flow__nodesselection-rect")) return false;
    if (event.target.matches(".react-flow__pane.draggable")) return false;
    const selected = nodes.filter(node => node.selected);
    if (selected.length < 2) return false;
    const bounds = getNodesBounds(selected);
    const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const padding = gutter / zoom;
    return point.x >= bounds.x - padding && point.x <= bounds.x + bounds.width + padding
      && point.y >= bounds.y - padding && point.y <= bounds.y + bounds.height + padding;
  };
  const finish = (event: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const state = press.current;
    if (!state || state.pointerId !== event.pointerId) return;
    press.current = null;
    clearTimer();
    flush();
    suppressClick.current = state.active;
    if (state.element.hasPointerCapture(state.pointerId)) state.element.releasePointerCapture(state.pointerId);
    setPhase(undefined);
    // A click within a selection must still reach the node or pane, so users
    // can select one node or clear the selection without switching modes.
    if (state.active) { event.preventDefault(); event.stopPropagation(); }
    else if (!cancelled) clearSelection();
  };

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    const state = press.current;
    if (state?.element.hasPointerCapture(state.pointerId)) state.element.releasePointerCapture(state.pointerId);
  }, []);

  return {
    "data-selection-drag": phase,
    onPointerDownCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      suppressClick.current = false;
      if (press.current || event.button !== 0 || !event.isPrimary || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !insideSelection(event)) return;
      const point = { x: event.clientX, y: event.clientY };
      const state: SelectionPress = {
        pointerId: event.pointerId, element: event.currentTarget, start: point, latest: point,
        origins: nodes.filter(node => node.selected).map(node => ({ id: node.id, position: { ...node.position } })),
        active: false,
      };
      press.current = state;
      setPhase("pending");
      timer.current = setTimeout(() => {
        timer.current = null;
        if (press.current !== state) return;
        if (!state.element.hasPointerCapture(state.pointerId)) state.element.setPointerCapture(state.pointerId);
        state.active = true;
        setPhase("moving");
      }, longPressMs);
      // Prevent the pane's mouse/touch handlers from starting a new box selection.
      event.preventDefault();
      event.stopPropagation();
    },
    onPointerMoveCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      const state = press.current;
      if (!state) { setPhase(insideSelection(event) ? "ready" : undefined); return; }
      if (state.pointerId !== event.pointerId) return;
      state.latest = { x: event.clientX, y: event.clientY };
      if (!state.active && Math.hypot(state.latest.x - state.start.x, state.latest.y - state.start.y) > 6) {
        clearTimer();
        state.active = true;
        if (!state.element.hasPointerCapture(state.pointerId)) state.element.setPointerCapture(state.pointerId);
        setPhase("moving");
      }
      if (state.active) queueMove(state);
      event.preventDefault();
      event.stopPropagation();
    },
    onPointerUpCapture: (event: ReactPointerEvent<HTMLDivElement>) => finish(event),
    onPointerCancelCapture: (event: ReactPointerEvent<HTMLDivElement>) => finish(event, true),
    onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => finish(event, true),
    onPointerLeave: () => { if (!press.current) setPhase(undefined); },
    onClickCapture: (event: React.MouseEvent<HTMLDivElement>) => {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
