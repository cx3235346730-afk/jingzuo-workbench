import type { Edge } from "@xyflow/react";

export const VIDEO_FRAME_HANDLE = "frame-origin";

export function isCanvasInputEdge(edge: { source: string; targetHandle?: string | null }) {
  return edge.targetHandle !== VIDEO_FRAME_HANDLE;
}

export function videoFrameEdge(videoId: string, frameId: string): Edge {
  return { id: `edge-frame-${frameId}`, source: videoId, target: frameId, targetHandle: VIDEO_FRAME_HANDLE, animated: true };
}

type FrameNode = {
  id: string;
  data: { kind: string; title: string; fileName?: string; mimeType?: string; isVideoFrame?: boolean };
};

/** Older captures only recorded the source title and timestamp. Link unambiguous matches once. */
export function restoreCanvasFrameReferences<N extends FrameNode>(nodes: N[], edges: Edge[]) {
  const videos = nodes.filter(({ data }) => data.kind === "video" || data.kind === "video-clip" || (data.kind === "media" && data.mimeType?.startsWith("video/")));
  const targets = new Set(edges.map(edge => edge.target));
  const restored = [...edges];
  const frames = nodes.map(node => {
    const { data } = node;
    if (data.isVideoFrame || data.kind !== "media" || data.mimeType !== "image/png" || !node.id.startsWith("frame-")) return node;
    const stamp = /^frame-(\d+\.\d{2})\.png$/.exec(data.fileName ?? "")?.[1];
    if (!stamp) return node;
    const matches = videos.filter(video => data.title === `${video.data.title} · ${stamp}s` || (video.data.fileName && data.title === `${video.data.fileName} · ${stamp}s`));
    if (matches.length === 1 && !targets.has(node.id)) restored.push(videoFrameEdge(matches[0].id, node.id));
    return { ...node, data: { ...data, isVideoFrame: true } };
  });
  return { nodes: frames, edges: restored };
}
