import type { Edge, Node } from "@xyflow/react";
import { findCanvasInsertionPosition } from "./canvas-layout";
import { copyCanvasNodeData } from "./canvas-node-interactions";
import { findCanvasPastePlacement, type CanvasPasteBounds } from "./canvas-paste-layout";
import type { CanvasImageMention } from "./canvas-image-mentions";

type ClipboardData = Record<string, unknown> & {
  kind: string;
  title: string;
  memberIds?: string[];
  referenceOrder?: string[];
  excludedReferences?: string[];
  promptImageMentions?: CanvasImageMention[];
  effectSource?: { nodeId: string };
  eraseSelection?: unknown;
  clips?: Array<{ id: string; sourceNodeId: string }>;
};

export type CanvasClipboard<N extends Node<ClipboardData>, E extends Edge> = {
  nodes: N[];
  edges: E[];
  selectedIds: string[];
};

// Shared by canvases in the current browser tab; no system clipboard permission
// or localStorage quota is needed for nodes containing large uploaded media.
export const canvasClipboardType = "application/x-jingzuo-canvas";
let sharedClipboard: { sourceCanvasId: string; snapshot: CanvasClipboard<Node<ClipboardData>, Edge>; token: string } | null = null;

export function rememberCanvasClipboard<N extends Node<ClipboardData>, E extends Edge>(sourceCanvasId: string, snapshot: CanvasClipboard<N, E>) {
  const token = Math.random().toString(36).slice(2);
  sharedClipboard = { sourceCanvasId, snapshot, token };
  return token;
}

export function getSharedCanvasClipboard<N extends Node<ClipboardData>, E extends Edge>() {
  return sharedClipboard as { sourceCanvasId: string; snapshot: CanvasClipboard<N, E>; token: string } | null;
}

/** Snapshot selected nodes and group members, including their incoming references. */
export function captureCanvasClipboard<N extends Node<ClipboardData>, E extends Edge>(nodes: N[], edges: E[], selectedIds: string[]): CanvasClipboard<N, E> | null {
  const ids = new Set(selectedIds);
  const pending = [...ids];
  while (pending.length) {
    const nextId = pending.pop();
    const node = nodes.find(item => item.id === nextId);
    if (node?.data.kind !== "group") continue;
    for (const id of node.data.memberIds ?? []) {
      if (!ids.has(id)) { ids.add(id); pending.push(id); }
    }
  }
  const selected = nodes.filter(node => ids.has(node.id));
  if (!selected.length) return null;
  return structuredClone({ nodes: selected, edges: edges.filter(edge => ids.has(edge.target)), selectedIds });
}

/** Paste an independent graph, keeping its layout and remapping all local references. */
export function pasteCanvasClipboard<N extends Node<ClipboardData>, E extends Edge>(clipboard: CanvasClipboard<N, E>, existing: N[], createId: (kind: string) => string, origin?: { x: number; y: number }, viewport?: CanvasPasteBounds, previous?: CanvasPasteBounds, preserveExternalReferences = true) {
  const snapshot = structuredClone(clipboard);
  const ids = new Map(snapshot.nodes.map(node => [node.id, createId(node.data.kind)]));
  const remap = (id: string) => ids.get(id) ?? id;
  const existingIds = new Set(existing.map(node => node.id));
  const canReference = (id: string) => ids.has(id) || (preserveExternalReferences && existingIds.has(id));
  const left = Math.min(...snapshot.nodes.map(node => node.position.x));
  const top = Math.min(...snapshot.nodes.map(node => node.position.y));
  const sizeOf = (node: N) => ({ width: node.measured?.width ?? node.width ?? 320, height: node.measured?.height ?? node.height ?? 216 });
  const size = {
    width: Math.max(...snapshot.nodes.map(node => node.position.x + sizeOf(node).width)) - left,
    height: Math.max(...snapshot.nodes.map(node => node.position.y + sizeOf(node).height)) - top,
  };
  const start = origin ?? { x: left + 64, y: top + 64 };
  const occupied = existing.filter(node => node.data.kind !== "group").map(node => ({ ...node.position, ...sizeOf(node) }));
  const placement = viewport
    ? findCanvasPastePlacement(viewport, occupied, size, origin, previous)
    : { position: findCanvasInsertionPosition({ x: start.x + 160, y: start.y + 100 }, occupied, size), viewport: undefined };
  const { position } = placement;
  const nodes = snapshot.nodes.map(node => {
    const data = copyCanvasNodeData(node.data);
    if (data.memberIds) data.memberIds = data.memberIds.filter(id => ids.has(id)).map(remap);
    if (data.referenceOrder) data.referenceOrder = data.referenceOrder.filter(canReference).map(remap);
    if (data.excludedReferences) data.excludedReferences = data.excludedReferences.filter(canReference).map(remap);
    if (data.promptImageMentions) data.promptImageMentions = data.promptImageMentions.map(mention => ({ ...mention, referenceId: canReference(mention.referenceId) ? remap(mention.referenceId) : `missing:${mention.referenceId}` }));
    if (data.effectSource) {
      if (canReference(data.effectSource.nodeId)) data.effectSource.nodeId = remap(data.effectSource.nodeId);
      else if (data.eraseSelection) data.effectSource.nodeId = remap(node.id);
      else data.effectSource = undefined;
    }
    if (data.clips) data.clips = data.clips.filter(clip => canReference(clip.sourceNodeId)).map(clip => ({ ...clip, id: createId("clip"), sourceNodeId: remap(clip.sourceNodeId) }));
    return {
      ...node,
      id: ids.get(node.id)!,
      position: { x: node.position.x - left + position.x, y: node.position.y - top + position.y },
      selected: snapshot.selectedIds.includes(node.id),
      dragging: false,
      data,
    };
  });
  const edges = snapshot.edges.filter(edge => canReference(edge.source)).map(edge => ({
    ...edge, id: createId("edge"), source: remap(edge.source), target: remap(edge.target), selected: false,
  }));
  return { nodes, edges, selectedIds: snapshot.selectedIds.filter(id => ids.has(id)).map(remap), viewport: placement.viewport };
}

export async function copyCanvasImage(source: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("当前浏览器无法复制图片，请下载图片后使用。");
  const png = (async () => {
    const response = await fetch(source);
    if (!response.ok) throw new Error("图片读取失败，请稍后重试。");
    const blob = await response.blob();
    if (blob.type === "image/png") return blob;
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("无法读取图片内容。");
      context.drawImage(bitmap, 0, 0);
      return await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("无法转换图片。")), "image/png"));
    } finally { bitmap.close(); }
  })();
  // Start the clipboard write during the user's click, before image loading finishes.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}
