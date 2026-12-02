import { isCanvasInputEdge } from "./canvas-frame-reference";
import type { CanvasReference } from "./canvas-models";

export type CanvasLinkNode = {
  id: string;
  data: ImageReferenceNode["data"] & { videoUrl?: string; videoReference?: { source: string }; audioUrls?: string[] };
};

export type CanvasPreviewItem = { type: "image" | "video" | "audio" | "text"; source: string; title: string };

export function getCanvasImageIndex(index: number | undefined, count: number) {
  return Math.min(Math.max(0, Number.isFinite(index) ? Math.trunc(index ?? 0) : 0), Math.max(0, count - 1));
}

export function getCanvasSelectedVideoSource(data: { kind: string; mimeType?: string; source?: string; videoUrls?: string[]; videoUrl?: string; activeImageIndex?: number; videoReference?: { source: string } }) {
  if (data.kind === "media") return data.mimeType?.startsWith("video/") ? data.source : undefined;
  if (data.kind !== "video" && data.kind !== "video-clip") return undefined;
  const index = getCanvasImageIndex(data.activeImageIndex, data.videoUrls?.length ?? 0);
  return data.videoUrls?.[index] || data.videoUrl || (data.kind === "video" ? data.videoReference?.source : undefined);
}

export type CanvasImageReference = { name: string; mimeType: string; source: string };
type ImageReferenceNode = {
  id: string;
  data: { kind: string; title?: string; source?: string; fileName?: string; mimeType?: string; imageUrls?: string[]; activeImageIndex?: number };
};

export function getCanvasSelectedImage(data: ImageReferenceNode["data"]): CanvasImageReference | undefined {
  if (data.kind === "media" && data.source && data.mimeType?.startsWith("image/")) {
    return { name: data.fileName || data.title || "上传图片", mimeType: data.mimeType, source: data.source };
  }
  if (data.kind === "image" && data.imageUrls?.length) {
    const index = getCanvasImageIndex(data.activeImageIndex, data.imageUrls.length);
    return { name: `${data.title || "生成图片"}-${index + 1}.png`, mimeType: "image/png", source: data.imageUrls[index] };
  }
  return undefined;
}

export function getCanvasInputNodes<N extends { id: string }>(target: string, nodes: N[], edges: Array<{ source: string; target: string; targetHandle?: string | null }>) {
  const ids = new Set(edges.filter(edge => edge.target === target && isCanvasInputEdge(edge)).map(edge => edge.source));
  return Array.from(ids, id => nodes.find(node => node.id === id)).filter((node): node is N => Boolean(node));
}

export type CanvasEditReference = CanvasReference & { role: "edit-reference" | "edit-target" };

export function getCanvasMediaEditReferences(nodeId: string, data: { source?: string; mimeType?: string; fileName?: string; title?: string }, inputs: ImageReferenceNode[]): CanvasEditReference[] {
  if (!data.source) return [];
  const references: CanvasEditReference[] = [];
  for (const input of inputs) {
    const image = getCanvasSelectedImage(input.data);
    if (image) references.push({ ...image, id: input.id, role: "edit-reference" });
  }
  references.push({ id: nodeId, name: data.fileName || data.title || "上传图片", source: data.source, mimeType: data.mimeType || "image/png", role: "edit-target" });
  return references;
}

export function resolveCanvasEffectReference(
  targetId: string,
  pinned: (CanvasImageReference & { nodeId: string }) | undefined,
  nodes: ImageReferenceNode[],
  edges: Array<{ source: string; target: string }>,
): (CanvasImageReference & { nodeId: string }) | undefined {
  const connected = edges.filter(edge => edge.target === targetId).map(edge => nodes.find(node => node.id === edge.source)).filter((node): node is ImageReferenceNode => Boolean(node));
  const original = pinned && connected.find(node => node.id === pinned.nodeId);
  if (original && (original.data.source === pinned.source || original.data.imageUrls?.includes(pinned.source))) return pinned;
  for (const node of connected) {
    const reference = getCanvasSelectedImage(node.data);
    if (reference) return { ...reference, nodeId: node.id };
  }
  return undefined;
}

// Older text nodes could store the user's writing only in the prompt field.
export function canvasTextContent(data: { text?: string; prompt?: string; jobId?: string }) {
  if (data.text === "" && data.jobId) return "";
  return data.text || data.prompt || "";
}

export function getCanvasNodePreviewItems(data: {
  kind: string;
  title: string;
  jobId?: string;
  source?: string;
  mimeType?: string;
  fileName?: string;
  imageUrls?: string[];
  imageLabels?: string[];
  videoUrl?: string;
  videoUrls?: string[];
  videoReference?: { source: string; name: string };
  audioUrls?: string[];
  rows?: unknown[];
  text?: string;
  analysis?: string;
  prompt?: string;
}): CanvasPreviewItem[] {
  if (data.kind === "media" && data.source) return [{ type: data.mimeType?.startsWith("video/") ? "video" : data.mimeType?.startsWith("audio/") ? "audio" : "image", source: data.source, title: data.fileName || data.title }];
  if (data.kind === "image" && data.imageUrls?.length) return data.imageUrls.map((source, index) => ({ type: "image", source, title: `${data.title}${data.imageLabels?.[index] ? ` · ${data.imageLabels[index]}` : data.imageUrls!.length > 1 ? ` · ${index + 1}` : ""}` }));
  if ((data.kind === "video" || data.kind === "video-clip") && data.videoUrl) return (data.videoUrls?.length ? data.videoUrls : [data.videoUrl]).map((source, index) => ({ type: "video", source, title: `${data.title}${index ? ` · ${index + 1}` : ""}` }));
  if (data.kind === "video" && data.videoReference?.source) return [{ type: "video", source: data.videoReference.source, title: data.videoReference.name }];
  if (data.kind === "audio" && data.audioUrls?.length) return data.audioUrls.map((source, index) => ({ type: "audio", source, title: `${data.title}${index ? ` · ${index + 1}` : ""}` }));
  if (data.rows?.length) return [{ type: "text", source: JSON.stringify(data.rows, null, 2), title: `${data.title} · 分镜表` }];
  const source = data.kind === "text" ? canvasTextContent(data) : data.text || data.analysis || data.prompt;
  return source ? [{ type: "text", source, title: data.title }] : [];
}

export function getCanvasConnectionError(
  source: string | null,
  target: string | null,
  nodes: CanvasLinkNode[],
  edges: Array<{ source: string; target: string }>,
) {
  if (!source || !target) return "请连接两个节点。";
  if (source === target) return "不能连接节点自身。";
  const from = nodes.find(node => node.id === source);
  const to = nodes.find(node => node.id === target);
  if (!from || !to) return "连接的节点不存在。";
  if (to.data.kind === "group" || from.data.kind === "group") return "请连接分组内的具体节点。";
  if (to.data.kind === "media" && !(getCanvasSelectedImage(to.data) && (from.data.kind === "text" || getCanvasSelectedImage(from.data)))) return "图片素材可连接文本或有画面的图片参考。";
  if ((from.data.kind === "video" || from.data.kind === "video-clip") && !from.data.videoUrl && !from.data.videoReference?.source) return "视频完成或添加参考视频后才能连接下游。";
  if (from.data.kind === "audio" && !from.data.audioUrls?.length) return "音频完成后才能作为下游参考。";
  if (edges.some(edge => edge.source === source && edge.target === target && isCanvasInputEdge(edge))) return "这两个节点已经连接。";
  const visited = new Set<string>();
  const pending = [target];
  while (pending.length) {
    const id = pending.pop()!;
    if (id === source) return "不能建立循环连接，请保持从上游到下游的流程。";
    if (visited.has(id)) continue;
    visited.add(id);
    edges.filter(edge => edge.source === id && isCanvasInputEdge(edge)).forEach(edge => pending.push(edge.target));
  }
  return "";
}

/** Resolve each selected node independently while preserving duplicate and cycle checks. */
export function getCanvasMultiConnectionPlan(
  handleType: "source" | "target",
  selectedIds: readonly string[],
  otherId: string,
  nodes: CanvasLinkNode[],
  edges: readonly { source: string; target: string }[],
) {
  const connections: Array<{ source: string; target: string }> = [];
  const errors: Array<{ nodeId: string; error: string }> = [];
  const plannedEdges = [...edges];
  for (const nodeId of new Set(selectedIds)) {
    const source = handleType === "source" ? nodeId : otherId;
    const target = handleType === "source" ? otherId : nodeId;
    const error = getCanvasConnectionError(source, target, nodes, plannedEdges);
    if (error) errors.push({ nodeId, error });
    else {
      const connection = { source, target };
      connections.push(connection);
      plannedEdges.push(connection);
    }
  }
  return { connections, errors };
}

export function copyCanvasNodeData<T extends {
  title: string;
  status?: string;
  error?: string;
  recordId?: string;
  source?: string;
  text?: string;
  imageUrls?: string[];
  videoUrl?: string;
  audioUrls?: string[];
  rows?: unknown[];
}>(data: T): T {
  const hasResult = Boolean(data.source || data.text || data.imageUrls?.length || data.videoUrl || data.audioUrls?.length || data.rows?.length);
  return {
    ...structuredClone(data),
    title: `${data.title || "节点"} · 副本`,
    imageUrls: data.imageUrls ? [...data.imageUrls] : undefined,
    status: hasResult ? "completed" : "idle",
    error: "",
    recordId: undefined,
    jobId: undefined,
    generationHistory: undefined,
    submissionStarted: undefined,
    submissionUnknown: undefined,
    promptJobId: undefined,
    imageProgress: undefined,
  };
}

export const canvasImageShortcuts = [
  { id: "lighting", label: "打光", prompt: "保持参考图主体、产品外观、包装文字与构图准确，重新设计专业影棚光线，柔和主光与轮廓光，真实材质、自然阴影，商业摄影质感。", count: 1 },
  { id: "angles", label: "多角度", prompt: "保持参考图产品的结构、材质、颜色和包装文字准确，展示产品的不同拍摄角度。每张为一个独立角度的完整画面，商业产品摄影，不要拼图。", count: 4 },
  { id: "scene", label: "换场景", prompt: "保持参考图产品外观与包装文字准确，为产品设计契合使用场景的真实环境，主体突出、构图简洁、自然光影，专业电商场景图。", count: 1 },
  { id: "detail", label: "高清重绘", prompt: "以参考图为基准重新生成高清产品图片，保持产品外形、结构、文字、色彩与构图不变，提升细节、纹理、清晰度和材质表现。", count: 1 },
] as const;
