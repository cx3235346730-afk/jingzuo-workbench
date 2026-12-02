import type { Edge } from "@xyflow/react";
import { canvasVideoTargetHandle } from "./canvas-video-reference";

type CanvasEdgeNode = { id: string; data: { kind: string; mimeType?: string } };
type CanvasEdgeArrival = { point: { x: number; y: number }; end: "source" | "target" };
type ProjectionEntry = {
  source: Edge;
  displayed: Edge;
  arrival: CanvasEdgeArrival | null | undefined;
  recent: boolean;
  targetsVideo: boolean;
  targetHandle: string | null | undefined;
  opacity: number;
};

/** Reuse unchanged edge objects while nodes move, so React Flow can skip them. */
export class CanvasEdgeProjection {
  private entries = new Map<string, ProjectionEntry>();
  private previous: Edge[] = [];

  project(nodes: readonly CanvasEdgeNode[], edges: readonly Edge[], arrivals: ReadonlyMap<string, CanvasEdgeArrival | null>, selectedIds: readonly string[]) {
    const byId = new Map(nodes.map(node => [node.id, node]));
    const nextEntries = new Map<string, ProjectionEntry>();
    const displayed = edges.map(edge => {
      const arrival = arrivals.get(edge.id);
      const recent = arrivals.has(edge.id);
      const targetsVideo = byId.get(edge.target)?.data.kind === "video";
      const targetHandle = targetsVideo ? canvasVideoTargetHandle(byId.get(edge.source)?.data) ?? null : undefined;
      const opacity = !edge.selected && selectedIds.length === 1 && edge.source !== selectedIds[0] && edge.target !== selectedIds[0] ? .28 : 1;
      const cached = this.entries.get(edge.id);
      if (cached && cached.source === edge && cached.arrival === arrival && cached.recent === recent && cached.targetsVideo === targetsVideo && cached.targetHandle === targetHandle && cached.opacity === opacity) {
        nextEntries.set(edge.id, cached);
        return cached.displayed;
      }
      const projected: Edge = {
        ...edge,
        markerEnd: undefined,
        ...(recent ? { className: [edge.className, "qyh-edge-created"].filter(Boolean).join(" ") } : {}),
        ...(arrival ? { data: { ...edge.data, canvasArrival: arrival } } : {}),
        ...(targetsVideo ? { type: "canvasVideoInput", targetHandle } : arrival ? { type: "canvasArrival" } : {}),
        style: { ...edge.style, opacity },
      };
      nextEntries.set(edge.id, { source: edge, displayed: projected, arrival, recent, targetsVideo, targetHandle, opacity });
      return projected;
    });
    this.entries = nextEntries;
    if (displayed.length === this.previous.length && displayed.every((edge, index) => edge === this.previous[index])) return this.previous;
    this.previous = displayed;
    return displayed;
  }
}
