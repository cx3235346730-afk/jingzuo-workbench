"use client";

import Image from "next/image";
import { Menu } from "@base-ui/react/menu";
import { isCanvasInputEdge, restoreCanvasFrameReferences, VIDEO_FRAME_HANDLE, videoFrameEdge } from "@/lib/canvas-frame-reference";
import { canvasExecutionOrder } from "@/lib/canvas-workflow";
import { isLocalH3, LOCAL_H3_REF_ID } from "@/lib/video-model-selection";
import { isCanvasGeminiModel } from "@/lib/canvas-gemini";
import { CanvasGeneratorPanel, ensureCanvasGeminiAccess, loadCanvasModels, orderedCanvasReferences, type CanvasGeneratorData } from "./canvas-generator-panel";
import { CanvasImageNodeComposer } from "./canvas-image-node-composer";
import { useCanvasSelectionDrag } from "./use-canvas-selection-drag";
import { useCanvasEdgeSelection } from "./use-canvas-edge-selection";
import { canvasPreviewNeedsReferenceDimensions, getCanvasNodePreviewRatio, getCanvasPreviewNodeWidth } from "@/lib/canvas-preview-ratio";
import { getCanvasProjectCover, type CanvasCoverItem } from "@/lib/canvas-project-cover";
import { canvasNeedsAutoRatioDimensions, resolveCanvasRatioParams } from "@/lib/canvas-ratio-defaults";
import { canvasFrameSource, extractCanvasVideoFrames } from "@/lib/canvas-video-frames";
import { findCanvasConnectionTarget } from "@/lib/canvas-connection-snap";
import { CanvasEdgeProjection } from "@/lib/canvas-edge-projection";
import { canvasOwnVideoReference, canvasVideoInputCounts, canvasVideoMimeType, canvasVideoTargetHandle, type CanvasVideoReference } from "@/lib/canvas-video-reference";
import { CanvasVideoLibrary } from "./canvas-video-library";
import { generatorKinds, getCanvasModes, inferCanvasMode, modeLabels, normalizeShotRows, selectedCanvasModel, type CanvasGeneratorKind, type CanvasReference, type CanvasTextReference } from "@/lib/canvas-models";
import { createClientId } from "@/lib/client-id";
import { isSymphonyModel, symphonyPrefix, symphonySubmission } from "@/lib/canvas-symphony";
import type { CanvasJob } from "@/server/lib/canvas/libtv";
import {
  addEdge,
  Background,
  BackgroundVariant,
  BaseEdge,
  Handle,
  getBezierPath,
  MiniMap,
  NodeToolbar,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  ViewportPortal,
  useEdgesState,
  useConnection,
  useInternalNode,
  useNodeConnections,
  useNodeId,
  useNodesData,
  useNodesState,
  useReactFlow,
  useStore,
  useUpdateNodeInternals,
  useViewport,
  type Connection,
  type ConnectionLineComponentProps,
  type EdgeProps,
  type Edge,
  type FinalConnectionState,
  type Node,
  type NodeProps,
  type OnSelectionChangeFunc,
} from "@xyflow/react";
import {
  AlignLeft,
  ArrowLeft,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Circle,
  Copy,
  Crop,
  ClipboardPaste,
  Download,
  Eraser,
  FileText,
  Film,
  Folder,
  Play,
  MoreHorizontal,
  Wrench,
  Clock3,
  ArrowUpRight,
  Music2,
  Mountain,
  Undo2,
  Redo2,
  Clapperboard,
  Scissors,
  GitBranch,
  Grid2X2,
  Hand,
  ImageIcon,
  Layers3,
  ListTree,
  LoaderCircle,
  Map as MapIcon,
  Maximize2,
  Minus,
  MousePointer2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Unlink,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ComponentType,
  type DragEvent,
} from "react";
import { getPublicVideoErrorMessage, isVideoWritebackAuthError } from "@/lib/video/public-error";
import { fetchDownloadBlob, getResponseDownloadFilename, saveBlobAsDownload } from "@/lib/video/browser-download";
import { collectCanvasBatchItems, downloadCanvasBatch, type CanvasBatchMode, type CanvasPreparedFile } from "@/lib/canvas-batch-download";
import { CanvasBatchDownloadDialog, type CanvasBatchDownloadResult } from "./canvas-batch-download-dialog";
import { canvasClipboardType, captureCanvasClipboard, getSharedCanvasClipboard, rememberCanvasClipboard, pasteCanvasClipboard, copyCanvasImage, type CanvasClipboard } from "@/lib/canvas-clipboard";
import { getCanvasShortcut } from "@/lib/canvas-shortcuts";
import { getCanvasNodeFocusZoom, normalizeCanvasViewport, type SavedCanvasViewport } from "@/lib/canvas-viewport";
import { arrangeCanvasSelection, arrangeCanvasWorkflow, findCanvasInsertionPosition, getCanvasGridPositions } from "@/lib/canvas-layout";
import { getCanvasComposerAdjustment, getCanvasComposerFocus, usesCompactCanvasComposer } from "@/lib/canvas-composer-layout";
import { CanvasGptModelPicker } from "./canvas-gpt-model-picker";
import { ReferenceVideoToolbar } from "./canvas-reference-video-toolbar";
import { CanvasMediaImageComposer } from "./canvas-media-image-composer";
import { replaceCanvasImageMentions } from "@/lib/canvas-image-mentions";
import { getCanvasMediaTitle, getCanvasReferenceVideoSize, getCanvasUploadedImageSize, readCanvasVideoDimensions, isCanvasFileDrag, readCanvasImageDimensions as readUploadedImageDimensions, selectCanvasMediaFiles, type CanvasImageDimensions } from "@/lib/canvas-media-import";
import { canvasImageShortcuts, canvasTextContent, getCanvasConnectionError, getCanvasInputNodes, getCanvasMediaEditReferences, getCanvasMultiConnectionPlan, getCanvasImageIndex, getCanvasNodePreviewItems, getCanvasSelectedImage, getCanvasSelectedVideoSource, resolveCanvasEffectReference, type CanvasEditReference } from "@/lib/canvas-node-interactions";
import { defaultCanvasVideoParams, savedCanvasModelKey, savedCanvasParams } from "@/lib/canvas-video-settings";
import { getCanvasModelMarks, parseCanvasModelMarks, prioritizeCanvasModels, refreshCanvasModelMarks } from "@/lib/canvas-model-preferences";
import { buildCanvasImageJobs, createCanvasImageEffect, executeCanvasImageJobs, type CanvasImageEffect } from "@/lib/canvas-image-effects";
import { CanvasImageEffectControls } from "./canvas-image-effect-controls";
import { CanvasImageEraseEditor } from "./canvas-image-erase-editor";
import { CanvasImageCrop } from "./canvas-image-crop";
import { eraseImagePrompt, type CanvasEraseSelection } from "@/lib/canvas-image-erase";
import { CanvasMediaFrame, CanvasNodePreview, type CanvasPreviewItem } from "./canvas-node-media";
import nodeStyles from "./canvas-node-effects.module.css";
import styles from "./canvas-workspace.module.css";

const LEGACY_STORAGE_KEY = "ai-workbench:node-canvas:v1";
const CANVAS_DB_NAME = "ai-workbench-canvas";
const CANVAS_STORE_NAME = "workflows";
const MAX_REFERENCE_FILES = 15;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const NODE_LONG_PRESS_MS = 280;
const MULTI_SELECTION_GUTTER = 24;
const MULTI_SELECTION_RADIUS = 24;
const SELECTION_OUTLINE_SCREEN_STROKE = 1.6;
const CANVAS_THEME_STORAGE_KEY = "jingzuo-canvas-theme-v1";
let canvasDbPromise: Promise<IDBDatabase> | null = null;

type CanvasNodeKind = CanvasGeneratorKind | "media" | "group";
type CreatableNodeKind = CanvasNodeKind;
type CanvasPosition = { x: number; y: number };
type CanvasConnectionAnchor = { id: string; point: CanvasPosition };
type PendingConnection = {
  nodeIds: string[];
  handleId: string | null;
  handleType: "source" | "target";
  previewStarts: CanvasConnectionAnchor[];
  previewPosition: Position;
};
type MultiConnectionDrag = Omit<PendingConnection, "previewStarts" | "previewPosition"> & {
  pointerId: number;
  start: CanvasPosition;
  current: CanvasPosition;
  anchors: CanvasConnectionAnchor[];
};
type CanvasNodeStatus = "idle" | "running" | "completed" | "submitted" | "error";

type CanvasModeWorkspaceProps = {
  darkMode: boolean;
  active?: boolean;
  canvasId?: string;
  canvasName?: string;
  onBack?: () => void;
};

type CanvasNodeData = Record<string, unknown> & CanvasGeneratorData & {
  generationHistory?: CanvasJob[];
  stageLabel?: string;
  submissionUnknown?: boolean;
  submissionStarted?: boolean;
  memberIds?: string[];
  jobId?: string;
  videoUrls?: string[];
  audioUrls?: string[];
  poster?: string;
  kind: CanvasNodeKind;
  title: string;
  text?: string;
  analysis?: string;
  analysisModelKey?: string;
  prompt?: string;
  source?: string;
  fileName?: string;
  mimeType?: string;
  mediaDimensions?: CanvasImageDimensions;
  isVideoFrame?: boolean;
  isCroppedImage?: boolean;
  imageUrls?: string[];
  imageLabels?: string[];
  imageEffect?: CanvasImageEffect;
  eraseSelection?: CanvasEraseSelection;
  effectSource?: ReferenceAsset & { nodeId: string };
  imageProgress?: { done: number; total: number };
  imageWarning?: string;
  videoUrl?: string;
  videoReference?: CanvasVideoReference;
  projectUrl?: string;
  status?: CanvasNodeStatus;
  error?: string;
  inputCount?: number;
  videoInputCounts?: { text: number; image: number; video: number };
  selectedCount?: number;
  imageCount?: number;
  imageRatio?: string;
  imageResolution?: "1k" | "2k" | "4k";
  videoMode?: string;
  videoModel?: string;
  videoDuration?: string;
  videoRatio?: string;
  videoQuality?: string;
  recordId?: string;
  activeImageIndex?: number;
};

type CanvasNode = Node<CanvasNodeData, "workflow" | "groupFrame">;
type CanvasEdge = Edge;

type CanvasConnectionTarget = { id: string; card: HTMLElement; targetHandle: string | null; bounds: DOMRect };
type CanvasMultiConnectionTarget = { id: string; card: HTMLElement; plan: ReturnType<typeof getCanvasMultiConnectionPlan> };
type CanvasConnectionArrival = { point: CanvasPosition; end: "source" | "target" };

function CanvasBatchDownloadMenu({ count, busy, onDownload }: { count: number; busy: "individual" | "archive" | null; onDownload: (mode: "individual" | "archive") => void }) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const bindTrigger = useCallback((element: HTMLButtonElement | null) => {
    setContainer(element?.closest<HTMLElement>(".qyh-node-canvas") ?? null);
  }, []);
  return <Menu.Root modal={false}>
    <Menu.Trigger ref={bindTrigger} className={styles.selectionAction} aria-label="下载选中内容" title={count ? `下载 ${count} 个素材` : "所选节点没有可下载的内容"} disabled={Boolean(busy) || !count}>
      <Download size={15} />{busy === "individual" ? "下载中…" : busy === "archive" ? "打包中…" : "下载"}<ChevronDown size={13} />
    </Menu.Trigger>
    <Menu.Portal container={container}>
      <Menu.Positioner side="bottom" align="start" sideOffset={6} positionMethod="fixed" collisionPadding={12} className={`${styles.downloadMenuPositioner} nodrag nopan nowheel`} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
        <Menu.Popup className={styles.downloadMenu} aria-label="下载方式">
          <Menu.Item className={styles.downloadMenuItem} aria-label="逐个下载选中内容" onClick={() => onDownload("individual")}><Download size={15} />逐个下载</Menu.Item>
          <Menu.Item className={styles.downloadMenuItem} aria-label="打包下载选中内容" onClick={() => onDownload("archive")}><Download size={15} />打包下载</Menu.Item>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}

function CanvasConnectionLine({ fromNode, fromHandle, fromX, fromY, fromPosition, pointer, connectionLineStyle, resolveTarget, viewportRef, pointerRef }: ConnectionLineComponentProps<CanvasNode> & {
  resolveTarget: (sourceId: string, point: CanvasPosition) => CanvasConnectionTarget | undefined;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  pointerRef: React.RefObject<CanvasConnectionArrival | null>;
}) {
  const viewport = useViewport();
  const lineRef = useRef<SVGGElement>(null);
  const targetRef = useRef<CanvasConnectionTarget | null>(null);
  useLayoutEffect(() => {
    const viewportBounds = viewportRef.current?.getBoundingClientRect();
    const target = viewportBounds && fromHandle.type === "source"
      ? resolveTarget(fromNode.id, { x: viewportBounds.left + pointer.x, y: viewportBounds.top + pointer.y })
      : undefined;
    if (targetRef.current?.card !== target?.card) {
      targetRef.current?.card.removeAttribute("data-connection-hover");
      target?.card.setAttribute("data-connection-hover", "true");
      targetRef.current = target ?? null;
    }
    if (target) lineRef.current?.setAttribute("data-connection-target", target.id);
    else lineRef.current?.removeAttribute("data-connection-target");
  }, [fromNode.id, fromHandle.type, pointer.x, pointer.y, resolveTarget, viewport.x, viewport.y, viewport.zoom, viewportRef]);
  const endpointX = (pointer.x - viewport.x) / viewport.zoom;
  const endpointY = (pointer.y - viewport.y) / viewport.zoom;
  const arrivalEnd = fromHandle.type === "source" ? "target" : "source";
  useLayoutEffect(() => { pointerRef.current = { point: { x: endpointX, y: endpointY }, end: arrivalEnd }; }, [arrivalEnd, endpointX, endpointY, pointerRef]);
  useLayoutEffect(() => () => { targetRef.current?.card.removeAttribute("data-connection-hover"); pointerRef.current = null; }, [pointerRef]);
  const [path] = getBezierPath({ sourceX: fromX, sourceY: fromY, sourcePosition: fromPosition, targetX: endpointX, targetY: endpointY, targetPosition: fromPosition === Position.Left ? Position.Right : Position.Left });
  return <g ref={lineRef} pointerEvents="none">
    <path d={path} fill="none" className={styles.connectionGlow} vectorEffect="non-scaling-stroke" />
    <path d={path} fill="none" className="react-flow__connection-path" style={connectionLineStyle} vectorEffect="non-scaling-stroke" />
    <circle cx={endpointX} cy={endpointY} r={2.5 / viewport.zoom} className={styles.connectionPointer} />
  </g>;
}

type CanvasVideoBoundary = { x: number; minY?: number; maxY?: number };

function CanvasRenderedEdge({ id, source, target, targetHandleId, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerStart, style, interactionWidth, data, videoBoundary }: EdgeProps<CanvasEdge> & { videoBoundary?: CanvasVideoBoundary }) {
  const edgeRef = useRef<SVGGElement>(null);
  const updateLivePathRef = useRef<(() => void) | null>(null);
  const { screenToFlowPosition } = useReactFlow<CanvasNode, CanvasEdge>();
  const targetsVideo = Boolean(videoBoundary);
  const zoom = useStore(useCallback(state => targetsVideo ? state.transform[2] : 1, [targetsVideo]));
  const arrival = data?.canvasArrival as CanvasConnectionArrival | undefined;
  const arrivalX = arrival?.point.x;
  const arrivalY = arrival?.point.y;
  const hasArrival = Number.isFinite(arrivalX) && Number.isFinite(arrivalY);
  const [progress, setProgress] = useState(() => !hasArrival || typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0);
  useEffect(() => {
    if (!hasArrival || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const started = performance.now();
    let frame = 0;
    const advance = (time: number) => {
      const next = Math.min(1, (time - started) / 240);
      setProgress(next);
      if (next < 1) frame = window.requestAnimationFrame(advance);
    };
    frame = window.requestAnimationFrame(advance);
    return () => window.cancelAnimationFrame(frame);
  }, [hasArrival, arrivalX, arrivalY]);
  const eased = 1 - (1 - progress) ** 3;
  const sourceArriving = hasArrival && arrival?.end === "source";
  const targetArriving = hasArrival && arrival?.end === "target";
  // End the curve on the video surface itself. A separate line from the port
  // can turn sharply when a zoom or aspect-ratio change moves the port.
  const boundaryY = videoBoundary?.minY !== undefined && videoBoundary.maxY !== undefined
    ? Math.min(videoBoundary.maxY, Math.max(videoBoundary.minY, targetY)) : targetY;
  const finalTargetX = videoBoundary?.x ?? targetX;
  const finalTargetY = videoBoundary ? boundaryY : targetY;
  const startX = sourceArriving ? (arrivalX ?? sourceX) + (sourceX - (arrivalX ?? sourceX)) * eased : sourceX;
  const startY = sourceArriving ? (arrivalY ?? sourceY) + (sourceY - (arrivalY ?? sourceY)) * eased : sourceY;
  const endX = targetArriving ? (arrivalX ?? finalTargetX) + (finalTargetX - (arrivalX ?? finalTargetX)) * eased : finalTargetX;
  const endY = targetArriving ? (arrivalY ?? finalTargetY) + (finalTargetY - (arrivalY ?? finalTargetY)) * eased : finalTargetY;
  const [path] = getBezierPath({ sourceX: startX, sourceY: startY, sourcePosition, targetX: endX, targetY: endY, targetPosition, curvature: videoBoundary ? .16 : .25 });
  const liveGeometry = useRef({ sourceX, sourceY, targetY, sourceArriving, targetArriving, arrivalX, arrivalY, eased, sourcePosition, targetPosition });
  useLayoutEffect(() => {
    liveGeometry.current = { sourceX, sourceY, targetY, sourceArriving, targetArriving, arrivalX, arrivalY, eased, sourcePosition, targetPosition };
  }, [sourceX, sourceY, targetY, sourceArriving, targetArriving, arrivalX, arrivalY, eased, sourcePosition, targetPosition]);

  useLayoutEffect(() => {
    const group = edgeRef.current;
    const flow = group?.closest(".react-flow");
    if (!targetsVideo || !group || !flow) return;
    const targetNode = flow.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(target)}"]`);
    const sourceNode = flow.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(source)}"]`);
    const targetCard = targetNode?.querySelector<HTMLElement>(".qyh-flow-node-card");
    const surface = targetNode?.querySelector<HTMLElement>("[data-video-surface]");
    const port = Array.from(targetNode?.querySelectorAll<HTMLElement>(".react-flow__handle.target") ?? [])
      .find(handle => (handle.dataset.handleid ?? "") === (targetHandleId ?? ""));
    if (!surface || !port) return;
    const sourceCard = sourceNode?.querySelector<HTMLElement>(".qyh-flow-node-card");
    const sourceSurface = sourceNode?.querySelector<HTMLElement>("[data-connection-anchor]");
    // React Flow's stored dimensions can trail an animating surface. Update
    // both the visible and hit-test paths before paint as the surfaces resize.
    const update = () => {
      const bounds = surface.getBoundingClientRect();
      const portBounds = port.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const radius = Math.min(bounds.height / 2, parseFloat(getComputedStyle(surface).borderTopLeftRadius) * bounds.width / (surface.offsetWidth || bounds.width) || 0);
      const y = Math.min(bounds.bottom - radius, Math.max(bounds.top + radius, portBounds.top + portBounds.height / 2));
      const end = screenToFlowPosition({ x: bounds.left, y });
      const current = liveGeometry.current;
      const sourceBounds = sourceSurface?.getBoundingClientRect();
      const sourceCardBounds = sourceCard?.getBoundingClientRect();
      const start = sourceBounds && sourceCardBounds && sourceBounds.width && sourceBounds.height
        ? screenToFlowPosition({ x: sourceCardBounds.right, y: sourceBounds.top + sourceBounds.height / 2 })
        : { x: current.sourceX, y: current.sourceY };
      const sx = current.sourceArriving ? (current.arrivalX ?? start.x) + (start.x - (current.arrivalX ?? start.x)) * current.eased : start.x;
      const sy = current.sourceArriving ? (current.arrivalY ?? start.y) + (start.y - (current.arrivalY ?? start.y)) * current.eased : start.y;
      const tx = current.targetArriving ? (current.arrivalX ?? end.x) + (end.x - (current.arrivalX ?? end.x)) * current.eased : end.x;
      const ty = current.targetArriving ? (current.arrivalY ?? end.y) + (end.y - (current.arrivalY ?? end.y)) * current.eased : end.y;
      const [livePath] = getBezierPath({ sourceX: sx, sourceY: sy, sourcePosition: current.sourcePosition, targetX: tx, targetY: ty, targetPosition: current.targetPosition, curvature: .16 });
      group.querySelectorAll<SVGPathElement>(".react-flow__edge-path, .react-flow__edge-interaction").forEach(element => element.setAttribute("d", livePath));
    };
    updateLivePathRef.current = update;
    const observer = new ResizeObserver(update);
    observer.observe(surface);
    if (sourceSurface) observer.observe(sourceSurface);
    // Width can change immediately when an aspect ratio switches, before a
    // ResizeObserver notification. Respond to the style change in the same turn.
    const mutations = new MutationObserver(update);
    if (targetCard) mutations.observe(targetCard, { attributes: true, subtree: true, attributeFilter: ["style", "data-preview-ratio"] });
    if (sourceCard) mutations.observe(sourceCard, { attributes: true, subtree: true, attributeFilter: ["style", "data-preview-ratio"] });
    update();
    return () => { observer.disconnect(); mutations.disconnect(); if (updateLivePathRef.current === update) updateLivePathRef.current = null; };
  }, [targetsVideo, source, target, targetHandleId, screenToFlowPosition]);
  useLayoutEffect(() => { updateLivePathRef.current?.(); }, [path, zoom]);

  return <g ref={edgeRef}><BaseEdge id={id} path={path} markerStart={markerStart} style={style} interactionWidth={interactionWidth} data-connection-arriving={progress < 1 || undefined} /></g>;
}

function CanvasArrivingEdge(props: EdgeProps<CanvasEdge>) { return <CanvasRenderedEdge {...props} />; }
function CanvasVideoInputEdge(props: EdgeProps<CanvasEdge>) {
  const target = useInternalNode<CanvasNode>(props.target);
  const position = target?.internals.positionAbsolute;
  const height = target?.measured.height;
  // Match the 28px video header and 24px surface corners in canvas-node-effects.module.css.
  const minY = position && height ? position.y + 28 + 24 : undefined;
  const maxY = position && height ? position.y + height - 24 : undefined;
  const videoBoundary = position ? { x: position.x, ...(minY !== undefined && maxY !== undefined && minY <= maxY ? { minY, maxY } : {}) } : undefined;
  return <CanvasRenderedEdge {...props} videoBoundary={videoBoundary} />;
}

const edgeTypes = { canvasArrival: CanvasArrivingEdge, canvasVideoInput: CanvasVideoInputEdge };

type CanvasFile = {
  version: 1;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  viewport?: SavedCanvasViewport;
};

type ReferenceAsset = {
  id?: string;
  role?: CanvasEditReference["role"];
  name: string;
  mimeType: string;
  source: string;
};

type CanvasImageSettings = {
  count: number;
  ratio: string;
  resolution: "1k" | "2k" | "4k";
};

type CanvasVideoRecord = {
  id: string;
  status: "completed" | "submitted" | "failed" | "cancelled";
  videoUrl?: string;
  error?: string;
};

type ReferenceShortcut = "upscale" | "reverse-prompt";
const reverseImagePrompt = "请分析参考图片，写出可用于重新创作的画面提示词，包含主体、构图、光线、色彩与风格。";

function withReverseImagePrompt(prompt = "") {
  return prompt.includes(reverseImagePrompt) ? prompt : [prompt.trim(), reverseImagePrompt].filter(Boolean).join("\n");
}

type CanvasActions = {
  darkMode: boolean;
  connectionOrigin: PendingConnection["handleType"] | null;
  connectionCount: number;
  moveNode: (nodeId: string, position: CanvasPosition) => void;
  moveNodes: (updates: Array<{ id: string; position: CanvasPosition }>) => void;
  patchNode: (nodeId: string, patch: Partial<CanvasNodeData>) => void;
  removeNode: (nodeId: string) => void;
  runNode: (nodeId: string) => Promise<void>;
  cancelVideo: (nodeId: string) => Promise<void>;
  remixImage: (nodeId: string) => Promise<void>;
  insertNode: (kind: Exclude<CreatableNodeKind, "media" | "group">, position: CanvasPosition) => void;
  openMediaPicker: (position: CanvasPosition) => void;
  closeContextMenu: () => void;
  duplicateNode: (nodeId: string) => void;
  createBranch: (nodeId: string, kind: Exclude<CreatableNodeKind, "media" | "group">, shortcutId?: string) => void;
  openImageErase: (nodeId: string, revise?: boolean) => void;
  openImageCrop: (nodeId: string) => void;
  optimizePrompt: (nodeId: string) => Promise<void>;
  selectGroupMembers: (nodeId: string) => void;
  ungroup: (nodeId: string) => void;
  createShotNodes: (nodeId: string, kind: "image" | "video") => void;
  extractFrame: (nodeId: string, source: string, time: number, player?: HTMLVideoElement) => Promise<void>;
  previewNode: (nodeId: string) => void;
  downloadNode: (nodeId: string) => void;
  copyNodeText: (nodeId: string) => void;
  replaceMedia: (nodeId: string) => void;
  addImageReference: (nodeId: string, shortcut?: ReferenceShortcut) => void;
  uploadVideoReference: (nodeId: string) => void;
  openVideoLibrary: (nodeId: string) => void;
  showNodeSettings: (nodeId: string) => void;
};

const CanvasActionsContext = createContext<CanvasActions | null>(null);

// React Flow accepts multiple IDs in one measurement and then updates the whole
// graph once. A card and its handles often request measurement in the same commit.
const CanvasMeasureContext = createContext<(id: string) => void>(() => {});

function CanvasNodeMeasurements({ children }: { children: React.ReactNode }) {
  const updateNodeInternals = useUpdateNodeInternals();
  const pendingRef = useRef(new Set<string>());
  useLayoutEffect(() => {
    const pending = pendingRef.current;
    return () => pending.clear();
  }, []);
  const measureNode = useCallback((id: string) => {
    const pending = pendingRef.current;
    const needsFlush = pending.size === 0;
    pending.add(id);
    if (!needsFlush) return;
    queueMicrotask(() => {
      if (!pending.size) return;
      const ids = Array.from(pending);
      pending.clear();
      updateNodeInternals(ids);
    });
  }, [updateNodeInternals]);
  return <CanvasMeasureContext.Provider value={measureNode}>{children}</CanvasMeasureContext.Provider>;
}

const videoModels = [
  { value: "star-video2", label: "Seedance 2.0 VIP" },
  { value: "star-video2-fast", label: "Seedance 2.0 Fast" },
  { value: "happy-horse-1.1", label: "Happy Horse 1.1" },
  { value: "kling-v3-omni", label: "Kling O3" },
  { value: "kling-v3-turbo", label: "Kling 3.0 Turbo" },
  { value: "wanx2.7-video", label: "Wan 2.7" },
  { value: "viduq3-pro", label: "Vidu Q3 Pro" },
] as const;

const initialNodes: CanvasNode[] = [];
const initialEdges: CanvasEdge[] = [];
const legacyStarterImagePrompt = "生成专业电商主图，保持产品外观、材质与包装文字准确。";
const legacyStarterVideoPrompt = "根据参考素材生成专业商品短视频，镜头始终围绕产品主体。";

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getNodeTitle(kind: CreatableNodeKind) {
  if (kind === "group") return "节点分组";
  if (kind === "text") return "文本";
  if (kind === "media") return "参考素材";
  if (kind === "image") return "AI 图片";
  return ({ video: "AI 视频", audio: "AI 音频", script: "创作脚本", storyboard: "分镜", "video-clip": "视频合成" } as const)[kind];
}

type StarterNodeKind = Exclude<CreatableNodeKind, "media" | "group">;

function createCanvasNodeData(kind: StarterNodeKind): CanvasNodeData {
  return { kind, title: kind === "video" ? "视频 1" : getNodeTitle(kind), prompt: "", status: "idle", ...(kind === "text" ? { text: "" } : {}), ...(kind === "image" ? { imageUrls: [], imageRatio: "auto", canvasDefaultRatio: "auto", imageResolution: "2k" } : {}), ...(kind === "video" ? { videoDefaultsPending: true } : {}), ...(kind === "script" || kind === "storyboard" ? { rows: [] } : {}) };
}

function nextVideoNodeTitle(nodes: CanvasNode[]) {
  const titles = new Set(nodes.map(node => node.data.title));
  let index = 1;
  while (titles.has(`视频 ${index}`)) index++;
  return `视频 ${index}`;
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function sourceToDataUrl(source: string) {
  if (source.startsWith("data:")) return source;
  const response = await fetch(source, { cache: "no-store" });
  if (!response.ok) throw new Error("无法读取上游生成素材，请重新生成后再试。");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("无法转换上游生成素材。"));
    reader.readAsDataURL(blob);
  });
}

function cleanNodesForSave(nodes: CanvasNode[]) {
  return nodes.map((node) => ({
    ...node,
    selected: false,
    data: {
      ...node.data,
      inputCount: undefined,
      videoInputCounts: undefined,
      videoInputLimits: undefined,
      status: node.data.status === "running" ? node.data.jobId && node.data.submissionStarted ? "submitted" : "idle" : node.data.status,
      error: node.data.error,
      imageProgress: undefined,
    },
  }));
}

function isCanvasNode(value: unknown): value is CanvasNode {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || !["workflow", "groupFrame"].includes(String(record.type))) return false;
  if (!record.position || typeof record.position !== "object") return false;
  if (!record.data || typeof record.data !== "object") return false;
  const kind = (record.data as Record<string, unknown>).kind;
  return ["media", "group", "video-clip", ...generatorKinds].includes(String(kind));
}

function isCanvasEdge(value: unknown): value is CanvasEdge {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.source === "string" && typeof record.target === "string";
}

function isPristineStarterCanvas(nodes: CanvasNode[], edges: CanvasEdge[]) {
  if (nodes.length !== 3 || edges.length !== 2) return false;
  const textNode = nodes.find((node) => node.id === "starter-text");
  const imageNode = nodes.find((node) => node.id === "starter-image");
  const videoNode = nodes.find((node) => node.id === "starter-video");
  if (!textNode || !imageNode || !videoNode) return false;

  const edgePairs = new Set(edges.map((edge) => `${edge.source}->${edge.target}`));
  return textNode.data.kind === "text"
    && textNode.data.title === "创意描述"
    && !(textNode.data.text ?? "").trim()
    && !(textNode.data.prompt ?? "").trim()
    && imageNode.data.kind === "image"
    && imageNode.data.title === "AI 图片"
    && imageNode.data.prompt === legacyStarterImagePrompt
    && !(imageNode.data.imageUrls?.length)
    && videoNode.data.kind === "video"
    && videoNode.data.title === "AI 视频"
    && videoNode.data.prompt === legacyStarterVideoPrompt
    && !videoNode.data.videoUrl
    && edgePairs.has("starter-text->starter-image")
    && edgePairs.has("starter-image->starter-video");
}

function normalizeStarterLayout(nodes: CanvasNode[]) {
  if (nodes.length !== 3) return nodes;
  const legacyPositions: Record<string, { x: number; y: number }> = {
    "starter-text": { x: 80, y: 120 },
    "starter-image": { x: 480, y: 80 },
    "starter-video": { x: 900, y: 80 },
  };
  const untouchedLegacyLayout = nodes.every((node) => {
    const legacy = legacyPositions[node.id];
    return legacy && Math.abs(node.position.x - legacy.x) < 2 && Math.abs(node.position.y - legacy.y) < 2;
  });
  if (!untouchedLegacyLayout) return nodes;
  return nodes.map((node) => ({ ...node, position: { x: node.position.x + 500, y: node.position.y } }));
}

function migrateLegacyResultNodes(nodes: CanvasNode[], edges: CanvasEdge[]) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const removedIds = new Set<string>();
  const replacementSourceIds = new Map<string, string>();

  nodes.forEach((resultNode) => {
    if (resultNode.data.role !== "result") return;
    const sourceId = edges.find((edge) => edge.target === resultNode.id)?.source;
    const sourceNode = sourceId ? nodesById.get(sourceId) : undefined;
    if (!sourceNode || sourceNode.data.kind !== resultNode.data.kind) return;

    const resultData = resultNode.data;
    const mergedData: CanvasNodeData = {
      ...sourceNode.data,
      ...(resultData.kind === "text" && resultData.text ? { text: resultData.text } : {}),
      ...(resultData.kind === "image" && resultData.imageUrls?.length
        ? { imageUrls: resultData.imageUrls, imageCount: resultData.imageUrls.length }
        : {}),
      ...(resultData.kind === "video" && resultData.videoUrl ? { videoUrl: resultData.videoUrl } : {}),
      ...(resultData.recordId ? { recordId: resultData.recordId } : {}),
      status: resultData.status,
      error: resultData.error,
    };
    delete mergedData.role;
    nodesById.set(sourceNode.id, { ...sourceNode, data: mergedData });
    removedIds.add(resultNode.id);
    replacementSourceIds.set(resultNode.id, sourceNode.id);
  });

  const migratedEdges: CanvasEdge[] = [];
  const edgePairs = new Set<string>();
  edges.forEach((edge) => {
    if (removedIds.has(edge.target)) return;
    const source = replacementSourceIds.get(edge.source) ?? edge.source;
    if (source === edge.target) return;
    const pair = JSON.stringify([source, edge.target, isCanvasInputEdge(edge)]);
    if (edgePairs.has(pair)) return;
    edgePairs.add(pair);
    migratedEdges.push({ ...edge, source });
  });

  const migratedNodes = nodes
    .filter((node) => !removedIds.has(node.id))
    .map((node) => {
      const migratedNode = nodesById.get(node.id) ?? node;
      if (migratedNode.data.role === undefined) return migratedNode;
      const data = { ...migratedNode.data };
      delete data.role;
      return { ...migratedNode, data };
    });

  return { nodes: migratedNodes, edges: migratedEdges };
}

function parseCanvasFile(value: unknown): CanvasFile | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.nodes) || !Array.isArray(record.edges)) return null;
  const parsedNodes = record.nodes.filter(isCanvasNode);
  const parsedEdges = record.edges.filter(isCanvasEdge);
  if (isPristineStarterCanvas(parsedNodes, parsedEdges)) return { version: 1, nodes: [], edges: [] };
  const legacy = migrateLegacyResultNodes(parsedNodes, parsedEdges);
  const migrated = restoreCanvasFrameReferences(legacy.nodes, legacy.edges);
  const nodes = normalizeStarterLayout(migrated.nodes).map(node => {
    const title = getCanvasMediaTitle(node.data);
    if (node.data.jobId?.startsWith(symphonyPrefix) && node.data.status === "running") {
      return { ...node, data: { ...node.data, title, status: "error" as const, submissionUnknown: Boolean(node.data.submissionStarted), error: "提交时页面已关闭。再次提交将使用原编号核对任务。" } };
    }
    if (node.data.kind === "video" && node.data.status === "error" && node.data.jobId && isVideoWritebackAuthError(node.data.error)) {
      return { ...node, data: { ...node.data, title, status: "submitted" as const } };
    }
    return title === node.data.title ? node : { ...node, data: { ...node.data, title } };
  });
  return { version: 1, nodes, edges: migrated.edges, viewport: normalizeCanvasViewport(record.viewport) };
}

function openCanvasDatabase() {
  if (canvasDbPromise) return canvasDbPromise;
  canvasDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(CANVAS_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(CANVAS_STORE_NAME)) {
        request.result.createObjectStore(CANVAS_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地画布数据库。"));
  });
  return canvasDbPromise;
}

function getCanvasStorageKey(canvasId: string) {
  return canvasId === "default" ? LEGACY_STORAGE_KEY : `${LEGACY_STORAGE_KEY}:${canvasId}`;
}

async function readCanvasFile(storageKey: string) {
  const database = await openCanvasDatabase();
  return new Promise<CanvasFile | null>((resolve, reject) => {
    const transaction = database.transaction(CANVAS_STORE_NAME, "readonly");
    const request = transaction.objectStore(CANVAS_STORE_NAME).get(storageKey);
    request.onsuccess = () => resolve(parseCanvasFile(request.result));
    request.onerror = () => reject(request.error ?? new Error("无法读取本地画布。"));
  });
}

async function writeCanvasFile(snapshot: CanvasFile, storageKey: string) {
  const database = await openCanvasDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(CANVAS_STORE_NAME, "readwrite");
    transaction.objectStore(CANVAS_STORE_NAME).put(snapshot, storageKey);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("无法保存本地画布。"));
    transaction.onabort = () => reject(transaction.error ?? new Error("本地画布保存已取消。"));
  });
}

async function persistCanvasFile(snapshot: CanvasFile, storageKey: string) {
  try {
    await writeCanvasFile(snapshot, storageKey);
    window.localStorage.removeItem(storageKey);
  } catch {
    window.localStorage.setItem(storageKey, JSON.stringify(snapshot));
  }
}

/** Read the same saved snapshot as the editor without changing its contents. */
export async function readCanvasProjectCover(canvasId: string): Promise<CanvasCoverItem[]> {
  const storageKey = getCanvasStorageKey(canvasId);
  let snapshot: CanvasFile | null = null;
  try {
    snapshot = await readCanvasFile(storageKey);
  } catch {
    canvasDbPromise = null;
  }
  if (!snapshot) {
    try {
      const saved = window.localStorage.getItem(storageKey);
      snapshot = saved ? parseCanvasFile(JSON.parse(saved) as unknown) : null;
    } catch { /* A missing or unreadable draft keeps its default cover. */ }
  }
  return getCanvasProjectCover(snapshot?.nodes ?? []);
}

export async function deleteCanvasProjectData(canvasId: string) {
  const storageKey = getCanvasStorageKey(canvasId);
  window.localStorage.removeItem(storageKey);
  try {
    const database = await openCanvasDatabase();
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(CANVAS_STORE_NAME, "readwrite");
      transaction.objectStore(CANVAS_STORE_NAME).delete(storageKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("无法删除本地画布。"));
      transaction.onabort = () => reject(transaction.error ?? new Error("本地画布删除已取消。"));
    });
  } catch {
    canvasDbPromise = null;
  }
}

function mergePrompt(ownPrompt: string, textInputs: string[]) {
  return [ownPrompt.trim(), ...textInputs.map((text) => text.trim()).filter(Boolean)].filter(Boolean).join("\n\n");
}

async function generateCanvasImages({
  prompt,
  modelKey,
  references,
  settings,
  effect,
  onProgress,
}: {
  prompt: string;
  references: ReferenceAsset[];
  modelKey?: string;
  settings: CanvasImageSettings;
  effect?: CanvasImageEffect;
  onProgress?: (done: number, total: number) => void;
}) {
  if (effect && !references.length) throw new Error("请先连接一个已上传或生成的图片节点，再执行此功能。");
  const sourceSize = settings.ratio === "source" ? await readCanvasImageDimensions(references[0]?.source) : undefined;
  const jobs = buildCanvasImageJobs({ prompt, effect, ...settings, sourceSize });
  const result = await executeCanvasImageJobs(jobs, async (job) => {
    const response = await fetch("/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        canvasModelKey: modelKey ?? "backend-gpt:image",
        prompt: job.prompt,
        count: job.count,
        size: job.size,
        ...(effect?.kind === "detail" && settings.resolution === "4k" ? { outputLongEdge: 3840 } : {}),
        requireReference: Boolean(effect) || references.length > 0,
        referenceImages: references.map((asset, index) => ({
          name: `图${index + 1}-${asset.name}`,
          role: asset.role,
          mimeType: asset.mimeType,
          dataUrl: asset.source,
        })),
      }),
    });
    const payload = (await response.json()) as { imageUrl?: string; imageUrls?: string[]; usedReference?: boolean; images?: Array<{ width?: number; height?: number; originalWidth?: number; originalHeight?: number; upscaled?: boolean }>; error?: string };
    const imageUrls = payload.imageUrls?.length ? payload.imageUrls : payload.imageUrl ? [payload.imageUrl] : [];
    if (!response.ok || !imageUrls.length) throw new Error(payload.error || "图片生成没有返回结果。");
    if (effect && payload.usedReference === false) throw new Error("图片接口未使用参考图，已拒绝将纯文字生图作为编辑结果。");
    const [requestedWidth, requestedHeight] = job.size.split("x").map(Number);
    const lowerResolution = payload.images?.find(image => image.width && image.height && (image.width < requestedWidth * .95 || image.height < requestedHeight * .95));
    const enlarged = payload.images?.find(image => image.upscaled);
    return { imageUrls, notice: enlarged ? `${job.label}：模型返回 ${enlarged.originalWidth}×${enlarged.originalHeight}，已放大至 ${enlarged.width}×${enlarged.height}，并非原生 4K。` : lowerResolution ? `${job.label}：模型实际返回 ${lowerResolution.width}×${lowerResolution.height}，低于请求的 ${requestedWidth}×${requestedHeight}。` : "" };
  }, onProgress);
  return {
    imageUrls: result.completed.flatMap(item => item.value.imageUrls),
    imageLabels: result.completed.flatMap(item => item.value.imageUrls.map((_, index) => `${item.job.label}${item.value.imageUrls.length > 1 ? ` ${index + 1}` : ""}`)),
    imageWarning: [result.warning, ...result.completed.map(item => item.value.notice)].filter(Boolean).join("\n"),
  };
}

async function readCanvasImageDimensions(source: string | undefined): Promise<{ width: number; height: number }> {
  if (!source) throw new Error("缺少原图，无法跟随原图比例。请连接图片参考。");
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    const fail = () => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      reject(new Error("无法读取参考图尺寸，请检查原图链接，或选择固定画面比例。"));
    };
    const timer = window.setTimeout(fail, 15_000);
    image.onload = () => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      if (!image.naturalWidth || !image.naturalHeight) { fail(); return; }
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = fail;
    image.src = source;
  });
}

function findGeneratedImagePosition(sourceNode: CanvasNode, nodes: CanvasNode[]) {
  const x = sourceNode.position.x + 420;
  let y = sourceNode.position.y;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const overlaps = nodes.some((node) => Math.abs(node.position.x - x) < 340 && Math.abs(node.position.y - y) < 220);
    if (!overlaps) return { x, y };
    y += 240;
  }
  return { x, y };
}

function collectInputs(nodeId: string, nodes: CanvasNode[], edges: CanvasEdge[]) {
  return collectSourceInputs(nodeId, nodes.find(node => node.id === nodeId)?.data, getCanvasInputNodes(nodeId, nodes, edges));
}

function collectSourceInputs(nodeId: string, target: CanvasNodeData | undefined, sourceNodes: Pick<CanvasNode, "id" | "data">[]) {
  const textInputs: string[] = [];
  const textReferences: CanvasTextReference[] = [];
  const assets: CanvasReference[] = [];
  const ownVideo = target?.kind === "video" ? canvasOwnVideoReference(nodeId, target.videoReference) : undefined;
  if (ownVideo) assets.push(ownVideo);
  for (const node of sourceNodes) {
    const data = node.data;
    if (data.kind === "text") {
      const text = canvasTextContent(data).trim();
      textReferences.push({ id: node.id, name: data.title || "文本", text });
      if (text) textInputs.push(text);
    }
    if (data.kind === "script" || data.kind === "storyboard") textInputs.push((data.rows ?? []).map(row => `镜头 ${row.shotNumber} · ${row.durationSeconds}s\n${row.plotDescription}\n${row.imageGenerationPrompt}\n${row.videoMotionPrompt}\n${row.dialogue}`).join("\n\n") || data.text || data.prompt || "");
    if (data.kind === "media" && data.source && data.mimeType) assets.push({ id: node.id, name: data.title || data.fileName || "参考素材", mimeType: data.mimeType, source: data.source });
    if (data.kind === "image" && data.imageUrls?.length) assets.push({ id: node.id, name: `${data.title}.png`, mimeType: "image/png", source: data.imageUrls[getCanvasImageIndex(data.activeImageIndex, data.imageUrls.length)] });
    if ((data.kind === "video" || data.kind === "video-clip") && (data.videoUrl || data.videoReference?.source)) {
      const source = data.videoUrl || data.videoReference!.source;
      assets.push({ id: node.id, name: data.videoUrl ? `${data.title}.mp4` : data.videoReference!.name, mimeType: data.videoUrl ? canvasVideoMimeType(source) : data.videoReference!.mimeType, source });
    }
    if (data.kind === "audio" && data.audioUrls?.length) {
      const source = data.audioUrls[getCanvasImageIndex(data.activeImageIndex, data.audioUrls.length)];
      const wav = source.startsWith("data:audio/wav;") || /\.wav(?:[?#]|$)/i.test(source);
      assets.push({ id: node.id, name: `${data.title}.${wav ? "wav" : "mp3"}`, mimeType: wav ? "audio/wav" : "audio/mpeg", source });
    }
  }
  return { textInputs, textReferences, assets };
}

async function autoRatioReferenceDimensions(refs: CanvasReference[], nodes: CanvasNode[]) {
  const reference = refs.find(ref => ref.mimeType.startsWith("image/"));
  if (!reference) return undefined;
  const saved = nodes.find(node => node.id === reference.id)?.data.mediaDimensions;
  if (saved?.width && saved.height) return saved;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readUploadedImageDimensions(reference.source),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 3000); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function jobNodePatch(job: CanvasJob, previous?: CanvasNodeData): Partial<CanvasNodeData> {
  if (job.status === "cancelled") return { status: "idle", error: "", jobId: undefined, submissionStarted: false, submissionUnknown: false };
  if (job.status !== "completed") return { stageLabel: job.stageLabel, status: job.status, error: job.error ?? "", jobId: job.id };
  return { stageLabel: undefined, generationHistory: previous?.generationHistory?.some(item => item.id === job.id) ? previous.generationHistory : [...previous?.generationHistory ?? [], job].slice(-20), status: job.status, error: job.error ?? "", jobId: job.id,
    ...(job.kind === "text" ? { text: job.text } : {}),
    ...(job.kind === "script" || job.kind === "storyboard" ? { rows: job.rows, text: job.text } : {}),
    ...(job.kind === "image" ? { imageUrls: job.urls, activeImageIndex: 0 } : {}),
    ...(job.kind === "audio" ? { audioUrls: job.urls, activeImageIndex: 0 } : {}),
    ...(job.kind === "video" || job.kind === "video-clip" ? { videoUrls: job.urls, videoUrl: job.urls?.[0], poster: job.poster, activeImageIndex: 0 } : {}),
  };
}

function useCanvasActions() {
  const actions = useContext(CanvasActionsContext);
  if (!actions) throw new Error("Canvas node must be rendered inside CanvasActionsContext.");
  return actions;
}

const nodeVisuals: Record<CreatableNodeKind, {
  icon: ComponentType<{ className?: string }>;
  label: string;
  tone: string;
}> = {
  group: { icon: Layers3, label: "分组", tone: "text-[#aaa]" },
  text: { icon: FileText, label: "文本", tone: "text-[#53c8ba]" },
  media: { icon: ImageIcon, label: "素材", tone: "text-[#f6ad42]" },
  image: { icon: Sparkles, label: "图片", tone: "text-[#6f9cff]" },
  video: { icon: Film, label: "视频", tone: "text-[#ed7fba]" },
  audio: { icon: Music2, label: "音频", tone: "text-[#c6b8e8]" },
  script: { icon: FileText, label: "脚本", tone: "text-[#d8c69a]" },
  storyboard: { icon: Clapperboard, label: "分镜", tone: "text-[#95b9ba]" },
  "video-clip": { icon: Scissors, label: "合成", tone: "text-[#b4c8a1]" },
};

const starterFlows: ReadonlyArray<{ title: string; description: string; kinds: readonly [StarterNodeKind, StarterNodeKind]; tone: string }> = [
  { title: "商品图生视频", description: "商品图 → 视频", kinds: ["image", "video"], tone: "video" },
  { title: "创意脚本", description: "创作要求 → 脚本", kinds: ["text", "script"], tone: "script" },
  { title: "分镜规划", description: "脚本 → 分镜", kinds: ["script", "storyboard"], tone: "storyboard" },
  { title: "产品图片创作", description: "创作要求 → 图片", kinds: ["text", "image"], tone: "image" },
  { title: "旁白配音", description: "文案 → 音频", kinds: ["text", "audio"], tone: "audio" },
];

function NodeHeader({
  nodeId,
  kind,
  title,
  status,
  metadata,
  referenceVideo = false,
}: {
  nodeId: string;
  kind: CreatableNodeKind;
  title: string;
  status?: CanvasNodeStatus;
  metadata?: string;
  referenceVideo?: boolean;
}) {
  const { darkMode, removeNode, patchNode } = useCanvasActions();
  const visual = nodeVisuals[kind];
  const Icon = kind === "image" ? ImageIcon : kind === "video" || referenceVideo ? Play : visual.icon;

  return (
    <div className={`${nodeStyles.nodeHeader} ${kind === "video" || referenceVideo ? nodeStyles.videoHeader : ""} qyh-drag-handle mb-2 flex h-7 cursor-grab items-center gap-2 px-1 text-xs active:cursor-grabbing ${darkMode ? "text-white/52" : "text-[#687587]"}`}>
      <span className={nodeStyles.nodeKindIcon}><Icon className={`h-3.5 w-3.5 ${visual.tone}`} /></span>
      {kind !== "group" ? <input data-node-title="true" aria-label={kind === "image" ? "图片节点名称" : "节点名称"} className={`${nodeStyles.imageNodeTitle} nodrag`} value={title} maxLength={80} onChange={event => patchNode(nodeId, { title: event.target.value })} /> : <span className="min-w-0 flex-1 truncate font-bold">{title}</span>}
      <span className={nodeStyles.headerMeta}>{kind === "image" || kind === "video" || referenceVideo ? metadata : metadata || visual.label}</span>
      {status === "running" ? <LoaderCircle className="h-4 w-4 animate-spin text-[#8aaeff]" /> : null}
      {status === "completed" ? <span className="h-2 w-2 rounded-full bg-[#22c55e] shadow-[0_0_0_4px_rgba(34,197,94,.12)]" /> : null}
      {status === "submitted" ? <span className="h-2 w-2 rounded-full bg-[#f59e0b] shadow-[0_0_0_4px_rgba(245,158,11,.12)]" /> : null}
      <button
        type="button"
        onClick={() => removeNode(nodeId)}
        className={`nodrag flex h-6 w-6 items-center justify-center rounded-[6px] opacity-0 transition group-hover:opacity-100 focus:opacity-100 ${darkMode ? "text-white/32 hover:bg-white/8 hover:text-white" : "text-[#9aa5b4] hover:bg-[#f1f4f8] hover:text-[#273142]"}`}
        title="删除节点"
        aria-label="删除节点"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  const { darkMode } = useCanvasActions();
  return <span className={`text-[11px] font-bold ${darkMode ? "text-white/42" : "text-[#7d8998]"}`}>{children}</span>;
}

function CanvasSelect({
  value,
  onChange,
  children,
  title,
}: {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  title: string;
}) {
  const { darkMode } = useCanvasActions();
  return (
    <label className="nodrag min-w-0 flex-1">
      <span className="sr-only">{title}</span>
      <select
        aria-label={title}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-9 w-full rounded-[7px] border px-2.5 text-xs font-bold outline-none transition focus:border-[#6f9cff] ${darkMode ? "border-white/10 bg-[#191b20] text-white/82 hover:border-white/18" : "border-[#dde4ec] bg-[#f8fafc] text-[#344054] hover:border-[#c9d3df]"}`}
      >
        {children}
      </select>
    </label>
  );
}

function CanvasTextarea({
  value,
  onCommit,
  placeholder,
  className,
  autoFocus = false,
  initialCaret,
}: {
  value: string;
  onCommit: (value: string) => void;
  placeholder: string;
  className: string;
  autoFocus?: boolean;
  initialCaret?: number;
}) {
  const [draft, setDraft] = useState(value);
  const composingRef = useRef(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (initialCaret !== undefined) editorRef.current?.setSelectionRange(initialCaret, initialCaret);
  }, [initialCaret]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!composingRef.current) setDraft(value);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [value]);

  return (
    <textarea
      ref={editorRef}
      autoFocus={autoFocus}
      aria-label={placeholder}
      value={draft}
      onChange={(event) => {
        const nextValue = event.target.value;
        setDraft(nextValue);
        if (!composingRef.current) onCommit(nextValue);
      }}
      onCompositionStart={(event) => {
        composingRef.current = true;
        event.stopPropagation();
      }}
      onCompositionUpdate={(event) => event.stopPropagation()}
      onCompositionEnd={(event) => {
        composingRef.current = false;
        const nextValue = event.currentTarget.value;
        setDraft(nextValue);
        onCommit(nextValue);
        event.stopPropagation();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
      onBeforeInput={(event) => event.stopPropagation()}
      onBlur={() => {
        if (!composingRef.current) onCommit(draft);
      }}
      placeholder={placeholder}
      className={className}
    />
  );
}

function StatusMessage({ data }: { data: CanvasNodeData }) {
  const { darkMode } = useCanvasActions();
  if (data.status !== "running" && !data.error && !data.imageWarning) return null;
  return (
    <div className={`mt-3 flex items-start gap-2 text-xs leading-5 ${data.error ? "text-[#ef4444]" : darkMode ? "text-white/58" : "text-[#64748b]"}`}>
      {data.status === "running" ? <LoaderCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" /> : null}
      <span>{data.kind === "video" ? getPublicVideoErrorMessage(data.error, "正在生成，请保持页面开启。") : data.error || data.imageWarning || (data.imageProgress ? `机位任务 ${data.imageProgress.done}/${data.imageProgress.total} 已处理，请保持页面开启。` : "正在生成，请保持页面开启。")}</span>
    </div>
  );
}

function useCanvasMenuDismiss(open: boolean, onClose: () => void) {
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof window.Node) || menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    // Capture outside presses even when canvas controls stop propagation.
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return { menuRef, triggerRef };
}

function CanvasContextMenu({ position, viewportRef, canPaste, onPaste }: { position: CanvasPosition; viewportRef: React.RefObject<HTMLDivElement | null>; canPaste: boolean; onPaste: () => void }) {
  const {
    darkMode,
    connectionOrigin,
    connectionCount,
    insertNode,
    openMediaPicker,
    closeContextMenu,
  } = useCanvasActions();
  const { menuRef } = useCanvasMenuDismiss(true, closeContextMenu);
  const { x, y, zoom } = useViewport();
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const canvas = viewportRef.current;
    if (!menu || !canvas) return;
    menu.showPopover?.();
    const place = () => {
      const area = canvas.getBoundingClientRect();
      menu.style.maxHeight = `${Math.max(0, area.height - 24)}px`;
      const left = area.left + x + position.x * zoom;
      const top = area.top + y + position.y * zoom;
      menu.style.left = `${Math.max(area.left + 12, Math.min(left, area.right - menu.offsetWidth - 12))}px`;
      menu.style.top = `${Math.max(area.top + 12, Math.min(top, area.bottom - menu.offsetHeight - 12))}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [menuRef, position, viewportRef, x, y, zoom]);
  useLayoutEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>("button[role='menuitem']:not(:disabled)")?.focus({ preventScroll: true });
  }, [menuRef, position]);
  const items: Array<{
    label: string;
    icon: ComponentType<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      label: "文本节点",
      icon: FileText,
      onClick: () => insertNode("text", position),
    },
    {
      label: "上传素材",
      icon: Upload,
      onClick: () => openMediaPicker(position),
    },
    {
      label: "AI 图片",
      icon: Sparkles,
      onClick: () => insertNode("image", position),
    },
    {
      label: "AI 视频",
      icon: Video,
      onClick: () => insertNode("video", position),
    },
    { label: "AI 音频", icon: Music2, onClick: () => insertNode("audio", position) },
    { label: "创作脚本", icon: FileText, onClick: () => insertNode("script", position) },
    { label: "分镜", icon: Clapperboard, onClick: () => insertNode("storyboard", position) },
    { label: "视频合成", icon: Scissors, onClick: () => insertNode("video-clip", position) },
  ].filter((item) => {
    if (connectionOrigin === "source") return item.label !== "上传素材";
    if (connectionOrigin === "target") return item.label === "文本节点" || item.label === "AI 图片";
    return true;
  });

  return (
    <div
      ref={menuRef}
      popover="manual"
      className={`${nodeStyles.contextMenu} ${nodeStyles.createNodeMenu} qyh-canvas-context-menu nodrag nowheel`}
      data-theme={darkMode ? "dark" : "light"}
      role="menu"
      aria-label="新建节点"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={event => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation();
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[role='menuitem']:not(:disabled)"));
        if (!items.length) return;
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const index = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[index]?.focus();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className={nodeStyles.contextMenuHeader}>
        <span>
          {connectionOrigin
            ? connectionCount > 1
              ? `创建并连接 ${connectionCount} 个节点`
              : "创建并连接"
            : "新建节点"}
        </span>
        <button
          type="button"
          onClick={closeContextMenu}
          className={nodeStyles.contextMenuClose}
          title="关闭"
          aria-label="关闭菜单"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className={nodeStyles.contextMenuItems}>
        {!connectionOrigin && <><button type="button" role="menuitem" disabled={!canPaste} className={nodeStyles.contextMenuItem} onClick={onPaste}><span className={nodeStyles.contextMenuIcon}><ClipboardPaste /></span><span>粘贴节点</span><kbd>Ctrl+V</kbd></button><div className={nodeStyles.contextMenuDivider} role="separator" /></>}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={item.onClick}
              className={nodeStyles.contextMenuItem}
            >
              <span className={nodeStyles.contextMenuIcon}>
                <Icon />
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CanvasNodeContextMenu({ position, count, canPaste, canCopyImage, canCopyText, onCopy, onPaste, onCopyImage, onCopyText, onDelete, onClose }: {
  position: CanvasPosition;
  count: number;
  canPaste: boolean;
  canCopyImage: boolean;
  canCopyText: boolean;
  onCopy: () => void;
  onPaste: () => void;
  onCopyImage: () => void;
  onCopyText: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { darkMode } = useCanvasActions();
  const { menuRef } = useCanvasMenuDismiss(true, onClose);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(position.x, window.innerWidth - bounds.width - 12))}px`;
    menu.style.top = `${Math.max(12, Math.min(position.y, window.innerHeight - bounds.height - 12))}px`;
    menu.querySelector<HTMLButtonElement>("button[role='menuitem']:not(:disabled)")?.focus({ preventScroll: true });
  }, [menuRef, position]);
  const run = (action: () => void) => { action(); onClose(); };
  return <div ref={menuRef} className={`${nodeStyles.contextMenu} ${nodeStyles.nodeContextMenu} qyh-canvas-node-menu nodrag nopan nowheel`} data-theme={darkMode ? "dark" : "light"} role="menu" aria-label="节点操作" onClick={event => event.stopPropagation()} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); }} onKeyDown={event => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[role='menuitem']:not(:disabled)"));
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const index = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[index]?.focus();
  }}>
    <div className={nodeStyles.contextMenuHeader}><span>{count > 1 ? `已选 ${count} 个节点` : "节点操作"}</span><button type="button" className={nodeStyles.contextMenuClose} onClick={onClose} aria-label="关闭节点菜单"><X size={14} /></button></div>
    <button type="button" role="menuitem" className={nodeStyles.contextMenuItem} onClick={() => run(onCopy)}><span className={nodeStyles.contextMenuIcon}><Copy /></span><span>复制节点</span><kbd>Ctrl+C</kbd></button>
    <button type="button" role="menuitem" className={nodeStyles.contextMenuItem} disabled={!canPaste} onClick={() => run(onPaste)}><span className={nodeStyles.contextMenuIcon}><ClipboardPaste /></span><span>粘贴节点</span><kbd>Ctrl+V</kbd></button>
    <div className={nodeStyles.contextMenuDivider} role="separator" />
    <button type="button" role="menuitem" className={nodeStyles.contextMenuItem} disabled={!canCopyImage} onClick={() => run(onCopyImage)}><span className={nodeStyles.contextMenuIcon}><ImageIcon /></span><span>复制图片</span></button>
    {canCopyText && <button type="button" role="menuitem" className={nodeStyles.contextMenuItem} onClick={() => run(onCopyText)}><span className={nodeStyles.contextMenuIcon}><FileText /></span><span>复制文本</span></button>}
    <div className={nodeStyles.contextMenuDivider} role="separator" />
    <button type="button" role="menuitem" className={nodeStyles.contextMenuItem} data-danger="true" onClick={() => run(onDelete)}><span className={nodeStyles.contextMenuIcon}><Trash2 /></span><span>删除节点</span><kbd>Delete</kbd></button>
  </div>;
}

function ConnectionHandle({ type, position, onActivate, expanded, top, triggerRef }: {
  type: "source" | "target";
  position: Position;
  onActivate?: () => void;
  expanded?: boolean;
  top?: number | string;
  triggerRef?: React.Ref<HTMLDivElement>;
}) {
  const nodeId = useNodeId();
  const updateNodeInternals = useContext(CanvasMeasureContext);
  const pressRef = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const handleStyle = {
      ...(top === undefined ? {} : { top }),
      "--qyh-handle-dot-anchor-x": position === Position.Left ? "var(--qyh-handle-anchor-left)" : "var(--qyh-handle-anchor-right)",
  } as CSSProperties;

  useEffect(() => {
    if (nodeId) {
      updateNodeInternals(nodeId);
    }
  }, [nodeId, position, type, top, updateNodeInternals]);

  return (
    <Handle
      ref={triggerRef}
      type={type}
      position={position}
      className="qyh-flow-handle"
      style={handleStyle}
      aria-label={onActivate ? "创建下游节点" : type === "source" ? "拖动以创建连接" : "连接到此节点"}
      title={onActivate ? "点击继续创作，拖动创建连接" : type === "source" ? "拖动创建连接" : "连接输入"}
      {...(onActivate ? {
        role: "button",
        tabIndex: 0,
        "aria-expanded": expanded,
        onClick: (event: React.MouseEvent<HTMLDivElement>) => {
          event.stopPropagation();
          const press = pressRef.current;
          if (!press || (!press.dragged && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5)) onActivate();
          pressRef.current = null;
        },
        onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            onActivate();
          }
        },
      } : {})}
      onPointerDown={(event) => {
        pressRef.current = { x: event.clientX, y: event.clientY, dragged: false };
      }}
      onPointerMove={(event) => {
        const press = pressRef.current;
        if (press && event.buttons && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 5) press.dragged = true;
      }}
      onPointerCancel={() => { pressRef.current = null; }}
    >
      <span className="qyh-flow-handle-button" aria-hidden="true"><Plus /></span>
    </Handle>
  );
}

function VideoInputHandles({ counts, limits }: { counts: { text: number; image: number; video: number }; limits?: { text?: number; image?: number; video?: number } }) {
  const zoom = useStore(state => state.transform[2]);
  const nodeId = useNodeId();
  const node = useInternalNode<CanvasNode>(nodeId ?? "");
  const updateNodeInternals = useContext(CanvasMeasureContext);
  const imageConnecting = useConnection<CanvasNode, boolean>(connection => connection.inProgress && connection.fromHandle?.type === "source" && canvasVideoTargetHandle(connection.fromNode?.data) === "image");
  const maxOffset = node?.measured.height ? Math.max(0, (node.measured.height - 28) / 2 - 24) : Infinity;
  const offset = Math.min(32 / Math.max(zoom, .2), maxOffset);
  useEffect(() => {
    if (!nodeId) return;
    const timer = window.setTimeout(() => updateNodeInternals(nodeId), 90);
    return () => window.clearTimeout(timer);
  }, [nodeId, offset, updateNodeInternals]);
  const items = [
    { key: "text", id: undefined, label: "文本", Icon: FileText, count: counts.text, limit: limits?.text, offset: -offset },
    { key: "image", id: "image", label: "图片", Icon: ImageIcon, count: counts.image, limit: limits?.image, offset: 0 },
    { key: "video", id: "video", label: "视频", Icon: Play, count: counts.video, limit: limits?.video, offset },
  ];
  return <>{items.map(item => <Handle key={item.key} id={item.id} type="target" position={Position.Left} className={nodeStyles.videoInputHandle} data-image-connecting={item.key === "image" && imageConnecting || undefined} style={{ top: `calc(50% + ${14 + item.offset}px)`, "--video-port-scale": 1 / Math.max(zoom, .2) } as CSSProperties} aria-label={`连接${item.label}参考`} title={`连接${item.label}参考`}>
    <span className={nodeStyles.videoInputLabel}><item.Icon size={13} /><span>{item.label}</span><span>{item.count}{item.limit === undefined ? "" : `/${item.limit}`}</span></span>
  </Handle>)}</>;
}

function CanvasNodeOutput({ id, data, selectedClass, onDimensions, onPreviewRatioChange, referenceToolbarBelow }: { referenceToolbarBelow?: boolean; id: string; data: CanvasNodeData; selectedClass: string; onDimensions: (width: number, height: number, source: string | undefined) => void; onPreviewRatioChange: (ratio: string | undefined) => void }) {
  const { patchNode, previewNode, extractFrame, addImageReference, uploadVideoReference, openVideoLibrary, cancelVideo, replaceMedia, duplicateNode, downloadNode, removeNode, createBranch } = useCanvasActions();
  const { getNode, getNodes, getEdges } = useReactFlow<CanvasNode, CanvasEdge>();
  const [naturalSize, setNaturalSize] = useState<{ source: string; width: number; height: number }>();
  const [referenceSize, setReferenceSize] = useState<{ source: string; width: number; height: number }>();
  const [duration, setDuration] = useState(0); const [extracting, setExtracting] = useState(false);
  const isMedia = data.kind === "media"; const isVideo = ["video", "video-clip"].includes(data.kind) || isMedia && Boolean(data.mimeType?.startsWith("video/")); const isAudio = data.kind === "audio" || isMedia && Boolean(data.mimeType?.startsWith("audio/"));
  const referenceVideo = isMedia && isVideo;
  const isGeneratedVideo = data.kind === "video" || data.kind === "video-clip";
  const results = isVideo ? data.videoUrls?.length ? data.videoUrls : data.videoUrl ? [data.videoUrl] : [] : isAudio ? data.audioUrls ?? [] : data.imageUrls ?? [];
  const index = getCanvasImageIndex(data.activeImageIndex, results.length); const source = isVideo ? getCanvasSelectedVideoSource(data) : isMedia ? data.source : results[index]; const busy = data.status === "running" || data.status === "submitted";
  const resultDimensions = naturalSize?.source === source ? naturalSize : referenceVideo ? data.mediaDimensions : undefined;
  const needsReference = (data.kind === "image" || data.kind === "video") && Boolean(data.inputCount) && canvasPreviewNeedsReferenceDimensions(data, resultDimensions);
  const reference = needsReference ? orderedCanvasReferences(collectInputs(id, getNodes(), getEdges()).assets, data).find(ref => ref.mimeType.startsWith("image/")) : undefined;
  const referenceSource = reference?.source;
  const referenceDimensions = reference ? getNode(reference.id)?.data.mediaDimensions : undefined;
  useEffect(() => {
    if (!referenceSource || referenceDimensions) return;
    let live = true;
    void readUploadedImageDimensions(referenceSource).then(size => { if (live && size) setReferenceSize({ source: referenceSource, ...size }); });
    return () => { live = false; };
  }, [referenceSource, referenceDimensions]);
  const previewRatio = getCanvasNodePreviewRatio(data, resultDimensions, referenceDimensions ?? (referenceSize?.source === referenceSource ? referenceSize : undefined));
  useEffect(() => { onPreviewRatioChange(previewRatio); }, [onPreviewRatioChange, previewRatio]);
  const recordDimensions = (width: number, height: number) => {
    if (source && width > 0 && height > 0) setNaturalSize({ source, width, height });
    if (referenceVideo && width > 0 && height > 0 && (data.mediaDimensions?.width !== width || data.mediaDimensions.height !== height)) patchNode(id, { mediaDimensions: { width, height } });
    onDimensions(width, height, source);
  };
  const Icon = isVideo ? Film : isAudio ? Music2 : data.kind === "script" || data.kind === "storyboard" ? Clapperboard : isMedia ? ImageIcon : Sparkles;
  const changeResult = (next: number) => patchNode(id, { activeImageIndex: next, ...(isVideo ? { videoUrl: results[next] } : {}) });
  const extract = async (time: number, player?: HTMLVideoElement) => { if (!source || extracting) return; setExtracting(true); try { await extractFrame(id, source, time, player); } finally { setExtracting(false); } };
  return <div className={`${nodeStyles.mediaSurface} ${data.kind === "image" ? nodeStyles.imageSurface : ""} ${data.kind === "video" ? nodeStyles.videoSurface : ""} ${selectedClass}`} data-connection-surface="true" data-video-surface={data.kind === "video" || undefined} data-reference-video-surface={referenceVideo || undefined} data-generated-video-node={isGeneratedVideo || undefined} data-natural-video={isVideo && Boolean(source)} data-natural-image={isMedia && !isVideo && !isAudio && Boolean(source)}>
    <div className={previewRatio ? nodeStyles.ratioPreview : undefined} data-connection-anchor="true" data-preview-ratio={previewRatio} style={previewRatio ? { "--canvas-preview-ratio": previewRatio } as CSSProperties : undefined}>
    {data.kind === "script" || data.kind === "storyboard" ? <div className={nodeStyles.shotSummary}>{data.rows?.length ? <><strong>{data.rows.length} 个镜头 · {data.rows.reduce((sum, row) => sum + row.durationSeconds, 0)}s</strong><ol>{data.rows.map(row => <li key={row.id}><span>{row.shotNumber.toString().padStart(2, "0")} · {row.durationSeconds}s</span><p>{row.plotDescription || row.imageGenerationPrompt || "待完善镜头描述"}</p>{row.dialogue && <small>{row.dialogue}</small>}</li>)}</ol></> : <><Icon size={28} /><strong>{data.text || "脚本与分镜"}</strong><p>选中节点，在下方生成或编辑分镜表，再拆分为图片与视频节点。</p></>}</div> : source ? <CanvasMediaFrame key={source} source={source} title={data.fileName || data.title} video={isVideo} audio={isAudio} draggableVideo={isVideo} onPreview={() => previewNode(id)} onDimensions={recordDimensions} onVideoMetadata={setDuration} onCaptureFrame={isVideo ? player => void extract(player.currentTime, player) : undefined} capturingFrame={extracting} referenceVideo={referenceVideo} onChooseReference={referenceVideo ? () => replaceMedia(id) : data.kind === "video" && !busy ? () => openVideoLibrary(id) : undefined} history={data.generationHistory?.map((job, index) => ({ id: job.id, label: `第 ${index + 1} 次 · ${new Date(job.createdAt).toLocaleString("zh-CN")}` }))} activeHistoryId={data.jobId} onSelectHistory={jobId => { const job = data.generationHistory?.find(item => item.id === jobId); if (job) patchNode(id, jobNodePatch(job, data)); }} /> : data.kind === "image" ? <div className={nodeStyles.emptyImage}>
      <div className={nodeStyles.imagePlaceholder} aria-hidden="true"><Mountain size={64} fill="currentColor" strokeWidth={0} /><Circle size={10} fill="currentColor" strokeWidth={0} /></div>
      <div className={nodeStyles.imageSuggestions}><span>尝试：</span><button type="button" className="nodrag" disabled={busy} onClick={() => addImageReference(id)}><Upload size={16} />图生图</button><button type="button" className="nodrag" disabled={busy} onClick={() => addImageReference(id, "upscale")}><Maximize2 size={16} />图片高清</button></div>
    </div> : data.kind === "video" ? <div className={nodeStyles.emptyVideo}>
      <button type="button" className="nodrag nopan" disabled={busy} onClick={() => uploadVideoReference(id)}><Upload size={16} />上传视频</button>
      <button type="button" className="nodrag nopan" disabled={busy} onClick={() => openVideoLibrary(id)}><Folder size={16} />从素材库选择</button>
    </div> : <div className={nodeStyles.emptyOutput}><Icon size={35} strokeWidth={1.2} /><strong>{getNodeTitle(data.kind)}</strong><span>{data.prompt || "选中节点，在下方描述创作要求与设置参数"}</span></div>}
    </div>
    {busy || data.status === "error" ? <div className={nodeStyles.statusOverlay} role="status" aria-live="polite">{busy ? <LoaderCircle size={28} className="animate-spin" /> : <X size={28} />}<strong>{busy ? data.stageLabel || "正在制作" : "生成未完成"}</strong><span>{data.error ? isGeneratedVideo && !data.jobId?.startsWith(symphonyPrefix) ? getPublicVideoErrorMessage(data.error, "视频生成失败，请稍后重试。") : data.error : data.imageProgress ? `已处理 ${data.imageProgress.done} / ${data.imageProgress.total}` : "任务会自动更新，可重新打开画布查看结果。"}</span>{busy && data.stageLabel === "需要人工处理" && <a className="nodrag nopan underline" href="/workspace/tk-videos" target="_blank" rel="noreferrer">打开商家任务工作台</a>}{busy && <div className={nodeStyles.statusTrack} />}{busy && data.kind === "video" && (!data.jobId?.startsWith(symphonyPrefix) || data.stageLabel?.startsWith("排队中") || data.stageLabel === "已预留执行位置") && <button type="button" className={`${nodeStyles.cancelGeneration} nodrag nopan`} onClick={event => { event.stopPropagation(); void cancelVideo(id); }}>{data.jobId?.startsWith(symphonyPrefix) ? "撤回提交" : "取消生成"}</button>}</div> : null}
    {isGeneratedVideo && results.length > 1 && <div className={`${nodeStyles.resultPager} ${nodeStyles.videoResultPager} nodrag nopan nowheel`} aria-label="视频生成结果切换" onPointerDown={event => event.stopPropagation()}><button type="button" aria-label="查看上一项结果" onClick={() => changeResult((index - 1 + results.length) % results.length)}><ChevronLeft size={13} /></button><span>{index + 1} / {results.length}</span><button type="button" aria-label="查看下一项结果" onClick={() => changeResult((index + 1) % results.length)}><ChevronRight size={13} /></button></div>}
    {referenceVideo && referenceToolbarBelow !== undefined && <ReferenceVideoToolbar nodeId={id} below={referenceToolbarBelow} duration={duration} extracting={extracting} onExtract={extract}
      note={data.prompt ?? ""} onNote={prompt => patchNode(id, { prompt })} onAnalyze={() => createBranch(id, "text")}
      onDuplicate={() => duplicateNode(id)} onDelete={() => removeNode(id)} onDownload={() => downloadNode(id)} onPreview={() => previewNode(id)} />}
    {!isVideo && !(isMedia && data.mimeType?.startsWith("image/")) && (data.kind !== "image" || results.length > 1) && <div className={`${nodeStyles.nodeFooter} nodrag`}><span>{isMedia ? data.fileName || "上传素材" : data.kind === "script" || data.kind === "storyboard" ? "分镜表可在下方设置中编辑" : modeLabels[data.generationMode ?? ""] || nodeVisuals[data.kind].label}</span>{results.length > 1 ? <div className={nodeStyles.resultPager} aria-label="生成结果切换"><button type="button" aria-label="查看上一项结果" onClick={() => changeResult((index - 1 + results.length) % results.length)}><ChevronLeft size={13} /></button><span>{index + 1} / {results.length}</span><button type="button" aria-label="查看下一项结果" onClick={() => changeResult((index + 1) % results.length)}><ChevronRight size={13} /></button></div> : <span>{data.inputCount ?? 0} 个参考</span>}</div>}
  </div>;
}

function CanvasNodeCard({ id, data, selected }: NodeProps<CanvasNode>) {
  const { darkMode, moveNodes, patchNode, previewNode, duplicateNode, downloadNode, copyNodeText, replaceMedia, removeNode, createBranch, openImageErase, openImageCrop, showNodeSettings, uploadVideoReference, addImageReference } = useCanvasActions();
  const { getNode, getNodes, getZoom } = useReactFlow<CanvasNode, CanvasEdge>();
  const viewportY = useStore(useCallback(state => selected ? state.transform[1] : 0, [selected]));
  const viewportZoom = useStore(useCallback(state => selected ? state.transform[2] : 1, [selected]));
  const updateNodeInternals = useContext(CanvasMeasureContext);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const closeBranchMenu = useCallback(() => setBranchMenuOpen(false), []);
  const { menuRef: branchMenuRef, triggerRef: branchTriggerRef } = useCanvasMenuDismiss(branchMenuOpen, closeBranchMenu);
  const [textEditOffset, setTextEditOffset] = useState<number | null>(null);
  const editingText = textEditOffset !== null;
  useEffect(() => {
    if (selected) return () => setTextEditOffset(null);
  }, [selected]);
  const [metadata, setMetadata] = useState<{ source: string | undefined; value: string }>();
  const currentImageSource = getCanvasSelectedImage(data)?.source;
  const referenceVideo = data.kind === "media" && Boolean(data.mimeType?.startsWith("video/"));
  const [previewRatio, setPreviewRatio] = useState(() => getCanvasNodePreviewRatio(data, referenceVideo ? data.mediaDimensions : undefined));
  const cardRef = useRef<HTMLElement>(null);
  const [isLongPressPending, setIsLongPressPending] = useState(false);
  const [isLongPressMoving, setIsLongPressMoving] = useState(false);
  const pressStateRef = useRef<{
    active: boolean;
    element: HTMLElement;
    latestX: number;
    latestY: number;
    origins: Array<{ id: string; position: CanvasPosition }>;
    pointerId: number;
    startX: number;
    startY: number;
    timer: number | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const moveFrameRef = useRef<number | null>(null);
  const queuedPositionsRef = useRef<Array<{ id: string; position: CanvasPosition }> | null>(null);
  const canReceiveInput = data.kind !== "media" || Boolean(currentImageSource);
  const hasOutput = !["video", "video-clip", "audio"].includes(data.kind) || Boolean(data.videoUrl || data.videoReference?.source || data.audioUrls?.length);
  const canBranch = data.kind === "video" || hasOutput;
  const hasImage = Boolean(data.imageUrls?.length || (data.kind === "media" && data.mimeType?.startsWith("image/") && data.source));
  const hasPreview = data.kind === "text" ? Boolean(canvasTextContent(data)) : Boolean(data.source || data.imageUrls?.length || data.videoUrl || data.videoReference?.source || data.audioUrls?.length || data.rows?.length || data.text || data.prompt);
  const soloSelected = selected && (data.selectedCount ?? 1) <= 1;
  const nodeTop = (getNode(id)?.position.y ?? 0) * viewportZoom + viewportY;
  const nodeBottom = nodeTop + (getNode(id)?.measured?.height ?? 216) * viewportZoom;
  const compactComposer = usesCompactCanvasComposer(data);
  const nodeWidth = data.kind === "image" ? nodeStyles.imageNode : "";
  const selectedClass = selected ? "qyh-node-selected" : "";
  const surfaceClass = darkMode
    ? "border-white/10 bg-[#232528] text-white shadow-[0_18px_46px_rgba(0,0,0,.30)]"
    : "border-[#dfe5ec] bg-white text-[#182230] shadow-[0_16px_38px_rgba(68,84,112,.12)]";

  const queueNodeMoves = (updates: Array<{ id: string; position: CanvasPosition }>) => {
    queuedPositionsRef.current = updates;
    if (moveFrameRef.current !== null) return;
    moveFrameRef.current = window.requestAnimationFrame(() => {
      moveFrameRef.current = null;
      const nextPositions = queuedPositionsRef.current;
      queuedPositionsRef.current = null;
      if (nextPositions) moveNodes(nextPositions);
    });
  };

  const flushNodeMove = () => {
    if (moveFrameRef.current !== null) window.cancelAnimationFrame(moveFrameRef.current);
    moveFrameRef.current = null;
    const nextPositions = queuedPositionsRef.current;
    queuedPositionsRef.current = null;
    if (nextPositions) moveNodes(nextPositions);
  };

  const getMovedPositions = (
    state: NonNullable<typeof pressStateRef.current>,
    deltaX: number,
    deltaY: number,
  ) => {
    const currentZoom = Math.max(getZoom(), 0.2);
    return state.origins.map((origin) => ({
      id: origin.id,
      position: {
        x: origin.position.x + deltaX / currentZoom,
        y: origin.position.y + deltaY / currentZoom,
      },
    }));
  };

  const finishLongPress = (event: React.PointerEvent<HTMLElement>, cancelled = false) => {
    const state = pressStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    if (state.timer !== null) window.clearTimeout(state.timer);
    if (state.active) flushNodeMove();
    if (state.element.hasPointerCapture(state.pointerId)) state.element.releasePointerCapture(state.pointerId);
    if (state.active) {
      suppressClickRef.current = true;
      event.preventDefault();
      event.stopPropagation();
    }
    pressStateRef.current = null;
    setIsLongPressPending(false);
    setIsLongPressMoving(false);
    if (cancelled) suppressClickRef.current = state.active;
  };

  useEffect(() => () => {
    const state = pressStateRef.current;
    if (state && state.timer !== null) window.clearTimeout(state.timer);
    if (moveFrameRef.current !== null) window.cancelAnimationFrame(moveFrameRef.current);
  }, []);

  useEffect(() => { updateNodeInternals(id); }, [id, soloSelected, updateNodeInternals]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    const content = card?.querySelector<HTMLElement>("[data-connection-anchor]");
    if (!card || !content) return;
    let previous = Number.NaN;
    const updateAnchor = () => {
      const cardBounds = card.getBoundingClientRect();
      const contentBounds = content.getBoundingClientRect();
      const zoom = getZoom();
      if (!contentBounds.height || !zoom) return;
      const center = (contentBounds.top - cardBounds.top + contentBounds.height / 2) / zoom;
      if (Number.isFinite(previous) && Math.abs(center - previous) < 0.05) return;
      previous = center;
      card.style.setProperty("--canvas-output-center", `${center}px`);
      updateNodeInternals(id);
    };
    const observer = new ResizeObserver(updateAnchor);
    observer.observe(card);
    observer.observe(content);
    updateAnchor();
    return () => observer.disconnect();
  }, [id, data.kind, getZoom, updateNodeInternals]);

  return (
    <article
      ref={cardRef}
      data-kind={data.kind}
      data-reference-video={referenceVideo || undefined}
      data-visual-node={data.kind === "image" || data.kind === "video" ? "true" : undefined}
      style={{ "--canvas-visual-node-scale": getCanvasPreviewNodeWidth(previewRatio) / 320 } as CSSProperties}
      data-image-theme={data.kind === "image" ? darkMode ? "dark" : "light" : undefined}
      data-selected={selected}
      data-pressing={isLongPressPending ? "true" : "false"}
      data-moving={isLongPressMoving ? "true" : "false"}
      className={`${nodeStyles.card} qyh-flow-node-card nopan group ${isLongPressMoving ? "cursor-grabbing" : isLongPressPending ? "cursor-grab" : "cursor-pointer"} ${nodeWidth}`}
      onDragStart={(event) => event.preventDefault()}
      onPointerDownCapture={() => { suppressClickRef.current = false; }}
      onClick={(event) => {
        if (!suppressClickRef.current) return;
        suppressClickRef.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const target = event.target;
        const video = target instanceof HTMLVideoElement ? target : target instanceof Element ? target.closest("[data-video-interaction-surface]")?.parentElement?.querySelector<HTMLVideoElement>("video") ?? null : null;
        if (video) {
          if (!video.closest('[data-video-draggable="true"]')) return;
          const bounds = video.getBoundingClientRect();
          // Leave the native play, seek, volume and full-screen strip independent.
          if (video.controls && event.clientY >= bounds.bottom - Math.min(64, bounds.height * .45)) return;
        }
        if (
          target instanceof Element
          && target.closest("button, a, input, textarea, select, summary, audio, [contenteditable]:not([contenteditable='false']), .react-flow__handle, [role='button']")
        ) return;
        const node = getNode(id);
        if (!node) return;
        const selectedNodes = selected ? getNodes().filter((item) => item.selected) : [];
        const draggedNodes = selectedNodes.length > 1 ? selectedNodes : [node];
        suppressClickRef.current = false;
        const element = event.currentTarget;
        // A simple click must still reach the native video player. Capture only once dragging starts.
        if (!video) element.setPointerCapture(event.pointerId);
        const state = {
          active: false,
          element,
          latestX: event.clientX,
          latestY: event.clientY,
          origins: draggedNodes.map((item) => ({ id: item.id, position: { ...item.position } })),
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          timer: null as number | null,
        };
        setIsLongPressPending(true);
        state.timer = window.setTimeout(() => {
          if (pressStateRef.current !== state) return;
          if (!state.element.hasPointerCapture(state.pointerId)) state.element.setPointerCapture(state.pointerId);
          state.active = true;
          state.timer = null;
          setIsLongPressPending(false);
          setIsLongPressMoving(true);
          const deltaX = state.latestX - state.startX;
          const deltaY = state.latestY - state.startY;
          if (Math.hypot(deltaX, deltaY) > 2) {
            queueNodeMoves(getMovedPositions(state, deltaX, deltaY));
          }
        }, NODE_LONG_PRESS_MS);
        pressStateRef.current = state;
      }}
      onPointerMove={(event) => {
        const state = pressStateRef.current;
        if (!state || state.pointerId !== event.pointerId) return;
        state.latestX = event.clientX;
        state.latestY = event.clientY;
        const deltaX = event.clientX - state.startX;
        const deltaY = event.clientY - state.startY;
        // 长按等待期间：若位移超过阈值，立即提前激活拖拽（消除快速拖动时的首帧延迟）
        if (!state.active) {
          if (Math.hypot(deltaX, deltaY) > 6) {
            if (state.timer !== null) {
              window.clearTimeout(state.timer);
              state.timer = null;
            }
            state.active = true;
            if (!state.element.hasPointerCapture(state.pointerId)) state.element.setPointerCapture(state.pointerId);
            setIsLongPressPending(false);
            setIsLongPressMoving(true);
          } else {
            return;
          }
        }
        event.preventDefault();
        event.stopPropagation();
        queueNodeMoves(getMovedPositions(state, deltaX, deltaY));
      }}
      onPointerUp={(event) => finishLongPress(event)}
      onPointerCancel={(event) => finishLongPress(event, true)}
    >
      {data.kind === "video" ? <VideoInputHandles counts={data.videoInputCounts ?? { text: 0, image: 0, video: 0 }} limits={data.videoInputLimits} /> : canReceiveInput ? <ConnectionHandle type="target" position={Position.Left} top="var(--canvas-output-center, calc(50% + 14px))" /> : null}
      {(data.isVideoFrame || data.isCroppedImage) && <Handle id={VIDEO_FRAME_HANDLE} type="target" position={Position.Left} isConnectable={false} className={nodeStyles.frameOriginHandle} />}
      {canBranch ? <ConnectionHandle type="source" position={Position.Right} top="var(--canvas-output-center, calc(50% + 14px))" triggerRef={branchTriggerRef} onActivate={() => setBranchMenuOpen(value => !value)} expanded={branchMenuOpen} /> : null}
      <NodeHeader nodeId={id} kind={data.kind} title={data.title || getNodeTitle(data.kind)} status={data.status} metadata={data.kind === "image" && metadata?.source !== currentImageSource ? undefined : metadata?.value} referenceVideo={referenceVideo} />
      {soloSelected && !referenceVideo && (data.kind !== "image" || hasImage) && <NodeToolbar nodeId={id} isVisible position={nodeTop < 56 ? Position.Bottom : Position.Top} offset={nodeTop < 56 ? (compactComposer ? 226 : 346) : data.kind === "video" ? 4 : 14} className={`${nodeStyles.nodeToolbar} ${data.kind === "video" ? nodeStyles.videoToolbar : ""}`}>
        {data.kind === "video" ? <>
          <button type="button" disabled={!data.videoUrl && !data.videoReference?.source} title="使用当前视频作为参考，编辑提示词后手动生成" onClick={() => {
            if (data.videoUrl && data.videoReference?.source !== data.videoUrl) patchNode(id, { videoReference: { name: `${data.title}.mp4`, mimeType: canvasVideoMimeType(data.videoUrl), source: data.videoUrl }, generationMode: undefined });
            showNodeSettings(id);
            window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-node-composer="true"] [data-node-prompt]')?.focus());
          }}><Sparkles size={14} /><span>AI 编辑</span></button>
          <button type="button" disabled title="视频修复暂未接入"><Wrench size={14} /><span>修复问题</span></button>
          <button type="button" disabled title="视频续写暂未接入"><Clock3 size={14} /><span>延长</span></button>
          <button type="button" aria-label="下载节点内容" title="下载当前视频" disabled={!data.videoUrl && !data.videoReference?.source} onClick={() => downloadNode(id)}><Download size={15} /></button>
          <button type="button" aria-label="放大查看节点" title="预览当前视频" disabled={!data.videoUrl && !data.videoReference?.source} onClick={() => previewNode(id)}><ArrowUpRight size={15} /></button>
          <details className={nodeStyles.videoMore}><summary aria-label="更多节点操作"><MoreHorizontal size={16} /></summary><div>{data.videoReference && <><button type="button" onClick={() => uploadVideoReference(id)}>替换参考视频</button><button type="button" onClick={() => patchNode(id, { videoReference: undefined, generationMode: undefined })}>移除参考视频</button></>}<button type="button" onClick={() => duplicateNode(id)}>复制节点</button><button type="button" onClick={() => removeNode(id)}>删除节点</button></div></details>
        </> : <>
        {hasImage && canvasImageShortcuts.map(item => <Fragment key={item.id}>
          <button type="button" aria-label={`创建${item.label}节点`} title={`${item.label}：创建带参考的新节点，不自动生成`} onClick={() => createBranch(id, "image", item.id)}>{item.id === "lighting" ? <Sun size={15} /> : item.id === "angles" ? <Layers3 size={15} /> : item.id === "detail" ? <Maximize2 size={15} /> : <ImageIcon size={15} />}<span>{item.id === "detail" ? "高清" : item.label}</span></button>
          {item.id === "lighting" && <><button type="button" aria-label="裁剪图片" onClick={() => openImageCrop(id)}><Crop size={15} /><span>裁剪</span></button><button type="button" aria-label="消除" title="涂抹后消除或修改图片内容" onClick={() => openImageErase(id)}><Eraser size={15} /><span>消除</span></button></>}
        </Fragment>)}
        {data.kind === "text" && <><button type="button" aria-label="编辑节点文本" aria-pressed={editingText} disabled={data.status === "running" || data.status === "submitted"} onClick={() => { showNodeSettings(id); setTextEditOffset(offset => offset === null ? 0 : null); }}><Pencil size={15} /><span>编辑</span></button><button type="button" aria-label="复制节点文本" onClick={() => copyNodeText(id)}><Copy size={15} /></button></>}
        {data.kind === "media" && <button type="button" aria-label="替换节点素材" title="替换素材，保留连线" onClick={() => replaceMedia(id)}><Upload size={15} /></button>}
        {hasImage && <span className={nodeStyles.toolbarSeparator} />}
        <button type="button" aria-label="展开节点参数" title="节点参数" onClick={() => showNodeSettings(id)}><SlidersHorizontal size={15} /></button>
        <button type="button" aria-label="放大查看节点" title="预览" disabled={!hasPreview} onClick={() => previewNode(id)}><Maximize2 size={15} /></button>
        <button type="button" aria-label="复制节点" title="复制节点（不运行生成）" onClick={() => duplicateNode(id)}><Copy size={15} /></button>
        <button type="button" aria-label="下载节点内容" title="下载节点全部结果" disabled={!hasPreview} onClick={() => downloadNode(id)}><Download size={15} /></button>
        </>}
      </NodeToolbar>}
      {branchMenuOpen && canBranch && <NodeToolbar nodeId={id} isVisible position={Position.Right} offset={17}>
        <div ref={branchMenuRef} className={nodeStyles.branchMenu} role="menu" aria-label="下游节点类型" onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setBranchMenuOpen(false); } }}><strong>使用当前节点继续创作</strong>{([{ kind: "text", label: "文本分析", icon: FileText }, { kind: "image", label: "生成图片", icon: Sparkles }, { kind: "video", label: "生成视频", icon: Video }, { kind: "audio", label: "生成音频", icon: Music2 }, { kind: "script", label: "创作脚本", icon: FileText }, { kind: "storyboard", label: "创作分镜", icon: Clapperboard }, { kind: "video-clip", label: "视频合成", icon: Scissors }] as const).map(item => <button type="button" role="menuitem" key={item.kind} onClick={() => { setBranchMenuOpen(false); createBranch(id, item.kind); }}><item.icon size={15} />{item.label}</button>)}{data.kind === "text" && <button type="button" role="menuitem" onClick={() => { setBranchMenuOpen(false); createBranch(id, "audio", "music"); }}><Music2 size={15} />文字生音乐</button>}<small>自动建立参考连线<br />完善参数后再手动生成</small></div>
      </NodeToolbar>}

      {data.kind === "text" ? (
        <div data-connection-anchor="true" data-connection-surface="true" data-editing={editingText && selected} data-empty={!data.text && !(editingText && selected)} className={`${nodeStyles.textNodeSurface} flex flex-col overflow-hidden border transition ${surfaceClass} ${selectedClass}`}>
          {data.status === "running" || data.status === "submitted" ? (
            <div className={`flex flex-1 flex-col items-center justify-center gap-3 text-center ${darkMode ? "text-white/50" : "text-[#65748a]"}`}>
              <LoaderCircle className="h-8 w-8 animate-spin text-[#53c8ba]" />
              <strong className="text-xs font-black">正在生成文本</strong>
              <span className="text-[10px] opacity-70">结果会自动显示在这里</span>
            </div>
          ) : editingText && selected ? (
            <CanvasTextarea value={data.text || ""} onCommit={value => patchNode(id, { text: value })} placeholder="编辑文本内容" className={`${nodeStyles.textEditor} nodrag nopan nowheel`} autoFocus initialCaret={textEditOffset} />
          ) : data.text ? (
            <button
              type="button"
              title="双击编辑正文"
              className={`${nodeStyles.textContent} nodrag nopan`}
              onClick={event => {
                // Native keyboard activation has no pointer click count.
                if (event.detail === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
                  showNodeSettings(id);
                  setTextEditOffset(0);
                }
              }}
              onDoubleClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.stopPropagation();
                event.preventDefault();
                const text = event.currentTarget.firstChild;
                const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY);
                const range = !caret ? document.caretRangeFromPoint?.(event.clientX, event.clientY) : null;
                const offset = caret?.offsetNode === text ? caret.offset : range?.startContainer === text ? range.startOffset : 0;
                setTextEditOffset(offset);
              }}
              onWheel={event => { if (!event.ctrlKey && event.currentTarget.scrollHeight > event.currentTarget.clientHeight) event.stopPropagation(); }}
            >{data.text}</button>
          ) : (
            <div className={nodeStyles.emptyText}>
              <AlignLeft className={nodeStyles.emptyTextIcon} size={43} strokeWidth={2.5} aria-hidden="true" />
              <div className={nodeStyles.textSuggestions}><span>尝试：</span>
                <button type="button" className="nodrag nopan" onClick={() => { showNodeSettings(id); setTextEditOffset(0); }}><FileText size={15} />自己编写内容</button>
                <button type="button" className="nodrag nopan" onClick={() => createBranch(id, "video")}><Play size={15} />文生视频</button>
                <button type="button" className="nodrag nopan" onClick={() => addImageReference(id, "reverse-prompt")}><ImageIcon size={15} />图片反推提示词</button>
                <button type="button" className="nodrag nopan" title="用文字创作器乐配乐" onClick={() => createBranch(id, "audio", "music")}><Music2 size={15} />文字生音乐</button>
              </div>
            </div>
          )}
          {data.status === "error" && <p role="alert" className={nodeStyles.textError}>{data.error || "文本生成失败，请重试。"}</p>}
        </div>
      ) : null}

      {data.kind === "image" ? <>
        <div className={nodeStyles.imagePreview}>
            <CanvasNodeOutput id={id} data={data} selectedClass={selectedClass} onDimensions={(width, height, source) => setMetadata({ source, value: `${width} × ${height}` })} onPreviewRatioChange={setPreviewRatio} />
        </div>
      </> : data.kind !== "text" && <CanvasNodeOutput id={id} data={data} selectedClass={selectedClass} referenceToolbarBelow={referenceVideo && soloSelected ? nodeTop < 52 : undefined} onDimensions={(width, height, source) => setMetadata({ source, value: `${width} × ${height}` })} onPreviewRatioChange={setPreviewRatio} />}

      {soloSelected && !referenceVideo && data.kind !== "group" && <NodeToolbar nodeId={id} isVisible position={Position.Bottom} offset={data.kind === "video" ? 17 : 12} className={`${nodeStyles.nodeComposerDock} nodrag nopan nowheel`} data-node-composer="true" data-image-composer={data.kind === "image" ? "true" : undefined} style={{ "--canvas-node-composer-width": compactComposer ? "520px" : "320px", "--canvas-composer-popup-max-height": `${Math.max(120, Math.min(data.kind === "video" ? 560 : 320, nodeBottom + (data.kind === "video" ? 184 : -16)))}px` } as CSSProperties}><CanvasNodeInspectorPanel nodeId={id} data={data} inlineNode /></NodeToolbar>}

    </article>
  );
}

function CanvasNodeInspectorPanel({ nodeId, data, inlineNode = false }: { nodeId: string; data: CanvasNodeData; inlineNode?: boolean }) {
  const { darkMode, patchNode, remixImage, runNode, createShotNodes, ungroup, selectGroupMembers, optimizePrompt, addImageReference, previewNode, openImageErase } = useCanvasActions();
  const isRunning = data.status === "running" || data.status === "submitted";
  const isImageMedia = data.kind === "media" && Boolean(data.mimeType?.startsWith("image/"));
  const connections = useNodeConnections({ id: nodeId, handleType: "target" });
  const sourceIds = useMemo(() => [...new Set(connections.filter(isCanvasInputEdge).map(edge => edge.source))], [connections]);
  const sources = useNodesData<CanvasNode>(sourceIds);
  const inputs = collectSourceInputs(nodeId, data, sources);
  const panelClass = darkMode
    ? "border-white/12 bg-[#202225]/96 text-white shadow-[0_24px_70px_rgba(0,0,0,.46)]"
    : "border-[#d8e0e9] bg-white/96 text-[#182230] shadow-[0_24px_65px_rgba(57,72,99,.20)]";

  if (data.kind === "group") return <div className={styles.groupInspector}><p>{data.memberIds?.length ?? 0} 个节点</p><button type="button" onClick={() => selectGroupMembers(nodeId)}>选择组内节点</button><button type="button" disabled={isRunning} onClick={() => void runNode(nodeId)}>{isRunning ? "流程执行中" : "运行未完成节点"}</button><p>按连接顺序执行，等待上游完成后再生成下游；使用账户生成额度。</p><button type="button" onClick={() => ungroup(nodeId)}>解除分组</button><StatusMessage data={data} /></div>;
  if (data.eraseSelection) return <section className={`${styles.inspectorForm} nodrag nopan nowheel ${panelClass}`} aria-label="涂抹编辑设置">
    <div><button type="button" disabled={isRunning} onClick={() => openImageErase(nodeId, true)}>调整选区与描述</button>
      {data.status === "error" && <button type="button" onClick={() => void runNode(nodeId)}>{data.eraseSelection.replacementText ? "重试修改" : "重试消除"}</button>}
      <StatusMessage data={data} /></div>
  </section>;
  if (inlineNode && isImageMedia) return <CanvasMediaImageComposer nodeId={nodeId} data={data} editReferences={getCanvasMediaEditReferences(nodeId, data, sources)} textReferences={inputs.textReferences} onPatch={patch => patchNode(nodeId, patch)} onAnalyze={() => void runNode(nodeId)} onGenerate={() => window.requestAnimationFrame(() => void remixImage(nodeId))} onOptimize={() => void optimizePrompt(nodeId)} onPreview={previewNode} />;
  if (inlineNode && data.kind === "image" && data.imageEffect?.kind === "detail") {
    const effect = data.imageEffect;
    const ratio = data.imageRatio ?? "source";
    const resolution = data.imageResolution ?? "4k";
    return <CanvasImageNodeComposer textReferences={inputs.textReferences} onPreviewText={previewNode} kindLabel="高清重绘" prompt={data.prompt ?? ""} onPromptChange={prompt => patchNode(nodeId, { prompt })}
      placeholder="补充重绘要求（选填）" composerSize={data.composerSize} onComposerSizeChange={composerSize => patchNode(nodeId, { composerSize })}
      busy={isRunning} modelControl={<CanvasGptModelPicker kind="image" label="图片编辑模型" value={data.modelKey} disabled={isRunning} onChange={modelKey => patchNode(nodeId, { modelKey })} />}
      settingsSummary={`${ratio === "source" ? "跟随原图" : ratio} · ${resolution.toUpperCase()} · 1张`} settingsRatio={ratio}
      settings={<><CanvasImageEffectControls effect={effect} disabled={isRunning} onChange={imageEffect => patchNode(nodeId, { imageEffect })} />
        <fieldset disabled={isRunning}><label>画面比例<select aria-label="画面比例" value={ratio} onChange={event => patchNode(nodeId, { imageRatio: event.target.value })}><option value="source">跟随原图</option>{["1:1", "16:9", "9:16", "4:3", "3:4"].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>分辨率<select aria-label="分辨率" value={resolution} onChange={event => patchNode(nodeId, { imageResolution: event.target.value as "1k" | "2k" | "4k" })}>{["1k", "2k", "4k"].map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label></fieldset>
        <p>4K 输出长边至少 3840 像素。模型返回尺寸不足时会放大，并显示原始尺寸。</p></>}
      referenceCount={data.effectSource ? 1 : 0} referenceLabel="原图参考" references={data.effectSource && <div className={styles.effectReference}><Image src={data.effectSource.source} alt="本次编辑的参考原图" width={40} height={40} unoptimized /><div><strong>原图参考</strong><span>{data.effectSource.name}</span></div></div>}
      optimizeAction={null} generateAction={<button type="button" data-generate="true" aria-label={isRunning ? "生成中" : "生成图片"} title="生成高清重绘图片" disabled={isRunning} onClick={() => window.requestAnimationFrame(() => void runNode(nodeId))}>{isRunning ? <LoaderCircle size={18} className="animate-spin" /> : <ArrowUp size={20} />}</button>} notice={<StatusMessage data={data} />} />;
  }
  if (inlineNode && data.kind !== "media" && !data.imageEffect) return <CanvasGeneratorPanel key={nodeId} presentation={data.kind === "image" ? "image-node" : "node"} data={data} references={inputs.assets} textReferences={inputs.textReferences} onPreviewText={previewNode} onPatch={patch => patchNode(nodeId, patch as Partial<CanvasNodeData>)} onRun={() => window.requestAnimationFrame(() => void runNode(nodeId))} onCreateShots={kind => createShotNodes(nodeId, kind)} inputText={inputs.textInputs.join("\n")} onOptimize={() => void optimizePrompt(nodeId)} onAddReference={data.kind === "image" || data.kind === "video" || data.kind === "text" ? () => addImageReference(nodeId) : undefined} extraSettings={Boolean(data.generationHistory?.length) && <label>生成记录<select aria-label="切换生成记录" value={data.jobId ?? ""} disabled={isRunning} onChange={event => { const job = data.generationHistory?.find(job => job.id === event.target.value); if (job) patchNode(nodeId, jobNodePatch(job, data)); }}>{data.generationHistory?.map((job, index) => <option key={job.id} value={job.id}>第 {index + 1} 次 · {new Date(job.createdAt).toLocaleString("zh-CN")}</option>)}</select></label>} />;
  if (data.kind !== "media" && !data.imageEffect) return <section className={`${styles.inspectorForm} nodrag nowheel ${panelClass}`} data-generator-theme={darkMode ? "dark" : "light"}>
    {Boolean(data.generationHistory?.length) && <div className={styles.resultHistory}><label>生成记录<select aria-label="切换生成记录" value={data.jobId ?? ""} disabled={isRunning} onChange={event => { const job = data.generationHistory?.find(job => job.id === event.target.value); if (job) patchNode(nodeId, jobNodePatch(job, data)); }}>{data.generationHistory?.map((job, index) => <option key={job.id} value={job.id}>第 {index + 1} 次 · {new Date(job.createdAt).toLocaleString("zh-CN")}</option>)}</select></label></div>}
    <CanvasGeneratorPanel key={nodeId} data={data} references={inputs.assets} textReferences={inputs.textReferences} onPreviewText={previewNode} onPatch={patch => patchNode(nodeId, patch as Partial<CanvasNodeData>)} onRun={() => window.requestAnimationFrame(() => void runNode(nodeId))} onCreateShots={kind => createShotNodes(nodeId, kind)} inputText={inputs.textInputs.join("\n")} onOptimize={() => void optimizePrompt(nodeId)} />
  </section>;

  return (
    <section
      className={`${styles.inspectorForm} nodrag nowheel ${panelClass}`}
      aria-label={inlineNode ? `${nodeVisuals[data.kind].label}节点设置` : undefined}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {data.kind === "text" ? (
        <div className="p-4">
          <CanvasTextarea
            value={data.prompt ?? ""}
            onCommit={(value) => patchNode(nodeId, { prompt: value })}
            placeholder="输入产品、场景、卖点、文案或视觉分析要求"
            className={`h-24 w-full resize-none rounded-[7px] border p-3 text-sm leading-6 outline-none transition focus:border-[#53c8ba] ${darkMode ? "border-white/9 bg-[#17191c] text-white placeholder:text-white/26" : "border-[#dfe5ec] bg-[#fbfcfd] text-[#2f3b4e] placeholder:text-[#9aa5b4]"}`}
          />
          <div className="mt-3 flex items-center gap-3">
            <span className={`flex items-center gap-1.5 text-xs font-semibold ${darkMode ? "text-white/34" : "text-[#8793a3]"}`}><Bot className="h-3.5 w-3.5" />自动模型</span>
            <button type="button" onClick={() => void runNode(nodeId)} disabled={isRunning} className="ml-auto flex h-9 items-center justify-center gap-2 rounded-[7px] bg-[#e8e9ed] px-4 text-sm font-black text-[#17191d] transition hover:bg-white disabled:cursor-wait disabled:opacity-60">
              {isRunning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {isRunning ? "分析中" : "AI 分析"}
            </button>
          </div>
          <StatusMessage data={data} />
        </div>
      ) : null}

      {data.kind === "media" ? (
        <div className="p-4">
          {isImageMedia && <><FieldLabel>图片编辑模型</FieldLabel><CanvasGptModelPicker kind="image" label="图片编辑模型" value={data.modelKey} disabled={isRunning} onChange={modelKey => patchNode(nodeId, { modelKey })} /><FieldLabel>图片分析模型</FieldLabel><CanvasGptModelPicker kind="text" label="图片分析模型" value={data.analysisModelKey} disabled={isRunning} onChange={analysisModelKey => patchNode(nodeId, { analysisModelKey })} /></>}
          <FieldLabel>{isImageMedia ? "二次创作提示词" : "素材备注"}</FieldLabel>
          <CanvasTextarea
            value={data.prompt ?? ""}
            onCommit={(value) => patchNode(nodeId, { prompt: value })}
            placeholder={isImageMedia ? "例如：保留产品外观与包装文字，将背景改为高质感厨房使用场景" : "输入素材说明或后续创作要求"}
            className={`mt-2 h-24 w-full resize-none rounded-[7px] border p-3 text-sm leading-6 outline-none transition focus:border-[#f6ad42] ${darkMode ? "border-white/9 bg-[#17191c] text-white placeholder:text-white/26" : "border-[#dfe5ec] bg-[#fbfcfd] text-[#2f3b4e] placeholder:text-[#9aa5b4]"}`}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <SlidersHorizontal className={`h-4 w-4 ${darkMode ? "text-white/30" : "text-[#8b97a6]"}`} />
            <CanvasSelect title="画面比例" value={data.imageRatio ?? "1:1"} onChange={(value) => patchNode(nodeId, { imageRatio: value })}>{["1:1", "16:9", "9:16", "4:3", "3:4"].map((value) => <option key={value} value={value}>{value}</option>)}</CanvasSelect>
            <CanvasSelect title="分辨率" value={data.imageResolution ?? "2k"} onChange={(value) => patchNode(nodeId, { imageResolution: value as "1k" | "2k" | "4k" })}>{["1k", "2k", "4k"].map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</CanvasSelect>
            <button type="button" onClick={() => void runNode(nodeId)} disabled={isRunning || !isImageMedia} className={`flex h-9 items-center justify-center gap-2 rounded-[7px] border px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${darkMode ? "border-white/10 bg-white/6 text-white/72 hover:bg-white/10" : "border-[#dde4ec] bg-[#f8fafc] text-[#586579] hover:bg-white"}`}>
              <Bot className="h-4 w-4" />
              分析
            </button>
            <button type="button" onClick={() => void remixImage(nodeId)} disabled={isRunning || !isImageMedia} className="ml-auto flex h-9 items-center justify-center gap-2 rounded-[7px] bg-[#367df7] px-4 text-sm font-black text-white transition hover:bg-[#276de0] disabled:cursor-not-allowed disabled:opacity-45">
              {isRunning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {isRunning ? "生成中" : "生成新图片"}
            </button>
          </div>
          {data.analysis ? <p className={`mt-3 max-h-24 overflow-y-auto whitespace-pre-wrap text-xs leading-5 ${darkMode ? "text-white/58" : "text-[#596679]"}`}>{data.analysis}</p> : null}
          <StatusMessage data={data} />
        </div>
      ) : null}

      {data.kind === "image" ? (
        <div className="p-4">
          <CanvasGptModelPicker kind="image" label="图片编辑模型" value={data.modelKey} disabled={isRunning} onChange={modelKey => patchNode(nodeId, { modelKey })} />
          {data.imageEffect ? <CanvasImageEffectControls effect={data.imageEffect} disabled={isRunning} onChange={imageEffect => patchNode(nodeId, {
            imageEffect,
            ...(imageEffect.kind === "angles" && data.imageEffect?.kind === "angles" && imageEffect.mode !== data.imageEffect.mode ? { imageRatio: imageEffect.mode === "grid-nine" ? "1:1" : imageEffect.mode === "three-view" ? "16:9" : "source", ...(imageEffect.mode === "grid-nine" ? { imageResolution: "4k" as const } : {}) } : {}),
          })} /> : null}
          {data.imageEffect && data.effectSource ? <div className={styles.effectReference}>
            <Image src={data.effectSource.source} alt="本次编辑的参考原图" width={40} height={40} unoptimized />
            <div><strong>原图参考</strong><span>{data.effectSource.name}</span></div>
          </div> : null}
          <FieldLabel>{data.imageEffect ? "补充要求（选填）" : "提示词"}</FieldLabel>
          <CanvasTextarea value={data.prompt ?? ""} onCommit={(value) => patchNode(nodeId, { prompt: value })} placeholder={data.imageEffect ? "可补充细节要求；留空也可按上方参数生成" : "描述主体、场景、构图、光线和商业质感"} className={`mt-2 h-24 w-full resize-none rounded-[7px] border p-3 text-sm leading-6 outline-none transition focus:border-[#6f9cff] ${darkMode ? "border-white/9 bg-[#17191c] text-white placeholder:text-white/26" : "border-[#dfe5ec] bg-[#fbfcfd] text-[#2f3b4e] placeholder:text-[#9aa5b4]"}`} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <SlidersHorizontal className={`h-4 w-4 ${darkMode ? "text-white/30" : "text-[#8b97a6]"}`} />
            <CanvasSelect title="画面比例" value={data.imageRatio ?? "1:1"} onChange={(value) => patchNode(nodeId, { imageRatio: value })}>{data.imageEffect ? <option value="source">跟随原图</option> : null}{["1:1", "16:9", "9:16", "4:3", "3:4"].map((value) => <option key={value} value={value}>{value}</option>)}</CanvasSelect>
            {!data.imageEffect ? <CanvasSelect title="生成数量" value={String(data.imageCount ?? 1)} onChange={(value) => patchNode(nodeId, { imageCount: Number(value) })}>{Array.from({ length: 10 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value} 张</option>)}</CanvasSelect> : null}
            <CanvasSelect title="分辨率" value={data.imageResolution ?? "2k"} onChange={(value) => patchNode(nodeId, { imageResolution: value as "1k" | "2k" | "4k" })}>{["1k", "2k", "4k"].map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</CanvasSelect>
            <button type="button" onClick={() => void runNode(nodeId)} disabled={isRunning} className="ml-auto flex h-9 items-center justify-center gap-2 rounded-[7px] bg-[#367df7] px-4 text-sm font-black text-white transition hover:bg-[#276de0] disabled:cursor-wait disabled:opacity-60">{isRunning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{isRunning ? "生成中" : "生成图片"}</button>
          </div>
          {data.imageEffect ? <p className={styles.effectSizeNote}>高清重绘的 4K 输出长边至少 3840 像素，模型返回尺寸不足时会放大并显示原始尺寸。</p> : null}
          <StatusMessage data={data} />
        </div>
      ) : null}

      {data.kind === "video" ? (
        <div className="p-4">
          <FieldLabel>提示词</FieldLabel>
          <CanvasTextarea value={data.prompt ?? ""} onCommit={(value) => patchNode(nodeId, { prompt: value })} placeholder="描述镜头、动作、节奏与视频内容" className={`mt-2 h-24 w-full resize-none rounded-[7px] border p-3 text-sm leading-6 outline-none transition focus:border-[#ed7fba] ${darkMode ? "border-white/9 bg-[#17191c] text-white placeholder:text-white/26" : "border-[#dfe5ec] bg-[#fbfcfd] text-[#2f3b4e] placeholder:text-[#9aa5b4]"}`} />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-[1.5fr_repeat(4,1fr)_auto]">
            <CanvasSelect title="视频模型" value={data.videoModel ?? "star-video2"} onChange={(value) => patchNode(nodeId, { videoModel: value })}>{videoModels.map((model) => <option key={model.value} value={model.value}>{model.label}</option>)}</CanvasSelect>
            <CanvasSelect title="创作模式" value={data.videoMode ?? "creative"} onChange={(value) => patchNode(nodeId, { videoMode: value })}><option value="creative">创意</option><option value="replicate">复刻</option><option value="custom">自定义</option><option value="tvc">TVC</option></CanvasSelect>
            <CanvasSelect title="时长" value={data.videoDuration ?? "5s"} onChange={(value) => patchNode(nodeId, { videoDuration: value })}>{Array.from({ length: 12 }, (_, index) => `${index + 4}s`).map((value) => <option key={value} value={value}>{value}</option>)}</CanvasSelect>
            <CanvasSelect title="画面比例" value={data.videoRatio ?? "16:9"} onChange={(value) => patchNode(nodeId, { videoRatio: value })}>{["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"].map((value) => <option key={value} value={value}>{value}</option>)}</CanvasSelect>
            <CanvasSelect title="清晰度" value={data.videoQuality ?? "720p"} onChange={(value) => patchNode(nodeId, { videoQuality: value })}>{["480p", "720p", "1080p", "4k"].map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</CanvasSelect>
            <button type="button" onClick={() => void runNode(nodeId)} disabled={isRunning} className="col-span-2 flex h-9 items-center justify-center gap-2 rounded-[7px] bg-[#df63a6] px-4 text-sm font-black text-white transition hover:bg-[#cb5193] disabled:cursor-wait disabled:opacity-60 sm:col-span-1">{isRunning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}{isRunning ? "生成中" : "生成视频"}</button>
          </div>
          <StatusMessage data={data} />
        </div>
      ) : null}
    </section>
  );
}

function CanvasGroupCard({ id, data, selected }: NodeProps<CanvasNode>) {
  const { moveNodes } = useCanvasActions(); const { getNode, getZoom } = useReactFlow<CanvasNode, CanvasEdge>();
  const drag = useRef<{ x: number; y: number; origin: CanvasPosition } | null>(null);
  return <div className={styles.groupFrame}><NodeResizer isVisible={selected} minWidth={400} minHeight={250} /><header onPointerDown={event => { if (event.button !== 0) return; const node = getNode(id); if (!node) return; drag.current = { x: event.clientX, y: event.clientY, origin: node.position }; event.currentTarget.setPointerCapture(event.pointerId); event.stopPropagation(); }} onPointerMove={event => { const state = drag.current; if (state) { const zoom = getZoom(); moveNodes([{ id, position: { x: state.origin.x + (event.clientX - state.x) / zoom, y: state.origin.y + (event.clientY - state.y) / zoom } }]); } }} onPointerUp={event => { drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}><Layers3 size={15} /><strong>{data.title}</strong><span>{data.memberIds?.length ?? 0} 个节点</span></header></div>;
}
const nodeTypes = { workflow: CanvasNodeCard, groupFrame: CanvasGroupCard };

function CanvasZoomStyles({ viewportRef }: { viewportRef: React.RefObject<HTMLDivElement | null> }) {
  const zoom = useStore(state => state.transform[2]);
  useLayoutEffect(() => {
    const style = viewportRef.current?.style;
    if (!style) return;
    const handleZoom = Math.max(zoom, .2);
    style.setProperty("--qyh-multi-selection-gutter", `${MULTI_SELECTION_GUTTER / zoom}px`);
    style.setProperty("--qyh-selection-stroke", `${Math.max(1, SELECTION_OUTLINE_SCREEN_STROKE / zoom)}px`);
    style.setProperty("--qyh-selection-radius", `${MULTI_SELECTION_RADIUS / zoom}px`);
    style.setProperty("--qyh-handle-hit-width", `${64 / handleZoom}px`);
    style.setProperty("--qyh-handle-hit-height", `${72 / handleZoom}px`);
    style.setProperty("--qyh-handle-dot-size", `${25 / handleZoom}px`);
    style.setProperty("--qyh-handle-dot-border", `${1 / handleZoom}px`);
    style.setProperty("--qyh-handle-icon-size", `${15 / handleZoom}px`);
    style.setProperty("--qyh-handle-anchor-left", `${-29.5 / handleZoom}px`);
    style.setProperty("--qyh-handle-anchor-right", `${29.5 / handleZoom}px`);
  }, [viewportRef, zoom]);
  return null;
}

function CanvasZoomButton() {
  const zoom = useStore(state => state.transform[2]);
  const { zoomTo } = useReactFlow();
  return <button type="button" className={styles.zoomValue} aria-label="恢复100%缩放" title="恢复100%缩放" onClick={() => void zoomTo(1, { duration: 180 })}>{Math.round(zoom * 100)}%</button>;
}

function CanvasWorkspaceInner({
  darkMode,
  onToggleTheme,
  canvasId,
  canvasName,
  active,
  onBack,
}: Required<Pick<CanvasModeWorkspaceProps, "darkMode" | "canvasId" | "canvasName" | "active">> & Pick<CanvasModeWorkspaceProps, "onBack"> & { onToggleTheme: () => void }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CanvasEdge>(initialEdges);
  const [recentConnections, setRecentConnections] = useState<Map<string, CanvasConnectionArrival | null>>(() => new Map());
  const connectionTimersRef = useRef(new Set<number>());
  useEffect(() => () => { connectionTimersRef.current.forEach(timer => window.clearTimeout(timer)); }, []);
  const [savedViewport, setSavedViewport] = useState<SavedCanvasViewport | undefined>();
  const [isHydrated, setIsHydrated] = useState(false);
  const [canvasMessage, setCanvasMessage] = useState("");
  const [contextMenuPosition, setContextMenuPosition] = useState<CanvasPosition | null>(null);
  const [nodeContextMenu, setNodeContextMenu] = useState<{ screen: CanvasPosition; flow: CanvasPosition } | null>(null);
  const [nodeClipboard, setNodeClipboard] = useState<CanvasClipboard<CanvasNode, CanvasEdge> | null>(() => getSharedCanvasClipboard<CanvasNode, CanvasEdge>()?.snapshot ?? null);
  const clipboardOriginRef = useRef<string | null>(getSharedCanvasClipboard<CanvasNode, CanvasEdge>()?.sourceCanvasId ?? null);
  const lastPastedNodeIdsRef = useRef<string[]>([]);
  const [pendingConnection, setPendingConnection] = useState<PendingConnection | null>(null);
  const [multiConnectionDrag, setMultiConnectionDrag] = useState<MultiConnectionDrag | null>(null);
  const [armedEdgeCut, setArmedEdgeCut] = useState<{ edgeId: string; position: CanvasPosition } | null>(null);
  const [isBoxSelecting, setIsBoxSelecting] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [boxedSelectionIds, setBoxedSelectionIds] = useState<string[] | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nodeSearch, setNodeSearch] = useState("");
  const [nodeFilter, setNodeFilter] = useState<"all" | "media" | "results">("all");
  const [interactionMode, setInteractionMode] = useState<"select" | "pan">("select");
  const [showMinimap, setShowMinimap] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showHelp, setShowHelp] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [saveState, setSaveState] = useState<"loading" | "pending" | "saving" | "saved" | "error">("loading");
  const [exiting, setExiting] = useState(false);
  const [fileDragActive, setFileDragActive] = useState(false);
  const [mediaImportProgress, setMediaImportProgress] = useState<{ completed: number; total: number } | null>(null);
  const fileDragDepthRef = useRef(0);
  const mediaImportBusyRef = useRef(false);
  const [preview, setPreview] = useState<{ items: CanvasPreviewItem[]; index: number } | null>(null);
  const [eraseTarget, setEraseTarget] = useState<{ canvasId: string; source: ReferenceAsset & { nodeId: string }; initial?: CanvasEraseSelection } | null>(null);
  const [cropTarget, setCropTarget] = useState<{ canvasId: string; nodeId: string; source: string } | null>(null);
  const handleSelectionChange = useCallback<OnSelectionChangeFunc<CanvasNode, CanvasEdge>>(({ nodes: selected }) => {
    const nextIds = selected.map((node) => node.id);
    if (nextIds.length === 1 && selectedNodeIds[0] !== nextIds[0]) setInspectorOpen(true);
    if (!isBoxSelecting) setBoxedSelectionIds(current => current && (current.length !== nextIds.length || current.some(id => !nextIds.includes(id))) ? null : current);
    setSelectedNodeIds((current) => (
      current.length === nextIds.length && current.every((id, index) => id === nextIds[index])
        ? current
        : nextIds
    ));
  }, [isBoxSelecting, selectedNodeIds]);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const imageReferenceInputRef = useRef<HTMLInputElement | null>(null);
  const videoReferenceInputRef = useRef<HTMLInputElement | null>(null);
  const videoUploadInputRef = useRef<HTMLInputElement | null>(null);
  const videoUploadTargetRef = useRef<string | null>(null);
  const [videoLibraryNodeId, setVideoLibraryNodeId] = useState<string | null>(null);
  const imageReferenceTargetRef = useRef<{ nodeId: string; shortcut?: ReferenceShortcut } | null>(null);
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const connectionPointerRef = useRef<CanvasConnectionArrival | null>(null);
  const isSelectingEdgesByBox = useCanvasEdgeSelection<CanvasNode, CanvasEdge>({ viewportRef: canvasViewportRef, setEdges });
  const clearSelectedEdges = useCallback(() => {
    setArmedEdgeCut(null);
    setEdges(current => current.some(edge => edge.selected) ? current.map(edge => edge.selected ? { ...edge, selected: false } : edge) : current);
  }, [setEdges]);
  useEffect(() => {
    if (armedEdgeCut && (selectedNodeIds.length > 0 || edges.filter(edge => edge.selected).length !== 1 || !edges.some(edge => edge.id === armedEdgeCut.edgeId && edge.selected))) setArmedEdgeCut(null);
  }, [armedEdgeCut, edges, selectedNodeIds]);
  const mediaInsertPositionRef = useRef<CanvasPosition | null>(null);
  const replaceMediaNodeRef = useRef<string | null>(null);
  const multiConnectionDragRef = useRef<MultiConnectionDrag | null>(null);
  const multiConnectionHoverRef = useRef<HTMLElement | null>(null);
  const hydratedRef = useRef(false);
  const savedEraseJobs = useRef("");
  const latestNodesRef = useRef(nodes);
  const latestEdgesRef = useRef(edges);
  const activeGenerationsRef = useRef(new Set<string>());
  const pendingVideoStartsRef = useRef(new Map<string, { requestId: string; cancelled: boolean; posting: boolean; finished: Promise<void>; finish: () => void }>());
  const activeDownloadsRef = useRef(new Set<string>());
  const displayedNodeCacheRef = useRef(new Map<string, {
    displayed: CanvasNode;
    inputCount: number;
    videoCountKey: string;
    selectedCount: number;
    source: CanvasNode;
  }>());
  const edgeProjectionRef = useRef<CanvasEdgeProjection | null>(null);
  if (!edgeProjectionRef.current) edgeProjectionRef.current = new CanvasEdgeProjection();
  latestNodesRef.current = nodes;
  latestEdgesRef.current = edges;
  const { fitView, getNode, getNodes, getNodesBounds, getViewport, screenToFlowPosition, flowToScreenPosition, zoomIn, zoomOut, zoomTo, setCenter, setViewport } = useReactFlow<CanvasNode, CanvasEdge>();
  const boxedSelectionMatches = useMemo(() => {
    if (!boxedSelectionIds || boxedSelectionIds.length < 2) return false;
    const boxed = new Set(boxedSelectionIds);
    const selected = nodes.filter(node => node.selected);
    return selected.length === boxed.size && selected.every(node => boxed.has(node.id));
  }, [boxedSelectionIds, nodes]);
  const trackSelectionPosition = selectedNodeIds.length > 1;
  const viewportX = useStore(useCallback(state => trackSelectionPosition ? state.transform[0] : 0, [trackSelectionPosition]));
  const viewportY = useStore(useCallback(state => trackSelectionPosition ? state.transform[1] : 0, [trackSelectionPosition]));
  const trackViewportZoom = trackSelectionPosition || Boolean(armedEdgeCut);
  const viewportZoom = useStore(useCallback(state => trackViewportZoom ? state.transform[2] : 1, [trackViewportZoom]));
  const viewport = { x: viewportX, y: viewportY, zoom: viewportZoom };
  const layoutFitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerVisibilityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedNodeIdRef = useRef<string | null>(null);
  const selectedComposerNodeId = selectedNodeIds.length === 1 ? selectedNodeIds[0] : null;
  useEffect(() => () => { if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current); }, []);
  useEffect(() => {
    if (!active || !isHydrated || !selectedComposerNodeId) return;
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    let frame = 0;
    const schedule = () => {
      if (composerVisibilityTimerRef.current) clearTimeout(composerVisibilityTimerRef.current);
      composerVisibilityTimerRef.current = setTimeout(() => {
        const canvas = canvasViewportRef.current;
        const dock = canvas?.querySelector<HTMLElement>('[data-node-composer="true"]');
        if (cancelled || focusedNodeIdRef.current === selectedComposerNodeId || !canvas || !dock || dock.querySelector('[data-resizing="true"]')) return;
        const area = canvas.parentElement;
        const tools = area ? Array.from(area.querySelectorAll<HTMLElement>('[role="toolbar"][aria-label="画布视图工具"], [role="toolbar"][aria-label="画布创作工具"]')).map(tool => tool.getBoundingClientRect()) : [];
        const editorBounds = dock.getBoundingClientRect();
        const canvasBounds = canvas.getBoundingClientRect();
        const shift = getCanvasComposerAdjustment(editorBounds, canvasBounds, tools);
        const nodeBounds = canvas.querySelector<HTMLElement>(".react-flow__node.selected")?.getBoundingClientRect();
        const node = getNode(selectedComposerNodeId);
        const current = getViewport();
        // Keep the video node's selected toolbar on screen when there is room below the editor.
        const videoTop = canvasBounds.top + (canvasBounds.width <= 600 ? 126 : 82);
        if (node?.data.kind === "video" && nodeBounds && Math.abs(shift.y) < 1 && nodeBounds.top < videoTop) {
          const desired = videoTop - nodeBounds.top;
          const shifted = { left: editorBounds.left, right: editorBounds.right, top: editorBounds.top + desired, bottom: editorBounds.bottom + desired, width: editorBounds.width, height: editorBounds.height };
          const correction = getCanvasComposerAdjustment(shifted, canvasBounds, tools);
          const available = Math.max(0, desired + Math.min(0, correction.y));
          const shortage = desired - available;
          if (shortage > 3 && nodeBounds.height > shortage && current.zoom > .5) {
            const zoom = Math.max(.5, current.zoom * (nodeBounds.height - shortage - 4) / nodeBounds.height);
            if (zoom < current.zoom - .01) {
              const centerX = node.position.x + (node.measured?.width ?? 288) / 2;
              void setViewport({ x: current.x + centerX * (current.zoom - zoom), y: current.y + desired + node.position.y * (current.zoom - zoom), zoom }, { duration: 180 });
              composerVisibilityTimerRef.current = setTimeout(schedule, 240);
              return;
            }
          }
          shift.y = available;
        }
        if (Math.abs(shift.x) < 1 && Math.abs(shift.y) < 1) return;
        if (shift.y < 0 && nodeBounds && node && nodeBounds.top + shift.y < canvasBounds.top + 52) {
          const focus = getCanvasComposerFocus({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 216 }, canvasBounds, editorBounds.height);
          if (focus.zoom >= .5 && focus.zoom < current.zoom - .02) {
            void setCenter(focus.x, focus.y, { zoom: focus.zoom, duration: 180 });
            composerVisibilityTimerRef.current = setTimeout(schedule, 240);
            return;
          }
        }
        void setViewport({ x: current.x + shift.x, y: current.y + shift.y, zoom: current.zoom }, { duration: 180 });
        if (node?.data.kind === "video") composerVisibilityTimerRef.current = setTimeout(schedule, 240);
      }, 320);
    };
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const dock = canvasViewportRef.current?.querySelector<HTMLElement>('[data-node-composer="true"]');
        if (!dock || cancelled) return;
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(schedule);
          observer.observe(dock);
          const node = canvasViewportRef.current?.querySelector<HTMLElement>(".react-flow__node.selected");
          if (node) observer.observe(node);
        }
        schedule();
      });
    });
    return () => { cancelled = true; window.cancelAnimationFrame(frame); observer?.disconnect(); if (composerVisibilityTimerRef.current) clearTimeout(composerVisibilityTimerRef.current); composerVisibilityTimerRef.current = null; };
  }, [active, getNode, getViewport, isHydrated, selectedComposerNodeId, setCenter, setViewport]);
  const focusNodeGrid = useCallback((ids: string[]) => {
    if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current);
    layoutFitTimerRef.current = setTimeout(() => { void fitView({ nodes: ids.map(id => ({ id })), padding: .2, maxZoom: 1, duration: 240 }); }, 120);
  }, [fitView]);
  const storageKey = useMemo(() => getCanvasStorageKey(canvasId), [canvasId]);
  const historyRef = useRef<CanvasFile[]>([]); const futureRef = useRef<CanvasFile[]>([]); const restoringHistoryRef = useRef(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const sameCanvas = (a: CanvasFile, b: CanvasFile) => a.nodes.length === b.nodes.length && a.edges.length === b.edges.length && a.nodes.every((node, index) => { const other = b.nodes[index]; return node.id === other.id && node.position.x === other.position.x && node.position.y === other.position.y && node.width === other.width && node.height === other.height && node.data === other.data; }) && a.edges.every((edge, index) => edge.id === b.edges[index].id && edge.source === b.edges[index].source && edge.target === b.edges[index].target);
  useEffect(() => {
    if (!isHydrated) return;
    if (restoringHistoryRef.current) { restoringHistoryRef.current = false; return; }
    const timer = setTimeout(() => {
      const snapshot: CanvasFile = { version: 1, nodes, edges }; const last = historyRef.current.at(-1);
      if (!last || !sameCanvas(last, snapshot)) { historyRef.current = [...historyRef.current.slice(-29), snapshot]; futureRef.current = []; setHistoryCounts({ undo: historyRef.current.length - 1, redo: 0 }); }
    }, 300);
    return () => clearTimeout(timer);
  }, [nodes, edges, isHydrated]);
  const restoreHistory = useCallback((redo = false) => {
    const current: CanvasFile = { version: 1, nodes: latestNodesRef.current, edges: latestEdgesRef.current };
    if (redo) { const next = futureRef.current.pop(); if (!next) return; historyRef.current.push(next); restoringHistoryRef.current = true; setNodes(next.nodes); setEdges(next.edges); }
    else {
      const last = historyRef.current.at(-1); if (!last) return;
      if (!sameCanvas(last, current)) historyRef.current.push(current);
      if (historyRef.current.length < 2) return;
      futureRef.current.push(historyRef.current.pop()!); const previous = historyRef.current.at(-1)!;
      restoringHistoryRef.current = true; setNodes(previous.nodes); setEdges(previous.edges);
    }
    setHistoryCounts({ undo: historyRef.current.length - 1, redo: futureRef.current.length }); setCanvasMessage(redo ? "已重做画布操作。" : "已撤销画布操作；已经提交的生成任务会继续执行。");
  }, [setNodes, setEdges]);

  const pendingPromptJobs = useMemo(() => nodes.filter(node => node.data.promptJobId).map(node => node.data.promptJobId).join("|"), [nodes]);
  useEffect(() => {
    if (!pendingPromptJobs) return;
    let disposed = false; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const jobs = await Promise.allSettled(pendingPromptJobs.split("|").map(async id => { const response = await fetch(`/api/canvas/jobs?id=${encodeURIComponent(id)}`); const payload = await response.json() as { job?: CanvasJob }; return payload.job; }));
      if (disposed) return;
      setNodes(current => current.map(node => { const job = jobs.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []).find(job => job.id === node.data.promptJobId); return job && job.status !== "submitted" ? { ...node, data: { ...node.data, ...(job.status === "completed" && job.text ? { optimizedPrompt: job.text, ...(node.data.prompt === node.data.promptOptimizationSource ? { prompt: job.text } : {}) } : {}), promptJobId: undefined, promptOptimizationError: job.status === "error" ? job.error : node.data.prompt !== node.data.promptOptimizationSource ? "提示词已修改，优化建议已保留在下方，可按需使用。" : undefined } } : node; }));
      timer = setTimeout(poll, 5000);
    }; void poll(); return () => { disposed = true; clearTimeout(timer); };
  }, [pendingPromptJobs, setNodes]);
  const pendingGeminiJob = nodes.some(node => isCanvasGeminiModel(node.data.modelKey) && node.data.jobId && node.data.status === "submitted");
  const pendingCanvasJobs = useMemo(() => nodes.filter(node => node.data.jobId && node.data.status === "submitted").map(node => node.data.jobId).join("|"), [nodes]);
  useEffect(() => {
    if (!pendingCanvasJobs) return;
    let disposed = false; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (pendingGeminiJob) await ensureCanvasGeminiAccess();
      if (disposed) return;
      const results = await Promise.allSettled([...new Set(pendingCanvasJobs.split("|"))].map(async id => { const response = await fetch(`/api/canvas/jobs?id=${encodeURIComponent(id)}`, { cache: "no-store" }); const payload = await response.json() as { job?: CanvasJob; error?: string }; if (!response.ok) throw new Error(payload.error); return payload.job; }));
      if (disposed) return;
      setNodes(current => current.map(node => { const job = results.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []).find(job => job.id === node.data.jobId); return job && node.data.status === "submitted" ? { ...node, data: { ...node.data, ...jobNodePatch(job, node.data) } } : node; }));
      timer = setTimeout(poll, 5000);
    };
    void poll(); return () => { disposed = true; clearTimeout(timer); };
  }, [pendingCanvasJobs, pendingGeminiJob, setNodes]);

  const pendingVideoRecordIds = useMemo(() => nodes
    .filter((node) => node.data.kind === "video" && node.data.status === "submitted" && node.data.recordId)
    .map((node) => node.data.recordId as string)
    .sort()
    .join("|"), [nodes]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let restored: CanvasFile | null = null;
      try {
        restored = await readCanvasFile(storageKey);
      } catch {
        canvasDbPromise = null;
      }

      if (!restored) {
        try {
          const raw = window.localStorage.getItem(storageKey);
          restored = raw ? parseCanvasFile(JSON.parse(raw) as unknown) : null;
        } catch {
          window.localStorage.removeItem(storageKey);
        }
      }

      if (cancelled) return;
      if (restored) {
        setNodes(restored.nodes);
        setEdges(restored.edges);
        setSavedViewport(restored.viewport);
      }
      hydratedRef.current = true;
      setIsHydrated(true);
      if (restored?.viewport || restored?.nodes.length) {
        if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current);
        layoutFitTimerRef.current = setTimeout(() => {
          if (restored?.viewport) void setViewport(restored.viewport);
          else void fitView({ padding: 0.12, maxZoom: 1, duration: 300 });
        }, 160);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fitView, setEdges, setNodes, setViewport, storageKey]);

  useEffect(() => {
    if (!isHydrated) return;
    const eraseJobs = nodes.flatMap(({ data }) => data.eraseSelection && data.jobId && data.status !== "running" ? [`${data.jobId}/${data.status}`] : []).join("|");
    const checkpoint = eraseJobs && `${storageKey}/${eraseJobs}`;
    const saveImmediately = Boolean(checkpoint && checkpoint !== savedEraseJobs.current);
    let cancelled = false;
    let idleCallbackId: number | null = null;
    let fallbackTimerId: number | null = null;
    const save = () => {
      if (cancelled) return;
      const snapshot: CanvasFile = { version: 1, nodes: cleanNodesForSave(nodes), edges, viewport: savedViewport };
      if (saveImmediately) savedEraseJobs.current = checkpoint;
      setSaveState("saving");
      void persistCanvasFile(snapshot, storageKey)
        .then(() => { if (!cancelled) setSaveState("saved"); })
        .catch(() => {
          if (saveImmediately && savedEraseJobs.current === checkpoint) savedEraseJobs.current = "";
          if (!cancelled) { setSaveState("error"); setCanvasMessage("自动保存失败，请减少画布中的大型素材后重试。"); }
        });
    };
    const frame = window.requestAnimationFrame(() => saveImmediately ? save() : setSaveState("pending"));
    const timer = saveImmediately ? undefined : window.setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") {
        idleCallbackId = window.requestIdleCallback(save, { timeout: 3000 });
      } else {
        fallbackTimerId = window.setTimeout(save, 150);
      }
    }, 2000);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      if (idleCallbackId !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleCallbackId);
      }
      if (fallbackTimerId !== null) window.clearTimeout(fallbackTimerId);
    };
  }, [edges, isHydrated, nodes, savedViewport, storageKey]);

  useEffect(() => {
    if (!canvasMessage) return;
    let deferred = false;
    let timer: number;
    const dismiss = () => {
      if (canvasViewportRef.current?.querySelector('details[data-composer-popup][open]')) {
        deferred = true;
        timer = window.setTimeout(dismiss, 400);
      } else if (deferred) {
        deferred = false;
        timer = window.setTimeout(dismiss, 2000);
      } else setCanvasMessage("");
    };
    timer = window.setTimeout(dismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [canvasMessage]);

  useEffect(() => {
    if (!pendingVideoRecordIds) return;
    let cancelled = false;
    let timeoutId: number | undefined;
    const abortController = new AbortController();
    const trackedIds = new Set(pendingVideoRecordIds.split("|").filter(Boolean));

    const refreshSubmittedVideos = async () => {
      let shouldContinue = true;
      try {
        const query = encodeURIComponent([...trackedIds].join(","));
        const response = await fetch(`/api/libtv/video?ids=${query}`, {
          cache: "no-store",
          signal: abortController.signal,
        });
        const payload = (await response.json()) as { records?: CanvasVideoRecord[]; error?: string };
        if (!response.ok || !Array.isArray(payload.records)) {
          throw new Error(payload.error || "暂时无法读取视频进度。");
        }
        if (cancelled) return;

        const recordsById = new Map(payload.records.map((record) => [record.id, record]));
        const completedRecords = payload.records.filter((record) => trackedIds.has(record.id) && record.status === "completed" && record.videoUrl);
        const failedRecords = payload.records.filter((record) => trackedIds.has(record.id) && (record.status === "failed" || record.status === "cancelled"));
        const terminalIds = new Set([...completedRecords, ...failedRecords].map((record) => record.id));
        shouldContinue = [...trackedIds].some((recordId) => !terminalIds.has(recordId));

        setNodes((current) => current.map((canvasNode) => {
          const recordId = canvasNode.data.recordId;
          if (!recordId) return canvasNode;
          const record = recordsById.get(recordId);
          if (!record) return canvasNode;
          if (record.status === "completed" && record.videoUrl) {
            return {
              ...canvasNode,
              data: { ...canvasNode.data, status: "completed", error: "", videoUrl: record.videoUrl },
            };
          }
          if (record.status === "failed" || record.status === "cancelled") {
            return {
              ...canvasNode,
              data: {
                ...canvasNode.data,
                status: "error",
                error: record.error || (record.status === "cancelled" ? "视频生成已取消。" : "视频生成失败，请稍后重试。"),
              },
            };
          }
          return canvasNode;
        }));

        if (completedRecords.length) setCanvasMessage("视频生成完成，结果已显示在当前视频节点中。");
        if (failedRecords.length) setCanvasMessage(getPublicVideoErrorMessage(failedRecords[0]?.error, "视频生成失败，请稍后重试。"));
      } catch {
        if (abortController.signal.aborted || cancelled) return;
        shouldContinue = true;
      } finally {
        if (!cancelled && shouldContinue) timeoutId = window.setTimeout(() => void refreshSubmittedVideos(), 5000);
      }
    };

    void refreshSubmittedVideos();
    return () => {
      cancelled = true;
      abortController.abort();
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [pendingVideoRecordIds, setNodes]);

  const patchNode = useCallback((nodeId: string, patch: Partial<CanvasNodeData>) => {
    setNodes((current) => current.map((node) => {
      if (node.id !== nodeId) return node;
      const clearsTransientError = node.data.status === "error" && !("error" in patch) && !("status" in patch);
      return {
        ...node,
        data: {
          ...node.data,
          ...(clearsTransientError ? { status: "idle" as const, error: "" } : {}),
          ...patch,
        },
      };
    }));
  }, [setNodes]);

  const moveNode = useCallback((nodeId: string, position: CanvasPosition) => {
    setNodes((current) => current.map((node) => node.id === nodeId ? { ...node, position } : node));
  }, [setNodes]);

  const moveNodes = useCallback((updates: Array<{ id: string; position: CanvasPosition }>) => {
    if (!updates.length) return;
    const positions = new Map(updates.map((update) => [update.id, update.position]));
    const nodesById = new Map(latestNodesRef.current.map(node => [node.id, node]));
    for (const update of updates) { const group = nodesById.get(update.id); if (group?.data.kind !== "group") continue; const dx = update.position.x - group.position.x; const dy = update.position.y - group.position.y; for (const id of group.data.memberIds ?? []) { const member = nodesById.get(id); if (member && !positions.has(id)) positions.set(id, { x: member.position.x + dx, y: member.position.y + dy }); } }
    setNodes((current) => current.map((node) => {
      const position = positions.get(node.id);
      return position ? { ...node, position } : node;
    }));
  }, [setNodes]);

  const selectionDragHandlers = useCanvasSelectionDrag({
    nodes,
    enabled: active && isHydrated && !exiting && !isBoxSelecting && interactionMode === "select",
    zoom: viewport.zoom,
    gutter: MULTI_SELECTION_GUTTER,
    longPressMs: NODE_LONG_PRESS_MS,
    screenToFlowPosition,
    getNodesBounds,
    moveNodes,
    clearSelection: () => {
      setNodes(current => current.map(node => node.selected ? { ...node, selected: false } : node));
      clearSelectedEdges(); setSelectedNodeIds([]);
    },
  });

  const removeNode = useCallback((nodeId: string) => {
    setNodes((current) => current.filter((node) => node.id !== nodeId));
    setEdges((current) => current.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
  }, [setEdges, setNodes]);

  const appendGeneratingImageNode = useCallback((
    sourceNode: CanvasNode,
    prompt: string,
    settings: CanvasImageSettings,
    references: CanvasEditReference[],
  ) => {
    const outputId = createId("image");
    const outputNode: CanvasNode = {
      id: outputId,
      type: "workflow",
      position: findGeneratedImagePosition(sourceNode, latestNodesRef.current),
      data: {
        kind: "image",
        title: "正在生成",
        prompt,
        promptImageMentions: sourceNode.data.promptImageMentions,
        modelKey: sourceNode.data.modelKey,
        imageCount: settings.count,
        imageRatio: settings.ratio,
        imageResolution: settings.resolution,
        imageUrls: [],
        status: "running",
      },
    };

    setNodes((current) => [...current, outputNode]);
    setEdges((current) => [
      ...current,
      ...references.map(reference => ({
        id: createId("edge-image"),
        source: reference.id,
        target: outputId,
        animated: true,
      })),
    ]);
    setCanvasMessage("已创建关联图片节点，正在生成。");
    window.setTimeout(() => {
      void fitView({ nodes: [sourceNode, outputNode], padding: 0.24, maxZoom: 1, duration: 420 });
    }, 120);
    return outputId;
  }, [fitView, setEdges, setNodes]);

  const remixImage = useCallback(async (nodeId: string) => {
    if (activeGenerationsRef.current.has(nodeId)) return;
    const node = latestNodesRef.current.find((item) => item.id === nodeId);
    if (!node || node.data.kind !== "media" || !node.data.source || !node.data.mimeType?.startsWith("image/")) {
      patchNode(nodeId, { status: "error", error: "请选择一个已上传的图片素材节点。" });
      return;
    }

    const inputs = getCanvasInputNodes(nodeId, latestNodesRef.current, latestEdgesRef.current);
    const { textInputs } = collectSourceInputs(nodeId, node.data, inputs);
    const prompt = mergePrompt(node.data.prompt ?? "", textInputs);
    if (!prompt) {
      patchNode(nodeId, { status: "error", error: "请先输入二次创作提示词。" });
      return;
    }

    const settings: CanvasImageSettings = {
      count: 1,
      ratio: node.data.imageRatio ?? "1:1",
      resolution: node.data.imageResolution ?? "2k",
    };
    const imageInputs = inputs.filter(input => input.data.kind !== "text");
    const references = getCanvasMediaEditReferences(nodeId, node.data, imageInputs);
    if (references.length !== imageInputs.length + 1 || imageInputs.length > MAX_REFERENCE_FILES) {
      patchNode(nodeId, { status: "error", error: imageInputs.length > MAX_REFERENCE_FILES ? "最多连接 15 张参考图，请移除多余连线。" : "部分参考图已不可用，请替换图片或移除相应连线。" });
      return;
    }
    let resolvedPrompt: string;
    try { resolvedPrompt = replaceCanvasImageMentions(prompt, node.data.promptImageMentions, references, (_ref, index) => `图${index + 1}`); }
    catch (error) { patchNode(nodeId, { status: "error", error: error instanceof Error ? error.message : "参考图片已失效。" }); return; }
    const remixPrompt = references.length > 1 ? resolvedPrompt : [
      "请基于上传的参考图片进行二次创作。",
      "必须保留参考图中核心主体的外观、轮廓、比例、材质、包装结构和关键识别特征；只按照用户要求调整场景、构图、光线、色调或视觉表达。",
      resolvedPrompt,
    ].join("\n\n");

    activeGenerationsRef.current.add(nodeId);
    patchNode(nodeId, { status: "running", error: "", imageWarning: "" });
    const outputNodeId = appendGeneratingImageNode(node, prompt, settings, references);
    try {
      const result = await generateCanvasImages({
        prompt: remixPrompt,
        modelKey: node.data.modelKey,
        references,
        settings,
      });
      patchNode(outputNodeId, {
        title: "二创图片",
        status: "completed",
        error: "",
        imageCount: result.imageUrls.length,
        ...result,
      });
      patchNode(nodeId, { status: "completed", error: "" });
      setCanvasMessage("二次创作完成，已生成右侧关联图片节点。");
    } catch (error) {
      const message = error instanceof Error ? error.message : "图片二次创作失败，请稍后重试。";
      patchNode(outputNodeId, { title: "生成失败", status: "error", error: message });
      patchNode(nodeId, { status: "error", error: message });
    } finally {
      activeGenerationsRef.current.delete(nodeId);
    }
  }, [appendGeneratingImageNode, patchNode]);

  const performNodeRun = useCallback(async (nodeId: string, newNode?: CanvasNode) => {
    const currentNodes = latestNodesRef.current;
    const currentEdges = latestEdgesRef.current;
    const node = newNode ?? currentNodes.find((item) => item.id === nodeId);
    if (!node) return;
    const { textInputs, assets } = collectInputs(nodeId, currentNodes, currentEdges);
    const instruction = node.data.prompt?.trim() || "";
    const body = node.data.kind === "text" ? node.data.text?.trim() : "";
    const ownPrompt = instruction && body && instruction !== body
      ? `${instruction}\n\n当前节点正文：\n${body}`
      : instruction || body || "";
    const prompt = mergePrompt(ownPrompt, textInputs);

    if (node.data.kind !== "media" && node.data.kind !== "group" && !node.data.imageEffect) {
      const symphony = node.data.kind === "video" && isSymphonyModel(savedCanvasModelKey(node.data));
      const requestId = node.data.status === "error" && node.data.submissionUnknown && node.data.jobId && node.data.jobId.startsWith(symphonyPrefix) === symphony ? node.data.jobId : symphony ? symphonyPrefix + createClientId() : createId("canvas-job");
      let finishVideo = () => {};
      const videoFinished = new Promise<void>(resolve => { finishVideo = resolve; });
      const pendingVideo = node.data.kind === "video" ? { requestId, cancelled: false, posting: false, finished: videoFinished, finish: finishVideo } : undefined;
      if (pendingVideo) pendingVideoStartsRef.current.set(nodeId, pendingVideo);
      patchNode(nodeId, { status: "running", stageLabel: undefined, error: "", jobId: requestId, submissionUnknown: false, submissionStarted: false });
      let confirmedRejection = false;
      let posted = false;
      try {
        const kind = node.data.kind;
        const pinned = node.data.eraseSelection && node.data.effectSource;
        if (node.data.eraseSelection && !pinned) throw new Error("涂抹选区缺少原图，请重新选择图片。");
        const refs = pinned ? [{ id: pinned.nodeId, name: pinned.name, mimeType: pinned.mimeType, source: pinned.source }] : orderedCanvasReferences(assets, node.data);
        let modelKey = savedCanvasModelKey(node.data); let mode = node.data.generationMode ?? ""; let params = node.data.generationParams ?? {};
        if (pinned) { mode = "image2image"; params = {}; }
        else if (kind !== "video-clip") {
          const music = kind === "audio" && mode === "text2music";
          const catalog = await loadCanvasModels(kind, undefined, false, music);
          if (kind === "video" && node.data.videoDefaultsPending && !modelKey) {
            await refreshCanvasModelMarks();
            modelKey = prioritizeCanvasModels((catalog.models ?? []).filter(option => !isSymphonyModel(option.modelKey)), parseCanvasModelMarks(getCanvasModelMarks()), isLocalH3)[0]?.modelKey;
          } else modelKey = selectedCanvasModel(catalog.models ?? [], modelKey)?.modelKey;
          if (!modelKey) throw new Error("所选模型当前不可用，请在节点中重新选择模型。");
          const { schema } = await loadCanvasModels(kind, modelKey, false, music); if (!schema) throw new Error("无法读取模型参数。");
          if (symphony && !schema.config?.symphonyEnabled) throw new Error("Symphony 商家任务提交尚未启用。");
          const modes = getCanvasModes(schema, kind);
          if (!modes.includes(mode)) mode = kind === "video" && node.data.videoDefaultsPending && !node.data.videoModeAutoPending && modes.includes("mixed2video") ? "mixed2video" : inferCanvasMode(schema, kind, refs);
          params = kind === "video" && node.data.videoDefaultsPending ? defaultCanvasVideoParams(schema, mode, refs) : savedCanvasParams(node.data, schema, mode, refs);
          if (kind === "video" && node.data.videoDefaultsPending) patchNode(nodeId, { modelKey, videoModel: modelKey, generationMode: node.data.videoModeAutoPending ? undefined : mode === "mixed2video" ? mode : node.data.generationMode, generationParams: params, videoDefaultsPending: false, videoModeAutoPending: undefined, canvasDefaultRatio: undefined });
          const dimensions = kind === "image" && node.data.canvasDefaultRatio === "auto" && canvasNeedsAutoRatioDimensions(schema, mode, params, refs) ? await autoRatioReferenceDimensions(refs, currentNodes) : undefined;
          params = resolveCanvasRatioParams(schema, mode, params, refs, kind, node.data.canvasDefaultRatio, dimensions);
        }
        if (pendingVideo?.cancelled) return;
        let submittedReferences = refs;
        let submittedPrompt = prompt;
        let submittedMode = mode;
        if (kind === "text" && mode === "video2text") {
          const videos = refs.filter(ref => ref.mimeType.startsWith("video/"));
          const images = refs.filter(ref => ref.mimeType.startsWith("image/"));
          if (videos.length !== 1 || refs.length !== videos.length + images.length || images.length > 14) throw new Error("视频理解支持一个视频和最多 14 张图片参考。");
          const frames = await extractCanvasVideoFrames(videos[0], Math.min(4, 15 - images.length));
          submittedReferences = refs.flatMap(ref => ref.id === videos[0].id ? frames : [ref]);
          submittedMode = "image2text";
          const first = submittedReferences.indexOf(frames[0]) + 1;
          const last = first + frames.length - 1;
          submittedPrompt = `${prompt}\n\n第 ${first} 至 ${last} 张图片是同一参考视频按时间顺序抽取的 ${frames.length} 帧；仅分析可见画面，未提供声音。`;
        }
        if (symphony) {
          const text = replaceCanvasImageMentions(prompt, node.data.promptImageMentions, refs, (_, index) => `图片 ${index + 1}`);
          const form = await symphonySubmission(requestId, text, refs, modelKey ?? "", params);
          if (pendingVideo?.cancelled) return;
          if (pendingVideo) pendingVideo.posting = true;
          patchNode(nodeId, { submissionStarted: true });
          posted = true;
          const response = await fetch("/api/tk-videos", { method: "POST", body: form });
          const result = await response.json();
          if (!response.ok) {
            confirmedRejection = response.status < 500;
            throw new Error(result.error?.message || "Symphony 任务提交失败。");
          }
          if (symphonyPrefix + result.id !== requestId) throw new Error("无法核对 Symphony 任务编号。");
          patchNode(nodeId, { status: "submitted", jobId: requestId, stageLabel: result.immediate ? "已预留执行位置" : result.executionEnabled === false ? "排队中 · 等待店铺执行机" : "排队中", recordId: undefined });
          setCanvasMessage(result.executionEnabled === false ? "任务已保存，等待店铺执行机领取。" : "已提交 Symphony 商家任务，成片将显示在此视频节点。");
          return;
        }
        if (pendingVideo) pendingVideo.posting = true;
        patchNode(nodeId, { submissionStarted: true });
        posted = true;
        const request = fetch("/api/canvas/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId, kind, title: node.data.title, prompt: pinned ? node.data.eraseSelection?.replacementText || eraseImagePrompt : submittedPrompt, promptImageMentions: node.data.promptImageMentions, modelKey, mode: submittedMode, params, references: submittedReferences, rows: node.data.rows, clips: node.data.clips, mix: node.data.mix, shortcut: node.data.shortcut, eraseSelection: node.data.eraseSelection }) });
        const response = await request;
        const payload = await response.json() as { job?: CanvasJob; error?: string };
        if (!response.ok || !payload.job) { confirmedRejection = true; throw new Error(payload.error || "任务提交失败。"); }
        patchNode(nodeId, { ...jobNodePatch(payload.job, node.data), modelKey, generationMode: mode, generationParams: params, recordId: undefined });
        setCanvasMessage("节点任务已提交，完成后会自动显示结果。刷新或重新打开画布可继续查看。");
      } catch (error) {
        if (pendingVideo?.cancelled && !pendingVideo.posting) return;
        const submissionUnknown = posted && !confirmedRejection;
        if (submissionUnknown) {
          try { const response = await fetch(`/api/canvas/jobs?id=${encodeURIComponent(requestId)}`); const payload = await response.json() as { job?: CanvasJob }; if (response.ok && payload.job) { patchNode(nodeId, jobNodePatch(payload.job, node.data)); return; } } catch { /* The same request id is kept for a safe retry. */ }
        }
        patchNode(nodeId, { status: "error", jobId: submissionUnknown ? requestId : undefined, submissionUnknown, submissionStarted: submissionUnknown, error: error instanceof Error ? error.message : "节点生成失败。" });
      } finally { pendingVideo?.finish(); if (pendingVideoStartsRef.current.get(nodeId) === pendingVideo) pendingVideoStartsRef.current.delete(nodeId); }
      return;
    }

    if (node.data.kind === "text" || node.data.kind === "media") {
      const editReferences = node.data.kind === "media" && node.data.mimeType?.startsWith("image/")
        ? getCanvasMediaEditReferences(nodeId, node.data, getCanvasInputNodes(nodeId, currentNodes, currentEdges)) : undefined;
      const imageAssets = editReferences ?? assets.filter(asset => asset.mimeType.startsWith("image/")).slice(0, 5);
      let analysisPrompt = prompt || (node.data.kind === "media"
        ? "分析这张商品图片的产品外观、材质、目标用户、核心卖点和适合的电商视觉方向。"
        : imageAssets.length
          ? "结合参考图片分析产品，并给出清晰、可执行的电商视觉建议。"
          : "");
      if (editReferences) {
        try { analysisPrompt = replaceCanvasImageMentions(analysisPrompt, node.data.promptImageMentions, editReferences, (_ref, index) => `图${index + 1}`); }
        catch (error) { patchNode(nodeId, { status: "error", error: error instanceof Error ? error.message : "参考图片已失效。" }); return; }
        if (editReferences.length > 1) analysisPrompt = `图${editReferences.length}是待修改图，前面的图片是参考图。\n${analysisPrompt}`;
      }

      if (!analysisPrompt && !imageAssets.length) {
        patchNode(nodeId, { status: "error", error: "请输入分析要求，或连接一个参考节点。" });
        return;
      }

      patchNode(nodeId, { status: "running", error: "" });
      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            canvasModelKey: node.data.analysisModelKey ?? "backend-gpt:text",
            messages: [
              {
                role: "system",
                content: "你是专业的电商视觉策略与商品分析助手。请忠于参考图片，不臆造品牌、参数或功能；使用结构清晰、可直接用于后续图片和视频创作的中文回答。",
              },
              {
                role: "user",
                content: [
                  { type: "text", text: analysisPrompt },
                  ...await Promise.all(imageAssets.map(async asset => ({ type: "image_url", image_url: { url: asset.source.startsWith("/") ? await sourceToDataUrl(asset.source) : asset.source } }))),
                ],
              },
            ],
          }),
        });
        const payload = (await response.json()) as { text?: string; error?: string };
        if (!response.ok || !payload.text?.trim()) throw new Error(payload.error || "AI 分析没有返回结果。");
        patchNode(nodeId, node.data.kind === "text"
          ? { status: "completed", error: "", text: payload.text.trim() }
          : { status: "completed", error: "", analysis: payload.text.trim() });
        setCanvasMessage(node.data.kind === "text"
          ? "文本生成完成，结果已写回当前节点，可从右侧继续连接引用。"
          : "素材分析完成。");
      } catch (error) {
        const message = error instanceof Error ? error.message : "AI 分析失败，请稍后重试。";
        patchNode(nodeId, { status: "error", error: message });
      }
      return;
    }

    if (!prompt && !(node.data.kind === "image" && node.data.imageEffect)) {
      patchNode(nodeId, { status: "error", error: "请填写提示词，或连接一个文本节点。" });
      return;
    }

    patchNode(nodeId, { status: "running", error: "", imageWarning: "", imageProgress: undefined });

    try {
      if (node.data.kind === "image") {
        const ownReferences = (node.data.imageUrls ?? []).map((source: string, index: number): ReferenceAsset => ({
          name: `${node.data.title || "AI 图片"}-${index + 1}.png`,
          mimeType: "image/png",
          source,
        }));
        const effectReference = node.data.imageEffect ? resolveCanvasEffectReference(nodeId, node.data.effectSource, currentNodes, currentEdges) : undefined;
        if (node.data.imageEffect && !effectReference) throw new Error("请连接一个有效的图片参考节点，此功能不能在没有原图时生成。");
        const imageReferences = effectReference ? [effectReference] : [...ownReferences, ...assets.filter((asset) => asset.mimeType.startsWith("image/"))].slice(0, MAX_REFERENCE_FILES);
        if (effectReference) patchNode(nodeId, { effectSource: effectReference });
        const settings: CanvasImageSettings = {
          count: node.data.imageCount ?? 1,
          ratio: node.data.imageRatio ?? "1:1",
          resolution: node.data.imageResolution ?? "2k",
        };
        const result = await generateCanvasImages({ prompt, modelKey: node.data.modelKey, references: imageReferences, settings, effect: node.data.imageEffect, onProgress: node.data.imageEffect?.kind === "angles" ? (done, total) => patchNode(nodeId, { imageProgress: { done, total } }) : undefined });
        patchNode(nodeId, { status: "completed", error: "", imageCount: result.imageUrls.length, activeImageIndex: 0, imageProgress: undefined, ...result });
        setCanvasMessage(result.imageWarning ? "图片已返回，请查看节点中的生成结果与分辨率提示。" : "图片生成完成，结果已写回当前节点，可从右侧继续连接引用。");
        return;
      }

      const convertedReferences = await Promise.all(
        assets.map(async (asset) => ({
          name: asset.name,
          mimeType: asset.mimeType,
          dataUrl: await sourceToDataUrl(asset.source),
        })),
      );
      const selectedModel = videoModels.find((model) => model.value === node.data.videoModel);
      const response = await fetch("/api/libtv/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: node.data.title || "AI 视频",
          prompt,
          settings: {
            mode: node.data.videoMode ?? "creative",
            model: node.data.videoModel ?? "star-video2",
            modelLabel: selectedModel?.label ?? node.data.videoModel ?? "Seedance 2.0 VIP",
            duration: node.data.videoDuration ?? "5s",
            ratio: node.data.videoRatio ?? "16:9",
            quality: node.data.videoQuality ?? "720p",
          },
          referenceImages: convertedReferences,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        record?: {
          id?: string;
          videoUrl?: string;
          status?: "completed" | "submitted" | "failed" | "cancelled";
          error?: string;
        };
      };
      if (!response.ok || !payload.record) throw new Error(payload.error || "视频生成没有返回任务记录。");
      const videoCompleted = payload.record.status === "completed" && Boolean(payload.record.videoUrl);
      patchNode(nodeId, {
        status: videoCompleted ? "completed" : "submitted",
        error: "",
        recordId: payload.record.id,
        videoUrl: payload.record.videoUrl,
      });
      setCanvasMessage(videoCompleted
        ? "视频生成完成，结果已写回当前节点。"
        : "视频任务已提交，当前节点会在生成完成后自动更新。");
    } catch (error) {
      const message = node.data.kind === "video" ? getPublicVideoErrorMessage(error, "生成失败，请稍后重试。") : error instanceof Error ? error.message : "图片生成失败，请稍后重试。";
      patchNode(nodeId, { status: "error", error: message, imageProgress: undefined });
    }
  }, [patchNode]);

  const cancelVideo = useCallback(async (nodeId: string) => {
    const node = latestNodesRef.current.find(item => item.id === nodeId);
    if (!node || node.data.kind !== "video") return;
    const pending = pendingVideoStartsRef.current.get(nodeId);
    if (pending && !pending.posting) {
      pending.cancelled = true;
      patchNode(nodeId, { status: "idle", jobId: undefined, error: "", submissionStarted: false, submissionUnknown: false });
      setCanvasMessage("已在提交前取消视频生成，未消耗积分。");
      return;
    }
    const jobId = pending?.requestId ?? node.data.jobId;
    if (!jobId) { setCanvasMessage("无法确认任务状态，请稍后再试。"); return; }
    try {
      if (pending) await pending.finished;
      const response = await fetch(`/api/canvas/jobs?id=${encodeURIComponent(jobId)}`, { method: "DELETE" });
      const payload = await response.json() as { job?: CanvasJob; error?: string };
      if (!response.ok || !payload.job) throw new Error(typeof payload.error === "string" ? payload.error : (payload.error as {message?:string} | undefined)?.message || "无法取消视频任务。");
      patchNode(nodeId, jobNodePatch(payload.job, node.data));
      setCanvasMessage(payload.job.status === "cancelled" ? "已在提交前取消视频生成，未消耗积分。" : "任务已结束，状态已更新。");
    } catch (error) { window.alert(error instanceof Error ? error.message : "无法确认视频任务状态，请稍后重试。"); }
  }, [patchNode]);

  const runNode = useCallback(async function executeNode(nodeId: string): Promise<void> {
    if (activeGenerationsRef.current.has(nodeId)) return;
    const node = latestNodesRef.current.find(item => item.id === nodeId);
    if (!node || node.data.status === "submitted") return;
    activeGenerationsRef.current.add(nodeId);
    try {
      if (node.data.kind === "group") {
        patchNode(nodeId, { status: "running", error: "" });
        try {
          for (const id of canvasExecutionOrder(node.data.memberIds ?? [], latestEdgesRef.current.filter(isCanvasInputEdge))) {
            let child = latestNodesRef.current.find(item => item.id === id);
            if (!child || child.data.kind === "media" || child.data.status === "completed") continue;
            await executeNode(id);
            child = latestNodesRef.current.find(item => item.id === id);
            // A frame lets the state commit before checking the submitted job.
            await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
            child = latestNodesRef.current.find(item => item.id === id);
            while (child && (child.data.status === "running" || child.data.status === "submitted")) {
              await new Promise(resolve => setTimeout(resolve, 4000));
              if (!child.data.jobId) { child = latestNodesRef.current.find(item => item.id === id); continue; }
              const response = await fetch(`/api/canvas/jobs?id=${encodeURIComponent(child.data.jobId)}`); const payload = await response.json() as { job?: CanvasJob; error?: string };
              if (!response.ok || !payload.job) throw new Error(payload.error || "上游任务查询失败。");
              patchNode(id, jobNodePatch(payload.job));
              await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
              child = latestNodesRef.current.find(item => item.id === id);
              if (!latestNodesRef.current.some(item => item.id === nodeId)) return;
            }
            if (child?.data.status === "error") throw new Error(`${child.data.title}：${child.data.error}`);
          }
          patchNode(nodeId, { status: "completed", error: "" });
        } catch (error) { patchNode(nodeId, { status: "error", error: error instanceof Error ? error.message : "流程执行失败。" }); }
      } else await performNodeRun(nodeId);
    }
    finally { activeGenerationsRef.current.delete(nodeId); }
  }, [performNodeRun, patchNode]);

  const addNode = useCallback((kind: Exclude<CreatableNodeKind, "media" | "group">, position?: CanvasPosition) => {
    const center = position ?? screenToFlowPosition({ x: window.innerWidth * 0.62, y: window.innerHeight * 0.46 });
    const id = createId(kind);
    const data = createCanvasNodeData(kind);
    if (kind === "video") data.title = nextVideoNodeTitle(latestNodesRef.current);
    setNodes((current) => [...current.map(node => ({ ...node, selected: false })), { id, type: "workflow", position: center, data, selected: true }]);
    if (pendingConnection) {
      const connections: Connection[] = pendingConnection.nodeIds.map((nodeId) => (
        pendingConnection.handleType === "source"
          ? {
              source: nodeId,
              sourceHandle: pendingConnection.handleId,
              target: id,
              targetHandle: null,
            }
          : {
              source: id,
              sourceHandle: null,
              target: nodeId,
              targetHandle: pendingConnection.handleId,
            }
      )).filter(connection => !getCanvasConnectionError(connection.source, connection.target, [...latestNodesRef.current, { id, data }], latestEdgesRef.current));
      setEdges((current) => connections.reduce(
        (nextEdges, connection) => addEdge(
          { ...connection, animated: true },
          nextEdges,
        ),
        current,
      ));
      setCanvasMessage(connections.length ? `节点已创建，并连接 ${connections.length} 个已选节点。` : "节点已创建。视频完成后才能作为上游参考，素材节点只能作为输入源。");
    }
    setContextMenuPosition(null);
    setPendingConnection(null);
  }, [pendingConnection, screenToFlowPosition, setEdges, setNodes]);

  const closeContextMenu = useCallback(() => {
    setContextMenuPosition(null);
    setNodeContextMenu(null);
    setPendingConnection(null);
    multiConnectionDragRef.current = null;
    setMultiConnectionDrag(null);
    clearSelectedEdges();
  }, [clearSelectedEdges]);

  const rememberNodes = useCallback((ids: string[]) => {
    const snapshot = captureCanvasClipboard(latestNodesRef.current, latestEdgesRef.current, ids);
    if (!snapshot) return null;
    if (!snapshot.selectedIds.every(id => lastPastedNodeIdsRef.current.includes(id))) lastPastedNodeIdsRef.current = [];
    const token = rememberCanvasClipboard(canvasId, snapshot);
    // The media stays in memory. A native copy event also works on HTTP LAN sites.
    const markCopy = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      event.clipboardData.setData("text/plain", snapshot.nodes.map(node => node.data.title).join("\n"));
      event.clipboardData.setData(canvasClipboardType, token);
      event.preventDefault();
    };
    document.addEventListener("copy", markCopy);
    try { document.execCommand("copy"); } finally { document.removeEventListener("copy", markCopy); }
    clipboardOriginRef.current = canvasId;
    setNodeClipboard(snapshot);
    return snapshot;
  }, [canvasId]);

  const copySelectedNodes = useCallback(() => {
    const snapshot = rememberNodes(selectedNodeIds);
    if (snapshot) setCanvasMessage(`已复制 ${snapshot.selectedIds.length} 个节点，可在本标签页的其他画布中粘贴。`);
  }, [rememberNodes, selectedNodeIds]);

  const pasteNodes = useCallback((position?: CanvasPosition) => {
    if (!nodeClipboard || !hydratedRef.current) return;
    const bounds = canvasViewportRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width < 1 || bounds.height < 1) return;
    const padding = { x: 24, top: 56, bottom: nodeClipboard.selectedIds.length === 1 ? Math.min(280, bounds.height * .4) : 100 };
    const topLeft = screenToFlowPosition({ x: bounds.left + padding.x, y: bounds.top + padding.top });
    const bottomRight = screenToFlowPosition({ x: bounds.right - padding.x, y: bounds.bottom - padding.bottom });
    const visible = { ...topLeft, width: Math.max(1, bottomRight.x - topLeft.x), height: Math.max(1, bottomRight.y - topLeft.y) };
    const lastNodes = latestNodesRef.current.filter(node => lastPastedNodeIdsRef.current.includes(node.id));
    const lastBounds = lastNodes.length ? {
      x: Math.min(...lastNodes.map(node => node.position.x)),
      y: Math.min(...lastNodes.map(node => node.position.y)),
      width: 0,
      height: 0,
    } : undefined;
    if (lastBounds) {
      lastBounds.width = Math.max(...lastNodes.map(node => node.position.x + (node.measured?.width ?? node.width ?? 320))) - lastBounds.x;
      lastBounds.height = Math.max(...lastNodes.map(node => node.position.y + (node.measured?.height ?? node.height ?? 216))) - lastBounds.y;
    }
    // Panning to another scene starts a new local sequence in that visible area.
    const previous = lastBounds && lastBounds.x < visible.x + visible.width && lastBounds.x + lastBounds.width > visible.x && lastBounds.y < visible.y + visible.height && lastBounds.y + lastBounds.height > visible.y ? lastBounds : undefined;
    const pasted = pasteCanvasClipboard(nodeClipboard, latestNodesRef.current, createId, position, visible, previous, clipboardOriginRef.current === canvasId);
    lastPastedNodeIdsRef.current = pasted.nodes.map(node => node.id);
    // Reserve this paste immediately so consecutive shortcuts cannot choose the same slot.
    latestNodesRef.current = [...latestNodesRef.current.map(node => ({ ...node, selected: false })), ...pasted.nodes];
    latestEdgesRef.current = [...latestEdgesRef.current, ...pasted.edges];
    setNodes(latestNodesRef.current);
    setEdges(latestEdgesRef.current);
    setSelectedNodeIds(pasted.selectedIds);
    setInspectorOpen(true);
    closeContextMenu();
    if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current);
    if (pasted.viewport) {
      const zoom = Math.min((bounds.width - padding.x * 2) / pasted.viewport.width, (bounds.height - padding.top - padding.bottom) / pasted.viewport.height);
      void setViewport({ x: padding.x - pasted.viewport.x * zoom, y: padding.top - pasted.viewport.y * zoom, zoom });
    }
    setCanvasMessage(`已粘贴 ${pasted.nodes.length} 个节点，保留内容与参考关系，可撤销。`);
  }, [canvasId, nodeClipboard, setNodes, setEdges, closeContextMenu, screenToFlowPosition, setViewport]);

  const focusNewNode = useCallback((position: CanvasPosition) => {
    setInspectorOpen(true);
    if (window.innerWidth <= 1000) setSidebarOpen(false);
    window.requestAnimationFrame(() => void setCenter(position.x + 160, position.y + 130, { zoom: .85, duration: 260 }));
  }, [setCenter]);

  const duplicateNode = useCallback((nodeId: string, updateClipboard = true) => {
    const existing = latestNodesRef.current;
    const source = existing.find(node => node.id === nodeId);
    if (!source) return;
    const snapshot = updateClipboard ? rememberNodes([nodeId]) : captureCanvasClipboard(existing, latestEdgesRef.current, [nodeId]);
    if (!snapshot) return;
    const origin = { x: source.position.x + (source.measured?.width ?? source.width ?? 320) + 72, y: source.position.y };
    const pasted = pasteCanvasClipboard(snapshot, existing, createId, origin);
    setNodes(current => [...current.map(node => node.selected ? { ...node, selected: false } : node), ...pasted.nodes]);
    setEdges(current => [...current, ...pasted.edges]);
    setSelectedNodeIds(pasted.selectedIds);
    closeContextMenu();
    const copy = pasted.nodes.find(node => node.selected);
    if (copy && source.data.kind !== "group") focusNewNode(copy.position);
    setCanvasMessage("已复制节点，保留设置、内容和上游参考。");
  }, [closeContextMenu, focusNewNode, rememberNodes, setEdges, setNodes]);

  const openImageErase = useCallback((nodeId: string, revise = false) => {
    const node = latestNodesRef.current.find(item => item.id === nodeId);
    if (!node) return;
    const image = revise ? node.data.effectSource : getCanvasSelectedImage(node.data);
    if (!image) return;
    const sourceId = revise && node.data.effectSource ? node.data.effectSource.nodeId : nodeId;
    setEraseTarget({ canvasId, source: { ...image, nodeId: latestNodesRef.current.some(item => item.id === sourceId) ? sourceId : nodeId }, initial: revise ? node.data.eraseSelection : undefined });
  }, [canvasId]);

  const openImageCrop = useCallback((nodeId: string) => {
    const node = latestNodesRef.current.find(item => item.id === nodeId);
    const image = node && getCanvasSelectedImage(node.data);
    if (image) setCropTarget({ canvasId, nodeId, source: image.source });
  }, [canvasId]);

  const applyImageCrop = (source: string, width: number, height: number) => {
    if (!cropTarget || cropTarget.canvasId !== canvasId) return;
    const origin = latestNodesRef.current.find(node => node.id === cropTarget.nodeId);
    setCropTarget(null);
    if (!origin) { setCanvasMessage("原图节点已移除，请重新选择图片。"); return; }
    const size = getCanvasUploadedImageSize({ width, height });
    const position = findCanvasInsertionPosition({ x: origin.position.x + (origin.measured?.width ?? 320) + 224, y: origin.position.y + 100 }, latestNodesRef.current.map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 260 })), size);
    const id = createId("media");
    setNodes(current => [...current.map(node => node.selected ? { ...node, selected: false } : node), { id, type: "workflow", position, selected: true, data: { kind: "media", title: "裁剪图片", fileName: "裁剪图片.png", source, mimeType: "image/png", isCroppedImage: true, mediaDimensions: { width, height }, status: "idle" } }]);
    setEdges(current => addEdge({ id: createId("edge"), source: origin.id, target: id, targetHandle: VIDEO_FRAME_HANDLE }, current));
    setSelectedNodeIds([id]);
    setCanvasMessage("裁剪结果已添加到画布。");
  };

  const applyImageErase = (selection: CanvasEraseSelection) => {
    if (!eraseTarget || eraseTarget.canvasId !== canvasId) return;
    const source = latestNodesRef.current.find(node => node.id === eraseTarget.source.nodeId);
    setEraseTarget(null);
    if (!source) { setCanvasMessage("原图节点已移除，请重新选择图片。"); return; }
    const position = findCanvasInsertionPosition({ x: source.position.x + (source.measured?.width ?? 320) + 64, y: source.position.y },
      latestNodesRef.current.map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 260 })), { width: 320, height: 300 });
    const result: CanvasNode = { id: createId("image"), type: "workflow", position, selected: true, data: {
      kind: "image", title: selection.replacementText ? "涂抹修改" : "涂抹消除", status: "running", prompt: selection.replacementText || eraseImagePrompt, modelKey: source.data.modelKey,
      effectSource: eraseTarget.source, eraseSelection: selection, generationMode: "image2image", imageUrls: [],
    } };
    setNodes(current => [...current.map(node => node.selected ? { ...node, selected: false } : node), result]);
    setEdges(current => addEdge({ id: createId("edge"), source: source.id, target: result.id }, current));
    focusNewNode(position);
    void performNodeRun(result.id, result);
  };

  const createBranch = useCallback((nodeId: string, kind: Exclude<CreatableNodeKind, "media" | "group">, shortcutId?: string) => {
    const source = latestNodesRef.current.find(node => node.id === nodeId);
    if (!source) return;
    const shortcut = canvasImageShortcuts.find(item => item.id === shortcutId);
    const imageEffect = kind === "image" ? createCanvasImageEffect(shortcutId) : undefined;
    const selectedImage = imageEffect ? getCanvasSelectedImage(source.data) : undefined;
    if (imageEffect && !selectedImage) { setCanvasMessage("请选择一张已上传或已生成的图片作为参考。"); return; }
    const position = findCanvasInsertionPosition({ x: source.position.x + (source.measured?.width ?? 320) + 270, y: source.position.y + 100 }, latestNodesRef.current.map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 260 })), { width: 320, height: kind === "text" ? 280 : 700 });
    const id = createId(kind);
    const music = kind === "audio" && shortcutId === "music";
    const data: CanvasNodeData = {
      kind, title: shortcut?.label || (kind === "text" ? "素材分析" : kind === "video" ? nextVideoNodeTitle(latestNodesRef.current) : getNodeTitle(kind)), status: "idle",
      prompt: imageEffect ? "" : shortcut?.prompt || (kind === "text" ? "分析上游素材的主体、特征、卖点与视觉表现。" : ""),
      ...(music ? { title: "器乐配乐", generationMode: "text2music", modelKey: source.data.modelKey?.startsWith("backend-gpt:") ? source.data.modelKey : undefined } : {}),
      ...(kind === "image" ? { imageCount: shortcut?.count || 1, imageRatio: imageEffect ? "source" : "auto", canvasDefaultRatio: imageEffect ? undefined : "auto" as const, imageResolution: shortcutId === "detail" ? "4k" as const : source.data.imageResolution || "2k", imageUrls: [], imageEffect, modelKey: source.data.kind === "image" || source.data.kind === "media" ? source.data.modelKey : undefined, effectSource: selectedImage ? { ...selectedImage, nodeId } : undefined } : {}),
      ...(kind === "video" ? { videoMode: "creative", videoDefaultsPending: true } : {}),
    };
    setNodes(current => [...current.map(node => ({ ...node, selected: false })), { id, type: "workflow", position, selected: true, data }]);
    setEdges(current => addEdge({ id: createId("edge"), source: nodeId, target: id }, current));
    closeContextMenu();
    focusNewNode(position);
    setCanvasMessage(source.data.kind === "video" && !source.data.videoUrl && !source.data.videoReference?.source ? `${data.title}节点已创建；添加或生成视频后，下游可使用该参考。` : `${data.title}节点已创建并连接参考。请检查提示词和参数，再手动生成。`);
  }, [closeContextMenu, focusNewNode, setEdges, setNodes]);

  const createShotNodes = useCallback((nodeId: string, kind: "image" | "video") => {
    const source = latestNodesRef.current.find(node => node.id === nodeId); if (!source?.data.rows?.length) return;
    const shots = normalizeShotRows(source.data.rows);
    const inserted: CanvasNode[] = shots.map((row, index) => ({ id: createId(kind), type: "workflow", position: { x: source.position.x + 620, y: source.position.y + index * 620 }, data: { kind, title: `镜头 ${index + 1} · ${kind === "image" ? "分镜图" : "视频"}`, prompt: (kind === "image" ? row.imageGenerationPrompt : row.videoMotionPrompt) || row.plotDescription, ...(kind === "image" ? { imageRatio: "auto", canvasDefaultRatio: "auto" as const } : { videoDefaultsPending: true }), status: "idle" } }));
    setNodes(current => [...current.map(node => ({ ...node, selected: false })), ...inserted]);
    // Keep reference media; avoid connecting the complete script to every individual shot.
    const inbound = latestEdgesRef.current.filter(edge => edge.target === nodeId && latestNodesRef.current.find(node => node.id === edge.source)?.data.kind !== "text");
    setEdges(current => [...current, ...inserted.flatMap(node => inbound.map(edge => ({ ...edge, id: createId("edge"), target: node.id })))]);
    setCanvasMessage(`已拆分 ${shots.length} 个${kind === "image" ? "图片" : "视频"}节点，完善参数后逐个生成。`);
    void fitView({ padding: .2, duration: 250 });
  }, [fitView, setEdges, setNodes]);
  const extractFrame = useCallback(async (nodeId: string, source: string, time: number, player?: HTMLVideoElement) => {
    try {
      let dimensions: CanvasImageDimensions | undefined;
      const capture = (video: HTMLVideoElement) => { const canvas = document.createElement("canvas"); canvas.width = video.videoWidth; canvas.height = video.videoHeight; const context = canvas.getContext("2d"); if (!context || !canvas.width || !canvas.height || video.readyState < 2) throw new Error("未读取到视频画面。"); context.drawImage(video, 0, 0); dimensions = { width: canvas.width, height: canvas.height }; return canvas.toDataURL("image/png"); };
      let image: string | undefined;
      if (player) { try { image = capture(player); } catch { /* A cross-origin player may need the existing trusted download proxy. */ } }
      if (!image) {
      const video = document.createElement("video"); video.crossOrigin = "anonymous"; video.preload = "auto";
      video.src = canvasFrameSource(nodeId, source, "video-frame");
      image = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("读取视频帧超时，请先下载视频再上传。")), 20000);
        const finish = () => { try { clearTimeout(timeout); resolve(capture(video)); } catch { clearTimeout(timeout); reject(new Error("该视频源不允许读取画面，请下载视频后上传再提取帧。")); } };
        video.onloadeddata = () => { const seek = Math.min(Math.max(0, time), Math.max(0, video.duration - .04)); if (seek < .001) finish(); else { video.onseeked = finish; video.currentTime = seek; } };
        video.onerror = () => { clearTimeout(timeout); reject(new Error("无法读取此视频，请检查素材链接。")); }; video.load();
      });
      video.removeAttribute("src"); video.load();
      }
      const origin = latestNodesRef.current.find(node => node.id === nodeId); if (!origin) return;
      const originWidth = getNode(nodeId)?.measured?.width ?? 320;
      const occupied = getNodes().filter(node => node.data.kind !== "group").map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 216 }));
      const position = findCanvasInsertionPosition({ x: origin.position.x + originWidth + 64 + 160, y: origin.position.y + 100 }, occupied, getCanvasUploadedImageSize(dimensions));
      const frameId = createId("frame");
      setSelectedNodeIds([frameId]);
      setNodes(current => [...current.map(node => ({ ...node, selected: false })), { id: frameId, type: "workflow", position, selected: true, data: { kind: "media", title: `${origin.data.title} · ${time.toFixed(2)}s`, source: image, mimeType: "image/png", isVideoFrame: true, mediaDimensions: dimensions, fileName: `frame-${time.toFixed(2)}.png`, status: "completed" } }]);
      setEdges(current => addEdge(videoFrameEdge(nodeId, frameId), current));
      setCanvasMessage("视频帧已加入画布，并已连接来源视频。");
    } catch (error) { setCanvasMessage(error instanceof Error ? error.message : "提取画面失败。"); }
  }, [getNode, getNodes, setEdges, setNodes]);

  const previewNode = useCallback((nodeId: string) => {
    const node = latestNodesRef.current.find(item => item.id === nodeId);
    if (!node) return;
    const items = getCanvasNodePreviewItems(node.data);
    if (items.length) setPreview({ items, index: getCanvasImageIndex(node.data.activeImageIndex, items.length) });
  }, []);

  const copyText = useCallback(async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCanvasMessage("文本已复制。"); return true; }
    catch { setCanvasMessage("剪贴板不可用，请在预览中选中文本后手动复制。"); return false; }
  }, []);
  const copyNodeText = useCallback((nodeId: string) => {
    const data = latestNodesRef.current.find(node => node.id === nodeId)?.data;
    const text = data?.kind === "text" ? canvasTextContent(data) : data?.text || data?.analysis || data?.prompt;
    if (text) void copyText(text);
  }, [copyText]);

  const copySelectedImage = useCallback(async () => {
    const data = latestNodesRef.current.find(node => node.id === selectedNodeIds[0])?.data;
    const image = data && getCanvasSelectedImage(data);
    if (!image) return;
    try {
      await copyCanvasImage(image.source);
      setCanvasMessage("图片已复制，可粘贴到其他应用。");
    } catch (error) {
      setCanvasMessage(error instanceof Error && error.name !== "NotAllowedError" && error.name !== "TypeError" ? error.message : "图片未能复制，请允许浏览器访问剪贴板后重试，或下载图片使用。");
    }
  }, [selectedNodeIds]);

  const downloadItem = useCallback(async (item: CanvasPreviewItem, recordId?: string) => {
    try {
      let blob: Blob;
      let response: Response | undefined;
      if (item.type === "text") blob = new Blob([item.source], { type: "text/plain;charset=utf-8" });
      else {
        let source = item.source;
        if (item.type === "video" && /^https:\/\//i.test(source)) {
          const url = new URL(source);
          if (url.hostname === "liblib.art" || url.hostname.endsWith(".liblib.art")) {
            const params = new URLSearchParams({ id: recordId || "canvas-preview", name: item.title, url: source });
            source = `/api/videos/download?${params}`;
          }
        }
        ({ blob, response } = await fetchDownloadBlob(source, {}, item.type === "video" ? "video" : "media"));
      }
      const extension = item.type === "text" ? "txt" : item.type === "video" ? blob.type.includes("webm") ? "webm" : blob.type.includes("quicktime") ? "mov" : "mp4" : item.type === "audio" ? blob.type.includes("wav") ? "wav" : "mp3" : blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
      const fallback = `${item.title.replace(/[<>:"/\\|?*]/g, "_").replace(/\.(png|jpe?g|webp|mp4|webm|mov|txt)$/i, "")}.${extension}`;
      saveBlobAsDownload(blob, response ? getResponseDownloadFilename(response, fallback) : fallback);
      setCanvasMessage("下载已开始。");
    } catch (error) { setCanvasMessage(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "素材无法下载，请检查原链接或浏览器下载权限。"); }
  }, []);
  const downloadNode = useCallback(async (nodeId: string) => {
    const data = latestNodesRef.current.find(node => node.id === nodeId)?.data;
    if (!data || activeDownloadsRef.current.has(nodeId)) return;
    activeDownloadsRef.current.add(nodeId);
    setCanvasMessage("正在准备下载，请稍候。");
    try {
      if (data.kind === "text" && (data.text !== undefined || !data.jobId)) {
        const content = canvasTextContent(data);
        if (content) await downloadItem({ type: "text", source: content, title: data.title });
        else setCanvasMessage("没有可下载的内容。");
      } else if (data.jobId && !data.jobId.startsWith(symphonyPrefix) && data.status === "completed") {
        const isText = ["text", "script", "storyboard"].includes(data.kind);
        if (isCanvasGeminiModel(data.modelKey)) await ensureCanvasGeminiAccess();
        const { blob, response } = await fetchDownloadBlob(`/api/canvas/jobs/download?id=${encodeURIComponent(data.jobId)}`, {}, isText ? "text" : "media");
        const fallbackExtension = isText ? "txt" : blob.type.includes("zip") ? "zip" : data.kind === "video" || data.kind === "video-clip" ? "mp4" : data.kind === "audio" ? "mp3" : "png";
        saveBlobAsDownload(blob, getResponseDownloadFilename(response, `${data.title}.${fallbackExtension}`));
        setCanvasMessage("下载已开始。");
      } else {
        const items = getCanvasNodePreviewItems(data);
        const item = items[getCanvasImageIndex(data.activeImageIndex, items.length)];
        if (item) await downloadItem(item, data.recordId);
        else setCanvasMessage("没有可下载的内容。");
      }
    } catch (error) { setCanvasMessage(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "下载失败，请检查网络连接后重试。"); }
    finally { activeDownloadsRef.current.delete(nodeId); }
  }, [downloadItem]);
  const [batchDownloadMode, setBatchDownloadMode] = useState<CanvasBatchMode | null>(null);
  const [batchDownloadResult, setBatchDownloadResult] = useState<CanvasBatchDownloadResult | null>(null);
  const batchDownloadActiveRef = useRef(false);
  const selectedDownloadItems = useMemo(() => {
    const selected = new Set(selectedNodeIds);
    return collectCanvasBatchItems(nodes.filter(node => selected.has(node.id)));
  }, [nodes, selectedNodeIds]);
  const downloadSelectedNodes = useCallback(async (mode: CanvasBatchMode) => {
    if (batchDownloadActiveRef.current) return;
    batchDownloadActiveRef.current = true;
    setBatchDownloadMode(mode);
    try {
      const files: CanvasPreparedFile[] = [];
      const { failed } = await downloadCanvasBatch(selectedDownloadItems, mode, {
        save: (blob, name) => { files.push({ blob, name }); },
        onProgress: (current, total) => setCanvasMessage(`正在准备素材 ${current} / ${total}…`),
      });
      setCanvasMessage("");
      setBatchDownloadResult({ files, failed, mode, count: selectedDownloadItems.length });
    } catch (error) {
      setCanvasMessage(error instanceof Error ? error.message : "下载失败，请稍后重试。");
    } finally { batchDownloadActiveRef.current = false; setBatchDownloadMode(null); }
  }, [selectedDownloadItems]);
  const replaceMedia = useCallback((nodeId: string) => {
    replaceMediaNodeRef.current = nodeId;
    mediaInputRef.current?.click();
  }, []);
  const showNodeSettings = useCallback((nodeId: string) => {
    setNodes(current => current.map(node => ({ ...node, selected: node.id === nodeId })));
    setInspectorOpen(true);
    if (window.innerWidth <= 1000) setSidebarOpen(false);
  }, [setNodes]);

  const resolveMultiConnectionTarget = useCallback((drag: MultiConnectionDrag, point: CanvasPosition): CanvasMultiConnectionTarget | undefined => {
    const viewportElement = canvasViewportRef.current;
    const hit = document.elementFromPoint(point.x, point.y);
    if (!viewportElement || !hit || hit.closest('[data-node-composer], .react-flow__panel, .qyh-canvas-context-menu, .qyh-canvas-node-menu')) return undefined;
    const element = hit.closest<HTMLElement>(".react-flow__node[data-id]");
    const id = element && viewportElement.contains(element) ? element.dataset.id : undefined;
    const card = element?.querySelector<HTMLElement>(".qyh-flow-node-card");
    if (!id || !card) return undefined;
    const bounds = card.getBoundingClientRect();
    const inside = point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom;
    const handle = hit.closest(drag.handleType === "source" ? ".react-flow__handle.target" : ".react-flow__handle.source");
    if (!inside && (!handle || !card.contains(handle))) return undefined;
    const plan = drag.nodeIds.includes(id)
      ? { connections: [], errors: [{ nodeId: id, error: "请选择未框选的节点建立连接。" }] }
      : getCanvasMultiConnectionPlan(drag.handleType, drag.nodeIds, id, latestNodesRef.current, latestEdgesRef.current);
    return { id, card, plan };
  }, []);

  const startMultiConnection = useCallback((
    event: React.PointerEvent<HTMLButtonElement>,
    handleType: PendingConnection["handleType"],
  ) => {
    if (event.button !== 0 || selectedNodeIds.length < 2) return;
    event.preventDefault();
    event.stopPropagation();
    const point = { x: event.clientX, y: event.clientY };
    const elements = new Map([...canvasViewportRef.current?.querySelectorAll<HTMLElement>(".react-flow__node[data-id]") ?? []].map(element => [element.dataset.id, element]));
    const anchors = selectedNodeIds.flatMap(id => {
      const node = latestNodesRef.current.find(item => item.id === id);
      if (!node) return [];
      const card = elements.get(id)?.querySelector<HTMLElement>(".qyh-flow-node-card");
      const content = card?.querySelector<HTMLElement>("[data-connection-anchor]");
      const bounds = card?.getBoundingClientRect();
      const output = content?.getBoundingClientRect();
      if (bounds) return [{ id, point: screenToFlowPosition({ x: handleType === "source" ? bounds.right : bounds.left, y: output?.height ? output.top + output.height / 2 : bounds.top + bounds.height / 2 }) }];
      const width = node.measured?.width ?? node.width ?? 320;
      const height = node.measured?.height ?? node.height ?? 216;
      return [{ id, point: { x: node.position.x + (handleType === "source" ? width : 0), y: node.position.y + height / 2 } }];
    });
    const drag: MultiConnectionDrag = {
      nodeIds: [...selectedNodeIds],
      handleId: null,
      handleType,
      pointerId: event.pointerId,
      start: point,
      current: point,
      anchors,
    };
    setContextMenuPosition(null);
    setPendingConnection(null);
    multiConnectionDragRef.current = drag;
    setMultiConnectionDrag(drag);
  }, [screenToFlowPosition, selectedNodeIds]);

  const moveMultiConnection = useCallback((
    pointerId: number,
    clientX: number,
    clientY: number,
  ) => {
    const drag = multiConnectionDragRef.current;
    if (!drag || drag.pointerId !== pointerId) return;
    const nextDrag = {
      ...drag,
      current: { x: clientX, y: clientY },
    };
    multiConnectionDragRef.current = nextDrag;
    setMultiConnectionDrag(nextDrag);
  }, []);

  const finishMultiConnection = useCallback((
    pointerId: number,
    clientX: number,
    clientY: number,
    cancelled = false,
  ) => {
    const drag = multiConnectionDragRef.current;
    if (!drag || drag.pointerId !== pointerId) return;
    multiConnectionDragRef.current = null;
    setMultiConnectionDrag(null);

    const distance = Math.hypot(clientX - drag.start.x, clientY - drag.start.y);
    if (cancelled || distance < 16) return;
    const target = resolveMultiConnectionTarget(drag, { x: clientX, y: clientY });
    if (target) {
      const { connections, errors } = target.plan;
      if (!connections.length) {
        setCanvasMessage(errors[0]?.error || "这些节点无法连接。");
        return;
      }
      const byId = new Map(latestNodesRef.current.map(node => [node.id, node]));
      const newEdges: CanvasEdge[] = connections.map(connection => ({
        id: createId("edge"), ...connection, animated: true,
        ...(byId.get(connection.target)?.data.kind === "video" ? { targetHandle: canvasVideoTargetHandle(byId.get(connection.source)?.data) ?? null } : {}),
      }));
      setEdges(current => [...current, ...newEdges]);
      const arrival: CanvasConnectionArrival = { point: screenToFlowPosition({ x: clientX, y: clientY }), end: drag.handleType === "source" ? "target" : "source" };
      setRecentConnections(current => {
        const next = new Map(current);
        newEdges.forEach(edge => next.set(edge.id, arrival));
        return next;
      });
      const timer = window.setTimeout(() => {
        connectionTimersRef.current.delete(timer);
        setRecentConnections(current => {
          const next = new Map(current);
          newEdges.forEach(edge => next.delete(edge.id));
          return next;
        });
      }, 600);
      connectionTimersRef.current.add(timer);
      const imagesByTarget = new Map<string, Set<string>>();
      for (const connection of connections) {
        if (byId.get(connection.target)?.data.kind !== "video" || canvasVideoTargetHandle(byId.get(connection.source)?.data) !== "image") continue;
        const images = imagesByTarget.get(connection.target) ?? new Set<string>();
        images.add(connection.source);
        imagesByTarget.set(connection.target, images);
      }
      for (const [targetId, images] of imagesByTarget) {
        const excluded = byId.get(targetId)?.data.excludedReferences;
        if (excluded?.some(id => images.has(id))) patchNode(targetId, { excludedReferences: excluded.filter(id => !images.has(id)) });
      }
      if (drag.handleType === "source" && imagesByTarget.has(target.id)) showNodeSettings(target.id);
      setCanvasMessage(`已连接 ${newEdges.length} 个节点${errors.length ? `，跳过 ${errors.length} 个已连接或不可连接的节点` : ""}。`);
      return;
    }
    const dropTarget = document.elementFromPoint(clientX, clientY);
    if (!(dropTarget instanceof Element) || !dropTarget.closest(".react-flow__pane")) {
      setCanvasMessage("请把牵引线拖到画布空白处，再选择要创建的节点。");
      return;
    }

    setPendingConnection({
      nodeIds: drag.nodeIds,
      handleId: null,
      handleType: drag.handleType,
      previewStarts: drag.anchors,
      previewPosition: drag.handleType === "source" ? Position.Right : Position.Left,
    });
    setContextMenuPosition(screenToFlowPosition({ x: clientX, y: clientY }));
    setCanvasMessage(`选择节点类型，新节点会连接全部 ${drag.nodeIds.length} 个已选节点。`);
  }, [patchNode, resolveMultiConnectionTarget, screenToFlowPosition, setEdges, showNodeSettings]);

  useLayoutEffect(() => {
    const target = multiConnectionDrag ? resolveMultiConnectionTarget(multiConnectionDrag, multiConnectionDrag.current) : undefined;
    const card = target?.plan.connections.length ? target.card : null;
    if (multiConnectionHoverRef.current === card) return;
    multiConnectionHoverRef.current?.removeAttribute("data-connection-hover");
    card?.setAttribute("data-connection-hover", "true");
    multiConnectionHoverRef.current = card;
  }, [edges, multiConnectionDrag, nodes, resolveMultiConnectionTarget]);
  useEffect(() => () => { multiConnectionHoverRef.current?.removeAttribute("data-connection-hover"); }, []);

  const activeMultiConnectionPointerId = multiConnectionDrag?.pointerId ?? null;
  useEffect(() => {
    if (activeMultiConnectionPointerId === null) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerId !== activeMultiConnectionPointerId) return;
      event.preventDefault();
      moveMultiConnection(event.pointerId, event.clientX, event.clientY);
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerId !== activeMultiConnectionPointerId) return;
      event.preventDefault();
      finishMultiConnection(event.pointerId, event.clientX, event.clientY);
    };
    const handlePointerCancel = (event: PointerEvent) => {
      if (event.pointerId !== activeMultiConnectionPointerId) return;
      finishMultiConnection(event.pointerId, event.clientX, event.clientY, true);
    };

    window.addEventListener("pointermove", handlePointerMove, { capture: true, passive: false });
    window.addEventListener("pointerup", handlePointerUp, { capture: true, passive: false });
    window.addEventListener("pointercancel", handlePointerCancel, { capture: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove, { capture: true });
      window.removeEventListener("pointerup", handlePointerUp, { capture: true });
      window.removeEventListener("pointercancel", handlePointerCancel, { capture: true });
    };
  }, [
    activeMultiConnectionPointerId,
    finishMultiConnection,
    moveMultiConnection,
  ]);

  const openMediaPicker = useCallback((position: CanvasPosition) => {
    replaceMediaNodeRef.current = null;
    mediaInsertPositionRef.current = position;
    setContextMenuPosition(null);
    mediaInputRef.current?.click();
  }, []);

  const setVideoReference = useCallback((nodeId: string, video: CanvasVideoReference) => {
    const target = latestNodesRef.current.find(node => node.id === nodeId && node.data.kind === "video");
    if (!target || target.data.status === "running" || target.data.status === "submitted") { setCanvasMessage("节点不可用或正在生成，请稍后再添加视频。"); return; }
    patchNode(nodeId, { videoReference: video });
    setCanvasMessage("参考视频已添加，请确认模型、提示词和参数后手动生成。");
  }, [patchNode]);

  const uploadVideoReference = useCallback((nodeId: string) => {
    videoUploadTargetRef.current = nodeId;
    showNodeSettings(nodeId);
    videoUploadInputRef.current?.click();
  }, [showNodeSettings]);

  const openVideoLibrary = useCallback((nodeId: string) => {
    showNodeSettings(nodeId);
    setVideoLibraryNodeId(nodeId);
  }, [showNodeSettings]);

  const handleVideoReferenceFile = useCallback(async (files: FileList | null) => {
    const targetId = videoUploadTargetRef.current;
    videoUploadTargetRef.current = null;
    const file = files?.[0];
    if (!targetId || !file) return;
    const { accepted, errors } = selectCanvasMediaFiles([file], 1);
    const item = accepted[0];
    if (!item || !/^video\/(mp4|webm|quicktime)$/.test(item.mimeType)) { setCanvasMessage(errors.join("；") || "请选择 MP4、WebM 或 MOV 视频。"); return; }
    try {
      const normalized = item.file.type === item.mimeType ? item.file : new File([item.file], item.file.name, { type: item.mimeType, lastModified: item.file.lastModified });
      const source = await readFileAsDataUrl(normalized);
      setVideoReference(targetId, { name: item.file.name, mimeType: item.mimeType, source });
    } catch (error) { setCanvasMessage(error instanceof Error ? error.message : "视频读取失败，请重新上传。"); }
  }, [setVideoReference]);

  const addImageReference = useCallback((nodeId: string, shortcut?: ReferenceShortcut) => {
    const target = latestNodesRef.current.find(node => node.id === nodeId && (node.data.kind === "image" || node.data.kind === "video" || node.data.kind === "text"));
    if (!target || target.data.status === "running" || target.data.status === "submitted") return;
    showNodeSettings(nodeId);
    if (shortcut === "upscale") {
      const prompt = canvasImageShortcuts.find(item => item.id === "detail")!.prompt;
      patchNode(nodeId, { prompt: target.data.prompt?.trim() ? `${target.data.prompt}\n${prompt}` : prompt, generationMode: undefined });
      if (collectInputs(nodeId, latestNodesRef.current, latestEdgesRef.current).assets.some(asset => asset.mimeType.startsWith("image/"))) {
        setCanvasMessage("已准备高清重绘要求，请确认图片设置后手动生成。");
        return;
      }
    }
    if (shortcut === "reverse-prompt") {
      const refs = orderedCanvasReferences(collectInputs(nodeId, latestNodesRef.current, latestEdgesRef.current).assets, target.data);
      if (refs.some(ref => ref.mimeType.startsWith("image/"))) {
        patchNode(nodeId, { prompt: withReverseImagePrompt(target.data.prompt), generationMode: undefined });
        return;
      }
    }
    imageReferenceTargetRef.current = { nodeId, shortcut };
    const acceptsVideo = target.data.kind === "video" || (target.data.kind === "text" && !shortcut);
    (acceptsVideo ? videoReferenceInputRef : imageReferenceInputRef).current?.click();
  }, [patchNode, showNodeSettings]);

  const handleImageReferenceFiles = useCallback(async (files: FileList | null) => {
    const targetRequest = imageReferenceTargetRef.current;
    imageReferenceTargetRef.current = null;
    const filesToAdd = Array.from(files ?? []).slice(0, MAX_REFERENCE_FILES);
    if (!targetRequest || !filesToAdd.length) return;
    const { nodeId: targetId, shortcut } = targetRequest;
    const targetKind = latestNodesRef.current.find(node => node.id === targetId)?.data.kind;
    const acceptsVideo = targetKind === "video" || (targetKind === "text" && !shortcut);
    if (filesToAdd.some(file => !file.type.startsWith("image/") && !(acceptsVideo && /^video\/(mp4|webm|quicktime)$/.test(file.type)))) { setCanvasMessage(acceptsVideo ? "请选择图片或 MP4、WebM、MOV 参考视频。" : "请选择本地图片。"); return; }
    if (filesToAdd.some(file => file.size > MAX_UPLOAD_BYTES)) { setCanvasMessage("单个参考素材不能超过 50MB，请压缩后再上传。"); return; }
    try {
      const sources = await Promise.all(filesToAdd.map(readFileAsDataUrl));
      const dimensions = await Promise.all(sources.map((source, index) => filesToAdd[index].type.startsWith("image/") ? readUploadedImageDimensions(source) : Promise.resolve(undefined)));
      const target = latestNodesRef.current.find(node => node.id === targetId);
      if (!target) { setCanvasMessage("目标节点已移除，未添加参考图片。"); return; }
      const occupied = latestNodesRef.current.map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 260 }));
      const inserted = filesToAdd.map((file, index): CanvasNode => {
        const size = getCanvasUploadedImageSize(dimensions[index]);
        const position = findCanvasInsertionPosition({ x: target.position.x - 420, y: target.position.y + index * 360 }, occupied, size);
        occupied.push({ ...position, ...size });
        return { id: createId("media"), type: "workflow", position, data: { kind: "media", title: file.name, source: sources[index], fileName: file.name, mimeType: file.type, mediaDimensions: dimensions[index], status: "idle" } };
      });
      setNodes(current => [...current.map(node => node.id === targetId && node.data.kind !== "video" ? { ...node, data: { ...node.data, generationMode: undefined, ...(shortcut === "reverse-prompt" ? { prompt: withReverseImagePrompt(node.data.prompt) } : {}) } } : node), ...inserted]);
      setEdges(current => [...current, ...inserted.map(node => ({ id: createId("edge"), source: node.id, target: targetId, animated: true }))]);
      setCanvasMessage(`已连接 ${inserted.length} 个参考素材，请确认提示词与参数后手动生成。`);
    } catch (error) { setCanvasMessage(error instanceof Error ? error.message : "参考图片读取失败，请重新上传。"); }
  }, [setEdges, setNodes]);

  const handleMediaFiles = useCallback(async (files: FileList | readonly File[] | null, dropPosition?: CanvasPosition) => {
    if (!isHydrated || exiting) { setCanvasMessage("正在读取画布，请稍后再导入素材。"); return; }
    if (mediaImportBusyRef.current) { setCanvasMessage("正在导入素材，请等待本次导入完成。"); return; }
    const replaceNodeId = dropPosition ? null : replaceMediaNodeRef.current;
    replaceMediaNodeRef.current = null;
    const requestedPosition = dropPosition ?? mediaInsertPositionRef.current;
    mediaInsertPositionRef.current = null;
    const { accepted, errors } = selectCanvasMediaFiles(Array.from(files ?? []), replaceNodeId ? 1 : MAX_REFERENCE_FILES);
    if (!accepted.length) { if (errors.length) setCanvasMessage(errors.join("；")); return; }
    mediaImportBusyRef.current = true;
    setMediaImportProgress({ completed: 0, total: accepted.length });
    setCanvasMessage("");
    try {
      const center = requestedPosition ?? screenToFlowPosition({ x: window.innerWidth * 0.58, y: window.innerHeight * 0.42 });
      const imported: { file: File; mimeType: string; source: string; mediaDimensions?: CanvasImageDimensions }[] = [];
      for (const [index, item] of accepted.entries()) {
        try {
          const source = await readFileAsDataUrl(item.file.type === item.mimeType ? item.file : new File([item.file], item.file.name, { type: item.mimeType, lastModified: item.file.lastModified }));
          const mediaDimensions = item.mimeType.startsWith("image/") ? await readUploadedImageDimensions(source)
            : item.mimeType.startsWith("video/") ? await readCanvasVideoDimensions(source) : undefined;
          imported.push({ ...item, source, mediaDimensions });
        }
        catch { errors.push(`${item.file.name}：读取失败，请重新导入。`); }
        setMediaImportProgress({ completed: index + 1, total: accepted.length });
      }
      if (!imported.length) { setCanvasMessage(errors.join("；") || "素材读取失败，请重试。"); return; }
      if (replaceNodeId) {
        const item = imported[0];
        const previous = latestNodesRef.current.find(node => node.id === replaceNodeId);
        const title = previous ? getCanvasMediaTitle(previous.data, item.file.name) : undefined;
        patchNode(replaceNodeId, { ...(title === undefined ? {} : { title }), source: item.source, fileName: item.file.name, mimeType: item.mimeType, mediaDimensions: item.mediaDimensions, status: "idle", analysis: undefined, error: "" });
        setCanvasMessage("素材已替换，原节点的位置、提示词和连线保持不变。");
        return;
      }
      const importedIds = imported.map(() => createId("media"));
      setNodes(current => {
        const occupied = current.filter(node => node.data.kind !== "group").map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 216 }));
        const sizes = imported.map(item => item.mimeType.startsWith("video/") ? getCanvasReferenceVideoSize(item.mediaDimensions) : getCanvasUploadedImageSize(item.mediaDimensions));
        const size = { width: Math.max(...sizes.map(item => item.width)), height: Math.max(216, ...sizes.map(item => item.height)) };
        const positions = getCanvasGridPositions(imported.length, { x: center.x - (dropPosition ? sizes[0].width / 2 : 0), y: center.y - (dropPosition ? 100 : 0) }, occupied, size);
        const inserted = imported.map(({ file, mimeType, source, mediaDimensions }, index): CanvasNode => {
          return { id: importedIds[index], type: "workflow", position: positions[index], selected: imported.length > 1, data: {
            kind: "media", title: mimeType.startsWith("audio/") ? "参考音频" : file.name,
            source, fileName: file.name, mimeType, mediaDimensions,
            prompt: "", imageCount: 1, imageRatio: "1:1", imageResolution: "2k", status: "idle",
          } };
        });
        return [...current.map(node => node.selected ? { ...node, selected: false } : node), ...inserted];
      });
      if (imported.length > 1) focusNodeGrid(importedIds);
      setCanvasMessage(`已添加 ${imported.length} 个参考素材节点${imported.length > 1 ? "，已按每排 4 个整理" : ""}。${errors.length ? ` ${errors.join("；")}` : ""}`);
    } catch (error) {
      setCanvasMessage(error instanceof Error ? error.message : "素材读取失败。 ");
    } finally {
      mediaImportBusyRef.current = false;
      setMediaImportProgress(null);
    }
  }, [exiting, focusNodeGrid, isHydrated, patchNode, screenToFlowPosition, setNodes]);

  useEffect(() => {
    if (!active || !isHydrated || exiting) return;
    const paste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      if (!clipboard || event.defaultPrevented || (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), dialog, [role='dialog']"))) return;
      if (nodeClipboard && (clipboard.getData(canvasClipboardType) === getSharedCanvasClipboard()?.token || !clipboard.types.length)) {
        event.preventDefault();
        pasteNodes();
        return;
      }
      const bounds = canvasViewportRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const center = screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
      const files = Array.from(clipboard.files);
      if (!files.length) for (const item of Array.from(clipboard.items)) {
        const file = item.kind === "file" ? item.getAsFile() : null;
        if (file) files.push(file);
      }
      const images = files.filter(file => file.type.startsWith("image/") || (!file.type && /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name)));
      if (images.length) {
        event.preventDefault();
        closeContextMenu();
        void handleMediaFiles(images, center);
        return;
      }
      const text = clipboard.getData("text/plain");
      if (!text.trim() || files.length) return;
      event.preventDefault();
      closeContextMenu();
      const id = createId("text");
      setNodes(current => {
        const occupied = current.filter(node => node.data.kind !== "group").map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 216 }));
        const position = findCanvasInsertionPosition(center, occupied, { width: 320, height: 216 });
        return [...current.map(node => node.selected ? { ...node, selected: false } : node), { id, type: "workflow", position, selected: true, data: { ...createCanvasNodeData("text"), text } }];
      });
      setSelectedNodeIds([id]);
      setCanvasMessage("已粘贴文本节点。");
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [active, closeContextMenu, exiting, handleMediaFiles, isHydrated, nodeClipboard, pasteNodes, screenToFlowPosition, setNodes]);

  const handleMediaDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!isCanvasFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    fileDragDepthRef.current = 0;
    setFileDragActive(false);
    setContextMenuPosition(null);
    const files = Array.from(event.dataTransfer.files);
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    void handleMediaFiles(files, position);
  };

  const onConnect = useCallback((connection: Connection, releasePoint?: CanvasConnectionArrival) => {
    const error = getCanvasConnectionError(connection.source, connection.target, latestNodesRef.current, latestEdgesRef.current);
    if (error) { setCanvasMessage(error); return; }
    const source = latestNodesRef.current.find(node => node.id === connection.source);
    const target = latestNodesRef.current.find(node => node.id === connection.target);
    const resolved = target?.data.kind === "video" ? { ...connection, targetHandle: canvasVideoTargetHandle(source?.data) ?? null } : connection;
    const edgeId = createId("edge");
    setEdges((current) => addEdge({ ...resolved, id: edgeId, animated: true }, current));
    const arrival = releasePoint ?? connectionPointerRef.current;
    setRecentConnections(current => new Map(current).set(edgeId, arrival));
    const timer = window.setTimeout(() => {
      connectionTimersRef.current.delete(timer);
      setRecentConnections(current => { const next = new Map(current); next.delete(edgeId); return next; });
    }, 600);
    connectionTimersRef.current.add(timer);
    setPendingConnection(null);
    if (target?.data.kind === "video" && canvasVideoTargetHandle(source?.data) === "image") {
      if (target.data.excludedReferences?.includes(connection.source)) patchNode(connection.target, { excludedReferences: target.data.excludedReferences.filter(id => id !== connection.source) });
      showNodeSettings(connection.target);
      setCanvasMessage("图片已连接到视频，可在下方查看参考图并设置生成参数。");
    } else if (target?.data.kind === "media") {
      showNodeSettings(connection.target);
      setCanvasMessage("参考图已连接，请在待修改图下方输入修改要求。");
    } else setCanvasMessage("参考已连接，可在节点下方查看参考与生成设置。");
  }, [patchNode, setEdges, showNodeSettings]);

  const resolveConnectionTarget = useCallback((sourceId: string, point: CanvasPosition): CanvasConnectionTarget | undefined => {
    const viewportElement = canvasViewportRef.current;
    const source = latestNodesRef.current.find(node => node.id === sourceId);
    if (!viewportElement || !source) return undefined;
    const hit = document.elementFromPoint(point.x, point.y);
    if (hit?.closest('[data-node-composer], .react-flow__panel, .qyh-canvas-context-menu, .qyh-canvas-node-menu')) return undefined;
    const hoveredNode = hit?.closest<HTMLElement>(".react-flow__node[data-id]");
    const hoveredId = hoveredNode && viewportElement.contains(hoveredNode) ? hoveredNode.dataset.id : undefined;
    const byId = new Map(latestNodesRef.current.map(node => [node.id, node]));
    const candidates: CanvasConnectionTarget[] = [];
    viewportElement.querySelectorAll<HTMLElement>(".react-flow__node[data-id]").forEach(element => {
      const id = element.dataset.id;
      const target = id && byId.get(id);
      if (!id || !target || getCanvasConnectionError(sourceId, id, latestNodesRef.current, latestEdgesRef.current)) return;
      const card = element.querySelector<HTMLElement>(".qyh-flow-node-card");
      const targetHandle = target.data.kind === "video" ? canvasVideoTargetHandle(source.data) ?? null : null;
      const handle = [...element.querySelectorAll<HTMLElement>(".react-flow__handle.target")].find(item => (item.getAttribute("data-handleid") || null) === targetHandle);
      if (card && handle) candidates.push({ id, card, targetHandle, bounds: card.getBoundingClientRect() });
    });
    return findCanvasConnectionTarget(point, candidates, hoveredId);
  }, []);
  const connectionLineComponent = useCallback((props: ConnectionLineComponentProps<CanvasNode>) => <CanvasConnectionLine {...props} resolveTarget={resolveConnectionTarget} viewportRef={canvasViewportRef} pointerRef={connectionPointerRef} />, [resolveConnectionTarget]);

  const arrangeSelectedNodes = useCallback(() => {
    const updates = arrangeCanvasSelection(latestNodesRef.current, selectedNodeIds);
    if (!updates.length) { setCanvasMessage("请框选至少两个文件或创作节点；分组请先选择组内节点。"); return; }
    moveNodes(updates);
    focusNodeGrid(updates.map(node => node.id));
    const columns = new Set(updates.map(node => node.position.x)).size;
    setCanvasMessage(`已将 ${updates.length} 个节点整理为 ${Math.ceil(updates.length / columns)} 行 ${columns} 列，可撤销。`);
  }, [focusNodeGrid, moveNodes, selectedNodeIds]);

  const arrangeWholeCanvas = useCallback(() => {
    const updates = arrangeCanvasWorkflow(latestNodesRef.current, latestEdgesRef.current);
    if (!updates.length) { setCanvasMessage("请先解除分组，或选择两个以上节点进行整理。"); return; }
    moveNodes(updates);
    focusNodeGrid(updates.map(node => node.id));
    setCanvasMessage(`已整理 ${updates.length} 个节点，保留内容与连线；可撤销。`);
  }, [focusNodeGrid, moveNodes]);

  const connectSelectedNodes = useCallback(() => {
    if (selectedNodeIds.length < 2) return;
    const selected = nodes
      .filter((node) => selectedNodeIds.includes(node.id))
      .sort((a, b) => (a.position.x - b.position.x) || (a.position.y - b.position.y));
    const newEdges = selected.slice(0, -1).map((source, index) => {
      const target = selected[index + 1]!;
      return {
        id: `edge-batch-${source.id}-${target.id}-${Date.now()}-${index}`,
        source: source.id,
        target: target.id,
        animated: true,
      } satisfies CanvasEdge;
    });
    const validEdges: CanvasEdge[] = [];
    for (const edge of newEdges) {
      if (!getCanvasConnectionError(edge.source, edge.target, nodes, [...edges, ...validEdges])) validEdges.push(edge);
    }
    if (validEdges.length === 0) { setCanvasMessage("没有可添加的连接，请检查节点类型或既有连接。"); return; }
    setEdges((current) => {
      const existing = new Set(current.map((edge) => `${edge.source}->${edge.target}`));
      const unique = validEdges.filter((edge) => !existing.has(`${edge.source}->${edge.target}`));
      return unique.length ? [...current, ...unique] : current;
    });
    setCanvasMessage(`已添加 ${validEdges.length} 条有效连接。`);
  }, [edges, nodes, selectedNodeIds, setEdges]);

  const removeSelectedNodes = useCallback(() => {
    if (!selectedNodeIds.length) return;
    const removedIds = new Set(selectedNodeIds);
    setNodes((current) => current.filter((node) => !removedIds.has(node.id)).map(node => node.data.memberIds ? { ...node, data: { ...node.data, memberIds: node.data.memberIds.filter(id => !removedIds.has(id)) } } : node));
    setEdges((current) => current.filter((edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target)));
    setSelectedNodeIds([]);
    closeContextMenu();
    setCanvasMessage(`已删除 ${removedIds.size} 个节点。`);
  }, [closeContextMenu, selectedNodeIds, setEdges, setNodes]);

  const handleNodesDelete = useCallback((deletedNodes: CanvasNode[]) => {
    if (!deletedNodes.length) return;
    const deletedIds = new Set(deletedNodes.map((node) => node.id));
    setEdges((current) => current.filter((edge) => !deletedIds.has(edge.source) && !deletedIds.has(edge.target)));
  }, [setEdges]);

  const handleConnectEnd = useCallback((event: MouseEvent | TouchEvent, connectionState: FinalConnectionState) => {
    if (!connectionState.fromNode || !connectionState.fromHandle) return;
    const pointer = "changedTouches" in event ? event.changedTouches[0] : event;
    if (!pointer) return;
    // Drop anywhere on a valid card; proximity alone does not create a connection.
    if (!(connectionState.isValid && connectionState.toNode) && connectionState.fromHandle.type === "source") {
      const target = resolveConnectionTarget(connectionState.fromNode.id, { x: pointer.clientX, y: pointer.clientY });
      if (target) {
        onConnect({ source: connectionState.fromNode.id, sourceHandle: connectionState.fromHandle.id ?? null, target: target.id, targetHandle: target.targetHandle }, { point: screenToFlowPosition({ x: pointer.clientX, y: pointer.clientY }), end: "target" });
        return;
      }
      const source = latestNodesRef.current.find(node => node.id === connectionState.fromNode?.id);
      const element = document.elementFromPoint(pointer.clientX, pointer.clientY);
      const targetElement = element?.closest<HTMLElement>(".react-flow__node[data-id]");
      const targetId = targetElement && canvasViewportRef.current?.contains(targetElement) ? targetElement.dataset.id : undefined;
      const targetNode = latestNodesRef.current.find(node => node.id === targetId);
      const bounds = targetElement?.querySelector<HTMLElement>(".qyh-flow-node-card")?.getBoundingClientRect();
      const insideCard = bounds && pointer.clientX >= bounds.left && pointer.clientX <= bounds.right && pointer.clientY >= bounds.top && pointer.clientY <= bounds.bottom;
      if (insideCard && canvasVideoTargetHandle(source?.data) === "image" && targetNode?.data.kind === "video") {
        onConnect({ source: source!.id, sourceHandle: connectionState.fromHandle.id ?? null, target: targetNode.id, targetHandle: "image" });
        return;
      }
    }
    if (connectionState.toNode) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.classList.contains("react-flow__pane")) return;
    setPendingConnection({
      nodeIds: [connectionState.fromNode.id],
      handleId: connectionState.fromHandle.id ?? null,
      handleType: connectionState.fromHandle.type,
      previewStarts: [{ id: connectionState.fromNode.id, point: connectionState.from }],
      previewPosition: connectionState.fromPosition,
    });
    setContextMenuPosition(screenToFlowPosition({ x: pointer.clientX, y: pointer.clientY }));
    setCanvasMessage("选择节点类型，新节点会自动建立连接。");
  }, [onConnect, resolveConnectionTarget, screenToFlowPosition]);

  const handleCanvasContextMenu = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (
      target instanceof Element
      && target.closest(".react-flow__node, .react-flow__edge, .react-flow__controls, .react-flow__minimap, .qyh-canvas-context-menu, .qyh-canvas-node-menu, input, textarea, select, [contenteditable]:not([contenteditable='false'])")
    ) return;
    event.preventDefault();
    setNodeContextMenu(null);
    setPendingConnection(null);
    setContextMenuPosition(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  }, [screenToFlowPosition]);

  const handleNodeContextMenu = useCallback((event: React.MouseEvent, node: CanvasNode) => {
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), video, audio")) return;
    event.preventDefault();
    event.stopPropagation();
    closeContextMenu();
    if (!node.selected) {
      setNodes(current => current.map(item => ({ ...item, selected: item.id === node.id })));
      setSelectedNodeIds([node.id]);
    }
    setNodeContextMenu({ screen: { x: event.clientX, y: event.clientY }, flow: screenToFlowPosition({ x: event.clientX, y: event.clientY }) });
  }, [closeContextMenu, screenToFlowPosition, setNodes]);

  const getFirstNodePosition = useCallback((kind?: CreatableNodeKind) => {
    const bounds = canvasViewportRef.current?.getBoundingClientRect();
    const center = screenToFlowPosition({
      x: bounds ? bounds.left + bounds.width / 2 : window.innerWidth / 2,
      y: bounds ? bounds.top + bounds.height / 2 : window.innerHeight / 2,
    });
    return findCanvasInsertionPosition(center, latestNodesRef.current.map(node => ({ ...node.position, width: node.measured?.width ?? 320, height: node.measured?.height ?? 220 })), { width: 320, height: kind ? 480 : 450 });
  }, [screenToFlowPosition]);

  const disconnectEdge = useCallback((edgeId: string) => {
    setEdges(current => current.filter(edge => edge.id !== edgeId));
    setArmedEdgeCut(null);
    setCanvasMessage("已断开引用线，节点与内容保持不变；可撤销。");
  }, [setEdges]);

  const handleEdgeClick = useCallback((event: React.MouseEvent, edge: CanvasEdge) => {
    const multiple = event.ctrlKey || event.metaKey || event.shiftKey;
    if (!multiple) setNodes(current => current.map(node => node.selected ? { ...node, selected: false } : node));
    if (multiple || !edge.selected) {
      setArmedEdgeCut(null);
    } else if (armedEdgeCut?.edgeId === edge.id) {
      disconnectEdge(edge.id);
    } else {
      setArmedEdgeCut({ edgeId: edge.id, position: screenToFlowPosition({ x: event.clientX, y: event.clientY }) });
    }
    setContextMenuPosition(null);
    setPendingConnection(null);
  }, [armedEdgeCut, disconnectEdge, screenToFlowPosition, setNodes]);

  const handleCanvasNodeClick = useCallback((event: React.MouseEvent, node: CanvasNode) => {
    focusedNodeIdRef.current = null;
    setArmedEdgeCut(null);
    closeContextMenu();
    if (event.ctrlKey || event.metaKey || event.shiftKey || selectedNodeIds.length < 2 || !selectedNodeIds.includes(node.id)) return;
    setNodes(current => current.map(item => item.selected === (item.id === node.id) ? item : { ...item, selected: item.id === node.id }));
    setSelectedNodeIds([node.id]);
    setInspectorOpen(true);
  }, [closeContextMenu, selectedNodeIds, setNodes]);

  const displayedNodes = useMemo(() => {
    const selectedCount = selectedNodeIds.length;
    const sourcesByTarget = new Map<string, Set<string>>();
    edges.forEach((edge) => {
      const sources = sourcesByTarget.get(edge.target) ?? new Set<string>();
      sources.add(edge.source);
      sourcesByTarget.set(edge.target, sources);
    });
    const nextCache = new Map<string, {
      displayed: CanvasNode;
      inputCount: number;
      videoCountKey: string;
      selectedCount: number;
      source: CanvasNode;
    }>();
    const displayed = nodes.map((node) => {
      const inputCount = sourcesByTarget.get(node.id)?.size ?? 0;
      const nodeSelectedCount = node.selected ? selectedCount : 0;
      const inputs = node.data.kind === "video" && node.selected ? collectInputs(node.id, nodes, edges) : undefined;
      const videoInputCounts = inputs ? canvasVideoInputCounts(inputs.textInputs, inputs.assets) : undefined;
      const videoCountKey = videoInputCounts ? `${videoInputCounts.text}/${videoInputCounts.image}/${videoInputCounts.video}` : "";
      const cached = displayedNodeCacheRef.current.get(node.id);
      if (cached && cached.source === node && cached.inputCount === inputCount && cached.selectedCount === nodeSelectedCount && cached.videoCountKey === videoCountKey) {
        nextCache.set(node.id, cached);
        return cached.displayed;
      }
      const nextNode: CanvasNode = {
        ...node,
        // Lift only the open image composer; keep persisted node order unchanged.
        zIndex: node.data.kind !== "group" && node.selected && selectedCount === 1
          ? Math.max(node.zIndex ?? 0, 1000)
          : node.zIndex,
        data: { ...node.data, inputCount, selectedCount: nodeSelectedCount, videoInputCounts },
      };
      nextCache.set(node.id, { displayed: nextNode, inputCount, selectedCount: nodeSelectedCount, videoCountKey, source: node });
      return nextNode;
    });
    displayedNodeCacheRef.current = nextCache;
    return displayed;
  }, [edges, nodes, selectedNodeIds]);

  const selectionToolbarPosition = useMemo(() => {
    if (selectedNodeIds.length < 2) return Position.Top;
    const selectedIds = new Set(selectedNodeIds);
    const selectedTop = nodes.reduce((top, node) => (
      selectedIds.has(node.id) ? Math.min(top, node.position.y) : top
    ), Number.POSITIVE_INFINITY);
    if (!Number.isFinite(selectedTop)) return Position.Top;
    const selectedTopInViewport = selectedTop * viewport.zoom + viewport.y;
    return selectedTopInViewport < 72 ? Position.Bottom : Position.Top;
  }, [nodes, selectedNodeIds, viewport.y, viewport.zoom]);

  const selectionHandleOffsets = useMemo(() => {
    const desiredOffset = MULTI_SELECTION_GUTTER + 6;
    if (selectedNodeIds.length < 2) return { left: desiredOffset, right: desiredOffset };
    const width = canvasViewportRef.current?.clientWidth ?? 0;
    const selectedIds = new Set(selectedNodeIds);
    const selected = nodes.filter(node => selectedIds.has(node.id));
    if (!width || selected.length < 2) return { left: desiredOffset, right: desiredOffset };
    const bounds = getNodesBounds(selected);
    const left = bounds.x * viewport.zoom + viewport.x;
    const right = (bounds.x + bounds.width) * viewport.zoom + viewport.x;
    // Keep the 24px indicators visible on narrow canvases without covering cards.
    return {
      left: Math.max(-4, Math.min(desiredOffset, left - 32)),
      right: Math.max(-4, Math.min(desiredOffset, width - right - 32)),
    };
  }, [getNodesBounds, nodes, selectedNodeIds, viewport.x, viewport.zoom]);

  const multiConnectionPaths = (() => {
    if (!multiConnectionDrag) return [];
    const { anchors, current, handleType } = multiConnectionDrag;
    const sourcePosition = handleType === "source" ? Position.Right : Position.Left;
    return anchors.map(({ id, point }) => {
      const start = flowToScreenPosition(point);
      const [path] = getBezierPath({ sourceX: start.x, sourceY: start.y, sourcePosition, targetX: current.x, targetY: current.y, targetPosition: sourcePosition === Position.Right ? Position.Left : Position.Right });
      return { id, path };
    });
  })();

  // React Flow removes its drag preview on release; keep the same curve while
  // the user chooses a node. Flow coordinates keep it attached during pan/zoom.
  const pendingConnectionPaths = pendingConnection && contextMenuPosition
    ? pendingConnection.previewStarts.map(({ id, point }) => ({ id, path: getBezierPath({
        sourceX: point.x,
        sourceY: point.y,
        sourcePosition: pendingConnection.previewPosition,
        targetX: contextMenuPosition.x,
        targetY: contextMenuPosition.y,
        targetPosition: pendingConnection.previewPosition === Position.Right ? Position.Left : Position.Right,
      })[0] }))
    : [];

  const optimizingPromptsRef = useRef(new Set<string>());
  const optimizePrompt = useCallback(async (nodeId: string) => {
    const node = latestNodesRef.current.find(node => node.id === nodeId); if (!node || node.data.promptJobId || optimizingPromptsRef.current.has(nodeId)) return;
    optimizingPromptsRef.current.add(nodeId);
    try {
      const text = mergePrompt(node.data.prompt ?? "", collectInputs(nodeId, latestNodesRef.current, latestEdgesRef.current).textInputs);
      if (!text.trim()) throw new Error("请先填写提示词。");
      const response = await fetch("/api/canvas/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: createId("prompt-job"), kind: "text", title: "提示词优化", prompt: `请优化以下${getNodeTitle(node.data.kind)}提示词：补充清晰的主体、构图、动作、镜头、光线与质感，保持原意，不添加无关人物或产品信息。保留所有 @图片编号引用，不能改写或删除。只返回优化后的提示词，不要解释。\n\n${text}`, modelKey: ["text", "script", "storyboard"].includes(node.data.kind) ? node.data.modelKey : node.data.analysisModelKey, mode: "text2text", params: {}, references: [] }) });
      const payload = await response.json() as { job?: CanvasJob; error?: string }; if (!response.ok || !payload.job) throw new Error(payload.error || "优化提交失败。");
      patchNode(nodeId, { promptJobId: payload.job.id, promptOptimizationSource: node.data.prompt, promptOptimizationError: undefined });
    } catch (error) { patchNode(nodeId, { promptOptimizationError: error instanceof Error ? error.message : "优化失败。" }); }
    finally { optimizingPromptsRef.current.delete(nodeId); }
  }, [patchNode]);
  const createGroup = useCallback(() => {
    const selected = latestNodesRef.current.filter(node => node.selected && node.data.kind !== "group"); if (selected.length < 2) return;
    const ids = selected.map(node => node.id);
    if (latestNodesRef.current.some(node => node.data.memberIds?.some(id => ids.includes(id)))) { setCanvasMessage("请先解除已有分组，再创建新的分组。"); return; }
    const bounds = getNodesBounds(selected); const id = createId("group");
    setNodes(current => [{ id, type: "groupFrame", position: { x: bounds.x - 30, y: bounds.y - 65 }, width: bounds.width + 60, height: bounds.height + 95, zIndex: -1, selected: true, data: { kind: "group", title: "节点分组", memberIds: ids, status: "idle" } }, ...current.map(node => ({ ...node, selected: false }))]);
    setCanvasMessage("节点已分组。拖动分组标题可一起移动，双击节点可放大查看。");
  }, [getNodesBounds, setNodes]);
  const selectGroupMembers = useCallback((id: string) => { const ids = latestNodesRef.current.find(node => node.id === id)?.data.memberIds ?? []; setNodes(current => current.map(node => ({ ...node, selected: ids.includes(node.id) }))); }, [setNodes]);
  const ungroup = useCallback((id: string) => { setNodes(current => current.filter(node => node.id !== id)); setCanvasMessage("分组已解除，节点、位置和连线已保留。"); }, [setNodes]);

  const actions = useMemo<CanvasActions>(() => ({
    darkMode,
    connectionOrigin: pendingConnection?.handleType ?? null,
    connectionCount: pendingConnection?.nodeIds.length ?? 0,
    moveNode,
    moveNodes,
    patchNode,
    removeNode,
    runNode,
    cancelVideo,
    remixImage,
    insertNode: addNode,
    openMediaPicker,
    closeContextMenu,
    duplicateNode,
    createBranch,
    openImageErase,
    openImageCrop,
    createShotNodes,
    selectGroupMembers,
    optimizePrompt,
    ungroup,
    extractFrame,
    previewNode,
    downloadNode,
    copyNodeText,
    replaceMedia,
    addImageReference,
    uploadVideoReference,
    openVideoLibrary,
    showNodeSettings,
  }), [addNode, addImageReference, cancelVideo, closeContextMenu, copyNodeText, createBranch, openImageErase, openImageCrop, createShotNodes, selectGroupMembers, optimizePrompt, ungroup, extractFrame, darkMode, downloadNode, duplicateNode, moveNode, moveNodes, openMediaPicker, openVideoLibrary, patchNode, pendingConnection, previewNode, remixImage, removeNode, replaceMedia, runNode, showNodeSettings, uploadVideoReference]);
  const selectedNode = selectedNodeIds.length === 1 ? displayedNodes.find(node => node.id === selectedNodeIds[0]) : undefined;
  const selectedEdges = edges.filter(edge => edge.selected);
  const selectedEdge = selectedEdges.length === 1 ? selectedEdges[0] : undefined;
  const visibleEdges = useMemo(() => edgeProjectionRef.current!.project(nodes, edges, recentConnections, selectedNodeIds), [edges, nodes, recentConnections, selectedNodeIds]);
  const filteredNodes = useMemo(() => {
    if (!sidebarOpen) return [];
    const search = nodeSearch.trim().toLowerCase();
    return nodes.filter(node => {
      const matchesSearch = `${node.data.title} ${node.data.fileName ?? ""}`.toLowerCase().includes(search);
      const hasResult = Boolean(node.data.imageUrls?.length || node.data.videoUrl || node.data.status === "completed");
      return matchesSearch && (nodeFilter === "all" || (nodeFilter === "media" ? node.data.kind === "media" : hasResult));
    });
  }, [nodes, nodeSearch, nodeFilter, sidebarOpen]);
  const selectNode = (node: CanvasNode, event?: React.MouseEvent) => {
    if (layoutFitTimerRef.current) { clearTimeout(layoutFitTimerRef.current); layoutFitTimerRef.current = null; }
    clearSelectedEdges();
    setInspectorOpen(true);
    if (window.innerWidth <= 1000) setSidebarOpen(false);
    const multiple = Boolean(event?.ctrlKey || event?.metaKey || event?.shiftKey);
    const ids = multiple ? latestNodesRef.current.filter(item => item.selected && item.id !== node.id).map(item => item.id).concat(node.selected ? [] : [node.id]) : [node.id];
    setSelectedNodeIds(ids);
    setNodes(current => current.map(item => ({ ...item, selected: ids.includes(item.id) })));
    if (multiple) return;
    const inline = node.data.kind !== "group";
    const width = node.measured?.width ?? 320;
    const bounds = canvasViewportRef.current?.getBoundingClientRect();
    if (inline && bounds) {
      const focus = getCanvasComposerFocus({ ...node.position, width, height: node.measured?.height ?? 216 }, bounds, usesCompactCanvasComposer(node.data) ? Math.min(node.data.composerSize?.height ?? 216, Math.max(216, bounds.height - 240)) : 320);
      window.requestAnimationFrame(() => void setCenter(focus.x, focus.y, { zoom: focus.zoom, duration: 260 }));
    } else window.requestAnimationFrame(() => void setCenter(node.position.x + width / 2, node.position.y + (node.measured?.height ?? 220) / 2, { zoom: Math.max(.7, Math.min(getViewport().zoom, 1)), duration: 260 }));
  };
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (!active || !isHydrated) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), dialog, [role='dialog']")) return;
      const shortcut = getCanvasShortcut(event);
      if (!shortcut) return;
      if (shortcut === "copy") {
        if (!selectedNodeIds.length || window.getSelection()?.toString()) return;
        event.preventDefault(); copySelectedNodes(); return;
      }
      if (shortcut === "undo" || shortcut === "redo") { event.preventDefault(); restoreHistory(shortcut === "redo"); return; }
      if (shortcut === "duplicate" && selectedNodeIds.length === 1) {
        event.preventDefault(); if (!event.repeat) duplicateNode(selectedNodeIds[0]!, false); return;
      }
      if (shortcut === "select-all") {
        const ids = latestNodesRef.current.filter(node => node.data.kind !== "group").map(node => node.id);
        if (!ids.length) return;
        event.preventDefault();
        const selected = new Set(ids);
        setNodes(current => current.map(node => ({ ...node, selected: selected.has(node.id) })));
        clearSelectedEdges(); setSelectedNodeIds(ids); setCanvasMessage(`已选择 ${ids.length} 个节点。`);
        return;
      }
      if (shortcut === "group" && selectedNodeIds.length >= 2) { event.preventDefault(); if (!event.repeat) createGroup(); return; }
      if (shortcut === "fit") { event.preventDefault(); if (latestNodesRef.current.length) void fitView({ padding: .2, maxZoom: 1, duration: 240 }); else void zoomTo(1, { duration: 180 }); return; }
      if (shortcut === "zoom-in" || shortcut === "zoom-out") { event.preventDefault(); void (shortcut === "zoom-in" ? zoomIn : zoomOut)({ duration: 180 }); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [active, clearSelectedEdges, copySelectedNodes, createGroup, duplicateNode, fitView, isHydrated, selectedNodeIds, setNodes, restoreHistory, zoomIn, zoomOut, zoomTo]);
  const insertToolbarNode = (kind: Exclude<CreatableNodeKind, "media" | "group">) => {
    const position = getFirstNodePosition(kind);
    addNode(kind, position);
    const bounds = canvasViewportRef.current?.getBoundingClientRect();
    const focus = getCanvasComposerFocus({ ...position, width: 320, height: 216 }, bounds ?? { width: 1024, height: 720 }, kind === "video-clip" ? 320 : 200);
    window.requestAnimationFrame(() => void setCenter(focus.x, focus.y, { zoom: focus.zoom, duration: 260 }));
  };
  const createStarterFlow = (kinds: readonly [StarterNodeKind, StarterNodeKind]) => {
    if (!isHydrated || latestNodesRef.current.length) return;
    if (!historyRef.current.length) historyRef.current = [{ version: 1, nodes: latestNodesRef.current, edges: latestEdgesRef.current }];
    const bounds = canvasViewportRef.current?.getBoundingClientRect();
    const center = screenToFlowPosition({ x: bounds ? bounds.left + bounds.width / 2 : window.innerWidth / 2, y: bounds ? bounds.top + bounds.height / 2 : window.innerHeight / 2 });
    const first = createId(kinds[0]);
    const second = createId(kinds[1]);
    setNodes([
      { id: first, type: "workflow", position: { x: center.x - 390, y: center.y - 110 }, data: createCanvasNodeData(kinds[0]) },
      { id: second, type: "workflow", position: { x: center.x + 70, y: center.y - 110 }, data: createCanvasNodeData(kinds[1]) },
    ]);
    setEdges([{ id: createId("edge"), source: first, target: second }]);
    setCanvasMessage("流程已创建，完善内容和设置后再开始生成。");
    if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current);
    layoutFitTimerRef.current = setTimeout(() => {
      if (bounds && bounds.width < 600) void setCenter(center.x - 230, center.y - 30, { zoom: .8, duration: 240 });
      else void fitView({ padding: .28, maxZoom: 1, duration: 240 });
    }, 120);
  };
  const exitCanvas = async () => {
    if (!onBack || !isHydrated || exiting) return;
    setExiting(true);
    try {
      await persistCanvasFile({ version: 1, nodes: cleanNodesForSave(latestNodesRef.current), edges: latestEdgesRef.current, viewport: normalizeCanvasViewport(getViewport()) }, storageKey);
      onBack();
    } catch {
      setExiting(false); setSaveState("error"); setCanvasMessage("画布尚未保存成功，请稍后重试退出。");
    }
  };
  return (
    <CanvasActionsContext.Provider value={actions}>
      <section data-selecting={isBoxSelecting ? "true" : "false"} data-box-selection={boxedSelectionMatches ? "true" : "false"} data-multi-selected={selectedNodeIds.length >= 2 ? "true" : "false"} className={`${styles.workspace} qyh-node-canvas ${darkMode ? "is-dark" : ""}`} aria-label={`${canvasName}编辑器`} onDragOver={event => { if (isCanvasFileDrag(event.dataTransfer)) { event.preventDefault(); event.dataTransfer.dropEffect = "none"; } }} onDrop={event => { if (isCanvasFileDrag(event.dataTransfer)) { event.preventDefault(); fileDragDepthRef.current = 0; setFileDragActive(false); setCanvasMessage("请将文件拖到画布区域中导入。"); } }}>
        <header className={styles.topbar}>
          <div className={styles.projectIdentity}>
            {onBack && <button type="button" onClick={() => void exitCanvas()} disabled={!isHydrated || exiting || Boolean(mediaImportProgress)} className={styles.iconButton} aria-label="退出画布" title="保存并返回画布列表"><ArrowLeft size={18} /></button>}
            <div><strong title={canvasName}>{canvasName}</strong><span>内部工作台 / 自由画布</span></div>
          </div>
          <div className={styles.headerActions}>
            <span className={styles.saveStatus} data-state={saveState} role="status">{saveState === "saved" ? <Check size={13} /> : saveState === "loading" || saveState === "saving" ? <LoaderCircle size={13} className="animate-spin" /> : <span className={styles.statusDot} />}{({ loading: "正在读取", pending: "待保存", saving: "正在保存", saved: "已保存到本机", error: "保存失败" })[saveState]}</span>
            <button type="button" className={styles.iconButton} aria-label={darkMode ? "切换画布浅色主题" : "切换画布深色主题"} title={darkMode ? "切换画布浅色主题" : "切换画布深色主题"} onClick={onToggleTheme}>{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button type="button" className={styles.iconButton} aria-label="画布操作帮助" aria-expanded={showHelp} onClick={() => setShowHelp(value => !value)}><CircleHelp size={18} /></button>
          </div>
        </header>
        <div className={styles.editorBody}>
          <aside className={styles.sidebar} data-open={sidebarOpen} aria-label="画布节点导航" hidden={!sidebarOpen}>
            <div className={styles.panelHeading}><strong>画布内容<span>{nodes.length}</span></strong><button type="button" className={styles.iconButton} aria-label="收起节点列表" onClick={() => setSidebarOpen(false)}><PanelLeftClose size={17} /></button></div>
            <label className={styles.search}><Search size={14} /><input type="search" aria-label="搜索画布节点" placeholder="搜索节点…" value={nodeSearch} onChange={event => setNodeSearch(event.target.value)} /></label>
            <div className={styles.nodeFilters} role="group" aria-label="节点分类">{([{ id: "all", label: "全部" }, { id: "media", label: "素材" }, { id: "results", label: "结果" }] as const).map(item => <button key={item.id} type="button" aria-pressed={nodeFilter === item.id} onClick={() => setNodeFilter(item.id)}>{item.label}</button>)}</div>
            <div className={styles.nodeList}>
              {filteredNodes.map(node => {
                const Icon = nodeVisuals[node.data.kind].icon;
                const thumbnail = node.data.kind === "media" && node.data.mimeType?.startsWith("image/") ? node.data.source : node.data.imageUrls?.[0];
                return <button type="button" key={node.id} className={styles.nodeItem} aria-label={`定位节点：${node.data.title}`} aria-pressed={selectedNodeIds.includes(node.id)} onClick={event => selectNode(node, event)}>
                  <span className={styles.nodeThumbnail}>{thumbnail ? <Image src={thumbnail} alt="" fill unoptimized sizes="34px" className="object-cover" /> : <Icon className="h-4 w-4" />}</span>
                  <span className={styles.nodeCopy}><strong>{node.data.title}</strong><small>{nodeVisuals[node.data.kind].label}{node.data.status === "completed" ? " · 已完成" : node.data.status === "error" ? " · 需重试" : node.data.status === "running" || node.data.status === "submitted" ? " · 处理中" : ""}</small></span>
                  {node.data.status === "running" || node.data.status === "submitted" ? <LoaderCircle size={12} className="animate-spin" /> : null}
                </button>;
              })}
              {!filteredNodes.length && <div className={styles.listEmpty}><Layers3 size={22} /><p>{nodes.length ? "没有匹配的节点" : "还没有节点"}</p><span>{nodes.length ? "试试其他名称或分类" : "从下方工具栏开始创作"}</span></div>}
            </div>
            <div className={styles.sidebarFooter}><GitBranch size={13} /><span>{nodes.length} 个节点 · {edges.length} 条连线</span></div>
          </aside>
          <div className={styles.stage} onDragEnter={event => {
            if (!isCanvasFileDrag(event.dataTransfer)) return;
            event.preventDefault(); event.stopPropagation();
            fileDragDepthRef.current += 1;
            setFileDragActive(true);
          }} onDragOver={event => {
            if (!isCanvasFileDrag(event.dataTransfer)) return;
            event.preventDefault(); event.stopPropagation();
            event.dataTransfer.dropEffect = isHydrated && !exiting && !mediaImportBusyRef.current ? "copy" : "none";
          }} onDragLeave={event => {
            if (!isCanvasFileDrag(event.dataTransfer)) return;
            event.preventDefault(); event.stopPropagation();
            fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
            if (!fileDragDepthRef.current) setFileDragActive(false);
          }} onDrop={handleMediaDrop}>
            {fileDragActive && <div className={styles.fileDropOverlay} role="status"><Upload size={32} strokeWidth={1.5} aria-hidden="true" /><strong>{mediaImportProgress ? "正在导入，请稍候" : "松开鼠标，导入图片或视频"}</strong><span>一次最多 15 个文件 · 每个文件不超过 50 MB</span></div>}
            {mediaImportProgress && <div className={styles.mediaImportStatus} role="status" aria-live="polite"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" />正在导入素材 {mediaImportProgress.completed} / {mediaImportProgress.total}</div>}
        <input ref={mediaInputRef} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime,audio/*" className="hidden" onChange={(event) => { void handleMediaFiles(event.target.files); event.target.value = ""; }} />
        <input ref={videoReferenceInputRef} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" aria-label="上传视频节点参考素材" onChange={event => { void handleImageReferenceFiles(event.target.files); event.target.value = ""; }} />
        <input ref={videoUploadInputRef} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" aria-label="上传视频到节点" onChange={event => { void handleVideoReferenceFile(event.target.files); event.target.value = ""; }} />
        <input ref={imageReferenceInputRef} type="file" multiple accept="image/*" className="hidden" aria-label="上传图片节点参考素材" onChange={event => { void handleImageReferenceFiles(event.target.files); event.target.value = ""; }} />
        {active && eraseTarget?.canvasId === canvasId && <CanvasImageEraseEditor image={eraseTarget.source} initial={eraseTarget.initial} onClose={() => setEraseTarget(null)} onApply={applyImageErase} />}
        {active && cropTarget?.canvasId === canvasId && <CanvasImageCrop source={cropTarget.source} onClose={() => setCropTarget(null)} onApply={applyImageCrop} />}
        {videoLibraryNodeId && <CanvasVideoLibrary canvasVideos={nodes.flatMap(node => {
          const source = node.data.kind === "media" && node.data.mimeType?.startsWith("video/") ? node.data.source : node.data.videoUrl || node.data.videoReference?.source;
          return source ? [{ name: node.data.fileName || node.data.title, source, mimeType: node.data.mimeType?.startsWith("video/") ? node.data.mimeType : canvasVideoMimeType(source) }] : [];
        })} onSelect={video => { setVideoReference(videoLibraryNodeId, video); setVideoLibraryNodeId(null); }} onClose={() => setVideoLibraryNodeId(null)} />}

        {active && batchDownloadResult && <CanvasBatchDownloadDialog result={batchDownloadResult} onClose={() => setBatchDownloadResult(null)} />}
        {canvasMessage ? (
          <div className={styles.canvasMessage} role="status" aria-live="polite">
            <span className="min-w-0 flex-1">{canvasMessage}</span>
            <button type="button" onClick={() => setCanvasMessage("")} className="flex h-6 w-6 items-center justify-center" aria-label="关闭画布提示" title="关闭"><X className="h-3.5 w-3.5" /></button>
          </div>
        ) : null}

        {multiConnectionDrag ? (
          <svg
            className="pointer-events-none fixed inset-0 z-[70] h-screen w-screen"
            data-multi-connection-preview="true"
            aria-hidden="true"
          >
            {multiConnectionPaths.map(({ id, path }) => <g key={id}>
              <path d={path} fill="none" className={styles.connectionGlow} vectorEffect="non-scaling-stroke" />
              <path d={path} fill="none" stroke="#8bbaff" strokeWidth="2" strokeLinecap="round" data-multi-connection-line={id} vectorEffect="non-scaling-stroke" />
            </g>)}
            <circle
              cx={multiConnectionDrag.current.x}
              cy={multiConnectionDrag.current.y}
              r="2.5"
              className={styles.connectionPointer}
            />
          </svg>
        ) : null}

        <div
          ref={canvasViewportRef}
          className={styles.flowViewport}
          {...selectionDragHandlers}
          onContextMenu={handleCanvasContextMenu}
          onDoubleClick={event => {
            if (!isHydrated || event.button !== 0 || !(event.target instanceof Element) || !event.target.classList.contains("react-flow__pane")) return;
            event.preventDefault(); event.stopPropagation();
            setNodeContextMenu(null); setPendingConnection(null);
            setContextMenuPosition(screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}
        >
          <CanvasZoomStyles viewportRef={canvasViewportRef} />
          <ReactFlow<CanvasNode, CanvasEdge>
            nodes={displayedNodes}
            edges={visibleEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={changes => onEdgesChange(isSelectingEdgesByBox() ? changes.filter(change => change.type !== "select") : changes)}
            onConnect={onConnect}
            onConnectStart={closeContextMenu}
            connectionRadius={0}
            isValidConnection={connection => !getCanvasConnectionError(connection.source, connection.target, nodes, edges)}
            onConnectEnd={handleConnectEnd}
            connectionLineComponent={connectionLineComponent}
            onNodesDelete={handleNodesDelete}
            onSelectionChange={handleSelectionChange}
            onPaneClick={() => { focusedNodeIdRef.current = null; setArmedEdgeCut(null); closeContextMenu(); }}
            onEdgeClick={handleEdgeClick}
            onNodeClick={handleCanvasNodeClick}
            onNodeDoubleClick={(event, node) => {
              const canvas = canvasViewportRef.current;
              const wrapper = event.currentTarget;
              const target = event.target;
              if (!canvas || !(target instanceof Element) || !wrapper.contains(target)
                || target.closest("button, a, input, textarea, select, summary, audio, [contenteditable]:not([contenteditable='false']), [role='button'], .react-flow__handle, .react-flow__resize-control")) return;
              const surface = wrapper.querySelector("[data-preview-ratio]") ?? wrapper.querySelector("[data-connection-surface]") ?? wrapper;
              const bounds = surface.getBoundingClientRect();
              const canvasBounds = canvas.getBoundingClientRect();
              const zoom = getCanvasNodeFocusZoom(bounds, canvasBounds, getViewport().zoom);
              if (zoom === undefined) return;
              event.preventDefault();
              focusedNodeIdRef.current = node.id;
              if (composerVisibilityTimerRef.current) clearTimeout(composerVisibilityTimerRef.current);
              if (layoutFitTimerRef.current) clearTimeout(layoutFitTimerRef.current);
              const center = screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 }, { snapToGrid: false });
              // Selecting a group can open the inspector before React Flow observes the new canvas width.
              void setViewport({ x: canvasBounds.width / 2 - center.x * zoom, y: canvasBounds.height / 2 - center.y * zoom, zoom }, { duration: 260 });
            }}
            onNodeContextMenu={handleNodeContextMenu}
            onSelectionStart={() => {
              setArmedEdgeCut(null);
              setBoxedSelectionIds(null);
              setIsBoxSelecting(true);
              closeContextMenu();
            }}
            onSelectionEnd={() => { setBoxedSelectionIds(getNodes().filter(node => node.selected).map(node => node.id)); setIsBoxSelecting(false); }}
            onMoveStart={event => {
              if (event) focusedNodeIdRef.current = null;
              if (event && layoutFitTimerRef.current) { clearTimeout(layoutFitTimerRef.current); layoutFitTimerRef.current = null; }
              if (event && composerVisibilityTimerRef.current) { clearTimeout(composerVisibilityTimerRef.current); composerVisibilityTimerRef.current = null; }
            }}
            onMoveEnd={(_event, nextViewport) => {
              if (hydratedRef.current) setSavedViewport(previous => previous && previous.x === nextViewport.x && previous.y === nextViewport.y && previous.zoom === nextViewport.zoom ? previous : normalizeCanvasViewport(nextViewport));
            }}
            colorMode={darkMode ? "dark" : "light"}
            fitView={false}
            minZoom={0.2}
            maxZoom={2}
            nodesDraggable={false}
            panOnScroll
            zoomOnScroll={false}
            zoomActivationKeyCode="Control"
            panOnDrag={interactionMode === "pan" ? true : [1]}
            panActivationKeyCode={active ? "Space" : null}
            selectNodesOnDrag={false}
            selectionOnDrag={interactionMode === "select"}
            selectionMode={SelectionMode.Partial}
            selectionKeyCode={null}
            multiSelectionKeyCode={["Meta", "Control", "Shift"]}
            onlyRenderVisibleElements
            elevateNodesOnSelect={false}
            deleteKeyCode={active ? ["Backspace", "Delete"] : null}
            zoomOnDoubleClick={false}
            defaultEdgeOptions={{ animated: true }}
            proOptions={{ hideAttribution: true }}
          >
            {showGrid && <Background variant={BackgroundVariant.Dots} gap={16} size={1} color={darkMode ? "#323232" : "#d0d0d0"} />}
            {selectedNodeIds.length >= 2 && !isBoxSelecting ? (
              <>
                <NodeToolbar
                  nodeId={selectedNodeIds}
                  isVisible
                  position={selectionToolbarPosition}
                  offset={14 + MULTI_SELECTION_GUTTER}
                  className={`qyh-multi-selection-toolbar ${styles.selectionToolbar}`}
                  role="toolbar"
                  aria-label="多选节点操作"
                >
                  <span className={styles.selectionCount}>
                    已选 {selectedNodeIds.length} 个
                  </span>
                  <button type="button" className={styles.selectionAction} aria-label="整理选中节点" title="根据节点数量和尺寸，将选区排成接近正方形的网格。分组请先选择组内节点。" disabled={nodes.some(node => selectedNodeIds.includes(node.id) && node.data.kind === "group")} onClick={arrangeSelectedNodes}><Grid2X2 size={15} />整理</button>
                  <button type="button" className={styles.selectionAction} onClick={createGroup}><Layers3 size={15} />分组</button>
                  <button type="button" className={styles.selectionAction} title="复制后可在其他画布粘贴" onClick={copySelectedNodes}><Copy size={15} />复制</button>
                  <CanvasBatchDownloadMenu count={selectedDownloadItems.length} busy={batchDownloadMode} onDownload={mode => void downloadSelectedNodes(mode)} />
                  <button type="button" className={styles.selectionAction} title="适应选中节点" onClick={() => focusNodeGrid(selectedNodeIds)}><Maximize2 size={15} />定位</button>
                  <button
                    type="button"
                    onClick={connectSelectedNodes}
                    className={styles.selectionAction}
                    title="按画布顺序连接"
                  >
                    <GitBranch className="h-4 w-4" />
                    按顺序连接
                  </button>
                  <button
                    type="button"
                    onClick={removeSelectedNodes}
                    className={`${styles.selectionAction} ${styles.selectionDelete}`}
                    title="删除所选节点"
                    aria-label="删除所选节点"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </NodeToolbar>
                {[{
                  handleType: "target" as const,
                  position: Position.Left,
                  title: "拖动连接已有上游节点，或在空白处新建",
                  label: "从左侧牵引连接上游节点",
                }, {
                  handleType: "source" as const,
                  position: Position.Right,
                  title: "拖动连接已有下游节点，或在空白处新建",
                  label: "从右侧牵引连接下游节点",
                }].map((handle) => (
                  <NodeToolbar
                    key={handle.handleType}
                    nodeId={selectedNodeIds}
                    isVisible
                    position={handle.position}
                    offset={handle.position === Position.Left ? selectionHandleOffsets.left : selectionHandleOffsets.right}
                    className="qyh-multi-selection-handle-toolbar"
                  >
                    <button
                      type="button"
                      onPointerDown={(event) => startMultiConnection(event, handle.handleType)}
                      onPointerMove={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        moveMultiConnection(event.pointerId, event.clientX, event.clientY);
                      }}
                      onPointerUp={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        finishMultiConnection(event.pointerId, event.clientX, event.clientY);
                      }}
                      onPointerCancel={(event) => {
                        event.stopPropagation();
                        finishMultiConnection(event.pointerId, event.clientX, event.clientY, true);
                      }}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                      className={`qyh-multi-selection-handle ${styles.selectionHandle}`}
                      title={handle.title}
                      aria-label={handle.label}
                    >
                      <span><Plus size={14} strokeWidth={1.6} /></span>
                    </button>
                  </NodeToolbar>
                ))}
              </>
            ) : null}
            {armedEdgeCut && selectedEdge?.id === armedEdgeCut.edgeId && !isBoxSelecting && (
              <ViewportPortal>
                <button
                  type="button"
                  className={`nodrag nopan ${styles.edgeCut}`}
                  style={{ transform: `translate(${armedEdgeCut.position.x}px, ${armedEdgeCut.position.y}px) scale(${1 / viewport.zoom}) translate(-50%, -50%)` }}
                  aria-label="剪断此引用线"
                  title="剪断引用线"
                  onPointerDown={event => event.stopPropagation()}
                  onClick={event => { event.stopPropagation(); disconnectEdge(armedEdgeCut.edgeId); }}
                ><Scissors size={15} aria-hidden="true" /></button>
              </ViewportPortal>
            )}
            {pendingConnectionPaths.length > 0 && (
              <ViewportPortal>
                <svg className={styles.pendingConnection} data-pending-connection-preview="true" aria-hidden="true">
                  {pendingConnectionPaths.map(({ id, path }) => <path key={id} d={path} fill="none" data-pending-connection-line={id} vectorEffect="non-scaling-stroke" />)}
                </svg>
              </ViewportPortal>
            )}
            {showMinimap && nodes.length ? (
              <MiniMap
                pannable
                zoomable
                position="bottom-right"
                nodeColor={(node) => node.selected ? "#7192d1" : darkMode ? "#666" : "#aaa"}
              />
            ) : null}
          </ReactFlow>
          {nodeContextMenu && <CanvasNodeContextMenu position={nodeContextMenu.screen} count={selectedNodeIds.length} canPaste={Boolean(nodeClipboard)} canCopyImage={Boolean(selectedNode && getCanvasSelectedImage(selectedNode.data))} canCopyText={Boolean(selectedNode && (selectedNode.data.text || selectedNode.data.analysis || selectedNode.data.prompt))} onCopy={copySelectedNodes} onPaste={() => pasteNodes(nodeContextMenu.flow)} onCopyImage={() => void copySelectedImage()} onCopyText={() => { if (selectedNode) copyNodeText(selectedNode.id); }} onDelete={removeSelectedNodes} onClose={closeContextMenu} />}
          {isHydrated && nodes.length === 0 && !contextMenuPosition ? (
            <div className={styles.emptyCanvas}>
              <div className={styles.emptyContent}>
                <h2><MousePointer2 size={21} aria-hidden="true" /><span>右键或双击</span>添加节点，或从创作流程开始</h2>
                <p>选择一个流程快速开始，也可以上传素材自由创作</p>
                <div className={styles.starterFlows} aria-label="快速创建工作流">
                  {starterFlows.map((item) => {
                    const FirstIcon = nodeVisuals[item.kinds[0]].icon;
                    const SecondIcon = nodeVisuals[item.kinds[1]].icon;
                    return <button key={item.title} type="button" className={styles.starterFlow} data-tone={item.tone} onClick={() => createStarterFlow(item.kinds)} aria-label={`创建${item.title}流程`}>
                      <span className={styles.starterIllustration} aria-hidden="true"><span><FirstIcon /></span><i /><span><SecondIcon /></span></span>
                      <span className={styles.starterText}><strong>{item.title}</strong><small>{item.description}</small></span>
                    </button>;
                  })}
                </div>
                <button type="button" className={styles.emptyUpload} onClick={() => openMediaPicker(getFirstNodePosition())}><Upload size={15} />上传图片、视频或音频素材</button>
              </div>
            </div>
          ) : null}
        </div>
            {selectedEdges.length > 0 && !isBoxSelecting && <div className={nodeStyles.edgeActions} role="toolbar" aria-label="连线操作"><GitBranch size={14} /><span>{selectedEdge ? `${nodes.find(node => node.id === selectedEdge.source)?.data.title ?? "节点"} → ${nodes.find(node => node.id === selectedEdge.target)?.data.title ?? "节点"}` : `已选 ${selectedEdges.length} 条引用线`}</span><button type="button" aria-label="断开所选连线" onClick={() => { const ids = new Set(selectedEdges.map(edge => edge.id)); setEdges(current => current.filter(edge => !ids.has(edge.id))); setCanvasMessage(`已断开 ${ids.size} 条引用线，节点与内容保持不变。`); }}><Unlink size={14} />{selectedEdges.length > 1 ? "断开全部" : "断开"}</button><button type="button" aria-label="取消选择连线" onClick={clearSelectedEdges}><X size={14} /></button></div>}
            <div className={styles.dock} role="toolbar" aria-label="画布创作工具">
              <button type="button" className={styles.dockAdd} aria-label="打开新建节点菜单" title="新建节点" disabled={!isHydrated} onClick={() => { const bounds = canvasViewportRef.current?.getBoundingClientRect(); if (!bounds) return; setPendingConnection(null); setNodeContextMenu(null); setContextMenuPosition(screenToFlowPosition({ x: bounds.left + (window.innerWidth <= 600 ? 24 : 82), y: bounds.top + Math.max(70, bounds.height / 2 - 180) })); }}><Plus size={20} /></button>
              <button type="button" aria-label={sidebarOpen ? "收起节点列表" : "展开节点列表"} title="画布内容" aria-pressed={sidebarOpen} onClick={() => setSidebarOpen(value => !value)}>{sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}</button>
              <span className={styles.dockDivider} />
              <button type="button" aria-label="添加文本节点" title="文本节点" disabled={!isHydrated} onClick={() => insertToolbarNode("text")}><FileText size={18} /><span>文本</span></button>
              <button type="button" aria-label="上传画布素材" title="上传图片或视频" disabled={!isHydrated} onClick={() => openMediaPicker(getFirstNodePosition())}><Upload size={18} /><span>素材</span></button>
              <button type="button" aria-label="添加图片节点" title="AI 图片节点" disabled={!isHydrated} onClick={() => insertToolbarNode("image")}><Sparkles size={18} /><span>图片</span></button>
              <button type="button" aria-label="添加视频节点" title="AI 视频节点" disabled={!isHydrated} onClick={() => insertToolbarNode("video")}><Video size={18} /><span>视频</span></button>
              {(["audio", "script", "storyboard", "video-clip"] as const).map(kind => { const Icon = nodeVisuals[kind].icon; return <button key={kind} type="button" aria-label={`添加${nodeVisuals[kind].label}节点`} title={getNodeTitle(kind)} disabled={!isHydrated} onClick={() => insertToolbarNode(kind)}><Icon className="h-[18px] w-[18px]" /><span>{nodeVisuals[kind].label}</span></button>; })}

            </div>
            <div className={styles.viewControls} role="toolbar" aria-label="画布视图工具">
              <button type="button" aria-label="选择与框选" title="选择与框选 · 空格或鼠标中键临时平移" aria-pressed={interactionMode === "select"} onClick={() => setInteractionMode("select")}><MousePointer2 size={15} /></button>
              <button type="button" aria-label="移动画布" title="移动画布 · 按住空格可临时切换" aria-pressed={interactionMode === "pan"} onClick={() => setInteractionMode("pan")}><Hand size={15} /></button>
              <span className={styles.dockDivider} />
              <button type="button" aria-label="撤销画布操作" disabled={!historyCounts.undo} onClick={() => restoreHistory()}><Undo2 size={15} /></button>
              <button type="button" aria-label="重做画布操作" disabled={!historyCounts.redo} onClick={() => restoreHistory(true)}><Redo2 size={15} /></button>
              <button type="button" aria-label="缩小画布" title="缩小" onClick={() => void zoomOut({ duration: 180 })}><Minus size={15} /></button>
              <CanvasZoomButton />
              <button type="button" aria-label="放大画布" title="放大" onClick={() => void zoomIn({ duration: 180 })}><Plus size={15} /></button>
              <span className={styles.dockDivider} />
              <button type="button" aria-label="适应全部节点" title="适应全部节点" disabled={!nodes.length} onClick={() => void fitView({ padding: .2, maxZoom: 1, duration: 240 })}><Maximize2 size={15} /></button>
              <button type="button" className={styles.arrangeCanvasButton} aria-label="整理整个画布" title={nodes.some(node => node.data.kind === "group") ? "请先解除分组，或选中组内节点整理" : "按工作流方向整理画布，可撤销"} disabled={nodes.length < 2 || nodes.some(node => node.data.kind === "group")} onClick={arrangeWholeCanvas}><ListTree size={15} /><span>整理</span></button>
              <button type="button" aria-label="显示画布网格" title="网格" aria-pressed={showGrid} onClick={() => setShowGrid(value => !value)}><Grid2X2 size={15} /></button>
              <button type="button" aria-label="显示小地图" title="小地图" aria-pressed={showMinimap} onClick={() => setShowMinimap(value => !value)}><MapIcon size={15} /></button>
            </div>
            {showHelp && <div className={styles.helpPanel} role="region" aria-label="画布操作说明"><div className={styles.panelHeading}><strong>操作提示</strong><button type="button" className={styles.iconButton} aria-label="关闭操作提示" onClick={() => setShowHelp(false)}><X size={16} /></button></div><p>双击或右键画布空白处新建节点；拖动节点调整位置，双击节点放大查看。</p><p>从连接点拖动建立关系，或点右侧“＋”创建下游节点。图片快捷工具不会自动生成。</p><p>拖动空白处框选；滚轮缩放，按住空格拖动或使用鼠标中键平移。多选后可拖动节点整体移动。</p><p>⌘ / Ctrl + A 全选，G 分组，C / V 复制粘贴，Z 撤销；复制的节点可粘贴到本标签页的其他画布。</p><p>⌘ / Ctrl + 0 适应画布，+ / − 缩放；底部工具栏可整理画布，Delete 删除所选节点或连线。</p><small>内容保存在当前浏览器，不会自动同步到 LibTV。</small></div>}
          </div>
          {selectedNode && selectedNode.data.kind === "group" && inspectorOpen && <aside className={styles.inspector} aria-label="节点设置">
            <div className={styles.panelHeading}><strong>节点设置</strong><button type="button" className={styles.iconButton} aria-label="关闭节点设置" onClick={() => setInspectorOpen(false)}><X size={17} /></button></div>
            <div className={styles.inspectorIdentity}><span className={styles.nodeType}>{nodeVisuals[selectedNode.data.kind].label}节点</span><label><span>名称</span><input data-node-title="true" aria-label="节点名称" value={selectedNode.data.title} maxLength={80} onChange={event => patchNode(selectedNode.id, { title: event.target.value })} /></label><p>{selectedNode.data.inputCount ?? 0} 个上游参考 · 结果将显示在当前节点</p></div>
            {edges.some(edge => edge.target === selectedNode.id) && <div className={nodeStyles.references} aria-label="上游参考"><strong>上游参考</strong>{edges.filter(edge => edge.target === selectedNode.id).map(edge => {
              const source = nodes.find(node => node.id === edge.source);
              if (!source) return null;
              const Icon = nodeVisuals[source.data.kind].icon;
              return <div className={nodeStyles.referenceRow} key={edge.id}><button type="button" aria-label={`定位上游：${source.data.title}`} onClick={() => selectNode(source)}><Icon className="h-[13px] w-[13px]" /><span>{source.data.title}</span></button><button type="button" aria-label={`移除参考：${source.data.title}`} title="断开参考，不删除素材" onClick={() => setEdges(current => current.filter(item => item.id !== edge.id))}><X size={13} /></button></div>;
            })}</div>}
            <CanvasNodeInspectorPanel key={selectedNode.id} nodeId={selectedNode.id} data={selectedNode.data} />
            <div className={styles.inspectorNote}>先完善提示词与参数，确认后再生成。</div>
          </aside>}
          {preview && <CanvasNodePreview items={preview.items} initialIndex={preview.index} onClose={() => setPreview(null)} onCopy={copyText} onDownload={item => { void downloadItem(item); }} />}
        </div>
        {contextMenuPosition && <CanvasContextMenu position={contextMenuPosition} viewportRef={canvasViewportRef} canPaste={Boolean(nodeClipboard)} onPaste={() => pasteNodes(contextMenuPosition)} />}
      </section>
    </CanvasActionsContext.Provider>
  );
}

export function CanvasModeWorkspace({
  active = true,
  canvasId = "default",
  canvasName = "自由画布",
  onBack,
}: CanvasModeWorkspaceProps) {
  const [canvasDarkMode, setCanvasDarkMode] = useState(true);
  useEffect(() => {
    const readTheme = () => {
      try {
        const saved = window.localStorage.getItem(CANVAS_THEME_STORAGE_KEY);
        if (saved === "dark" || saved === "light") setCanvasDarkMode(saved === "dark");
      } catch { /* The default theme remains usable when browser storage is unavailable. */ }
    };
    readTheme();
    const syncTheme = (event: StorageEvent) => { if (event.key === CANVAS_THEME_STORAGE_KEY) readTheme(); };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);
  const toggleTheme = () => {
    const next = !canvasDarkMode;
    setCanvasDarkMode(next);
    try { window.localStorage.setItem(CANVAS_THEME_STORAGE_KEY, next ? "dark" : "light"); } catch { /* Keep the theme for this visit. */ }
  };
  return (
    <ReactFlowProvider>
      <CanvasNodeMeasurements>
        <CanvasWorkspaceInner darkMode={canvasDarkMode} onToggleTheme={toggleTheme} active={active} canvasId={canvasId} canvasName={canvasName} onBack={onBack} />
      </CanvasNodeMeasurements>
    </ReactFlowProvider>
  );
}
