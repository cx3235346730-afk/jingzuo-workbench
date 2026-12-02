"use client";

import Image from "next/image";
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Copy, Download, History, ImageOff, Maximize2, Pause, Play, ScanEye, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { getCanvasImageIndex, type CanvasPreviewItem } from "@/lib/canvas-node-interactions";
import { pauseOtherGeneratedVideos } from "@/lib/video/playback";
import { GeneratedVideo } from "./generated-video";
import nodeStyles from "./canvas-node-effects.module.css";

export type { CanvasPreviewItem } from "@/lib/canvas-node-interactions";

export function CanvasMediaFrame({ source, title, video = false, audio = false, draggableVideo = false, referenceVideo = false, onPreview, onDimensions, onVideoMetadata, onCaptureFrame, capturingFrame = false, onChooseReference, history = [], activeHistoryId, onSelectHistory }: {
  source: string;
  title: string;
  video?: boolean;
  audio?: boolean;
  draggableVideo?: boolean;
  referenceVideo?: boolean;
  onPreview?: () => void;
  onDimensions?: (width: number, height: number) => void;
  onVideoMetadata?: (duration: number) => void;
  onCaptureFrame?: (player: HTMLVideoElement) => void;
  capturingFrame?: boolean;
  onChooseReference?: () => void;
  history?: Array<{ id: string; label: string }>;
  activeHistoryId?: string;
  onSelectHistory?: (id: string) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 320, height: 240 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (clickTimer.current !== null) clearTimeout(clickTimer.current); }, []);
  useEffect(() => {
    if (!showHistory) return;
    const close = (event: PointerEvent) => { if (!historyRef.current?.contains(event.target as Node)) setShowHistory(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setShowHistory(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [showHistory]);
  return (
    <div className={`${nodeStyles.mediaFrame} nodrag`} data-video-draggable={draggableVideo || undefined} onDoubleClickCapture={event => {
      if (!video) return;
      event.preventDefault();
    }}>
      {failed ? <div className={nodeStyles.mediaUnavailable}><ImageOff size={28} /><strong>素材暂时无法加载</strong><span>链接可能已失效，可替换素材或稍后再试。</span></div> : audio ? <div className={nodeStyles.audioPlayer}><strong>{title}</strong><audio src={source} controls preload="metadata" onError={() => setFailed(true)} /></div> : video ? (
        <><GeneratedVideo ref={videoRef} src={source} controls={!onPreview} playsInline preload="metadata" className="nodrag" onError={() => setFailed(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)} onVolumeChange={event => setMuted(event.currentTarget.muted || event.currentTarget.volume === 0)} onLoadedMetadata={event => {
          const media = event.currentTarget;
          setDuration(Number.isFinite(media.duration) ? media.duration : 0);
          onDimensions?.(media.videoWidth, media.videoHeight);
          onVideoMetadata?.(media.duration);
        }} />
        {onPreview && <div className={nodeStyles.videoInteractionSurface} data-video-interaction-surface="true" onClick={event => {
          if (event.detail !== 1) return;
          if (clickTimer.current !== null) clearTimeout(clickTimer.current);
          clickTimer.current = setTimeout(() => {
            clickTimer.current = null;
            const player = videoRef.current;
            if (!player) return;
            if (player.paused) void player.play().catch(() => undefined);
            else player.pause();
          }, 250);
        }} onDoubleClick={() => {
          if (clickTimer.current !== null) clearTimeout(clickTimer.current);
          clickTimer.current = null;
        }} />}
        {onPreview && <>
          {onChooseReference && <div className={`${nodeStyles.videoTopActions} nodrag nopan`} onPointerDown={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}>
            <button type="button" aria-label={referenceVideo ? "替换参考视频" : "选择参考视频"} title={referenceVideo ? "替换参考视频" : "选择参考视频"} onClick={event => { event.stopPropagation(); onChooseReference(); }}><ArrowLeftRight size={16} /></button>
            <div ref={historyRef} className={nodeStyles.videoHistory}><button type="button" aria-label="查看生成记录" title={history.length ? "查看生成记录" : referenceVideo ? "上传素材没有生成记录" : "暂无生成记录"} aria-expanded={showHistory} disabled={!history.length} onClick={event => { event.stopPropagation(); setShowHistory(value => !value); }}><History size={16} /></button>
              {showHistory && <div className={nodeStyles.videoHistoryMenu} role="menu" aria-label="视频生成记录">{history.map(item => <button type="button" role="menuitem" aria-current={item.id === activeHistoryId ? "true" : undefined} key={item.id} onClick={event => { event.stopPropagation(); onSelectHistory?.(item.id); setShowHistory(false); }}>{item.label}</button>)}</div>}
            </div>
          </div>}
          <div className={`${nodeStyles.videoControls} nodrag nopan nowheel`} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}>
            <button type="button" aria-label={playing ? "暂停视频" : "播放视频"} onClick={() => { const player = videoRef.current; if (player) { if (player.paused) void player.play().catch(() => undefined); else player.pause(); } }}>{playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}</button>
            <span>{formatVideoTime(currentTime)}</span>
            <input aria-label="视频播放进度" type="range" min={0} max={duration || 0} step="0.01" value={Math.min(currentTime, duration)} disabled={!duration} style={{ "--video-progress": `${duration ? Math.min(100, currentTime / duration * 100) : 0}%` } as CSSProperties} onChange={event => { const player = videoRef.current; if (player) { player.currentTime = Number(event.target.value); setCurrentTime(player.currentTime); } }} />
            <span>{formatVideoTime(duration)}</span>
            <button type="button" aria-label={muted ? "开启声音" : "静音"} onClick={() => { const player = videoRef.current; if (player) { const wasMuted = player.muted || player.volume === 0; if (player.volume === 0) player.volume = 1; player.muted = !wasMuted; } }}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
            {onCaptureFrame && <button type="button" aria-label="截取当前帧" title="截取当前帧" disabled={capturingFrame} onClick={() => { if (videoRef.current) onCaptureFrame(videoRef.current); }}><ScanEye size={17} /></button>}
          </div>
        </>}</>
      ) : (
        <Image src={source} alt={title} width={dimensions.width} height={dimensions.height} unoptimized draggable={false} className={nodeStyles.mediaImage} onError={() => setFailed(true)} onLoad={event => {
          const image = event.currentTarget;
          if (image.naturalWidth && image.naturalHeight) {
            setDimensions({ width: image.naturalWidth, height: image.naturalHeight });
            onDimensions?.(image.naturalWidth, image.naturalHeight);
          }
        }} />
      )}
      {onPreview && !video && <button type="button" className={nodeStyles.previewCorner} onClick={onPreview} aria-label={`放大预览：${title}`} title="放大预览"><Maximize2 size={15} /></button>}
    </div>
  );
}

function formatVideoTime(value: number) {
  const seconds = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function CanvasNodePreview({ items, initialIndex = 0, onClose, onCopy, onDownload }: {
  items: CanvasPreviewItem[];
  initialIndex?: number;
  onClose: () => void;
  onCopy: (text: string) => Promise<boolean>;
  onDownload: (item: CanvasPreviewItem) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewBodyRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(getCanvasImageIndex(initialIndex, items.length));
  const [copied, setCopied] = useState(false);
  const [originalSize, setOriginalSize] = useState(false);
  const [zoom, setZoom] = useState(1);
  const item = items[index];
  useEffect(() => {
    const dialog = dialogRef.current;
    pauseOtherGeneratedVideos();
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    const body = previewBodyRef.current;
    if (!body || (item?.type !== "image" && item?.type !== "video")) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!event.deltaY) return;
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? event.deltaY * body.clientHeight : event.deltaY;
      setZoom(current => Math.max(.25, Math.min(5, current * Math.exp(-delta * .0015))));
    };
    body.addEventListener("wheel", onWheel, { passive: false });
    return () => body.removeEventListener("wheel", onWheel);
  }, [item?.type]);
  const changeIndex = (delta: number) => { setIndex(current => (current + delta + items.length) % items.length); setOriginalSize(false); setZoom(1); };
  const toggleOriginalSize = () => { setOriginalSize(value => !value); setZoom(1); };
  if (!item) return null;
  return (
    <dialog ref={dialogRef} className={nodeStyles.previewDialog} data-preview-type={item.type} aria-label="节点预览" onClose={onClose} onClick={event => { if (event.target === dialogRef.current) onClose(); }} onKeyDown={event => {
      event.stopPropagation();
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("video, audio, input, textarea, select, button")) return;
      if (items.length > 1 && event.key === "ArrowLeft") { event.preventDefault(); changeIndex(-1); }
      if (items.length > 1 && event.key === "ArrowRight") { event.preventDefault(); changeIndex(1); }
    }}>
      <header><div><strong>{item.title}</strong><span>{item.type === "text" ? "文本内容" : item.type === "video" ? "视频预览" : item.type === "audio" ? "音频试听" : "图片预览"}{items.length > 1 ? ` · ${index + 1} / ${items.length}` : ""}</span></div><div>
        {item.type === "text" && <button type="button" aria-label={copied ? "文本已复制" : "复制预览文本"} onClick={() => void onCopy(item.source).then(setCopied)}>{copied ? <Check size={17} /> : <Copy size={17} />}</button>}
        {item.type === "image" && <button type="button" aria-label="切换原始尺寸预览" aria-pressed={originalSize} onClick={toggleOriginalSize}>{originalSize ? "适应" : "100%"}</button>}
        <button type="button" aria-label="下载当前内容" onClick={() => onDownload(item)}><Download size={18} /></button>
        <button type="button" aria-label="关闭节点预览" onClick={onClose}><X size={20} /></button>
      </div></header>
      <div ref={previewBodyRef} className={nodeStyles.previewBody} data-original={originalSize} onClick={event => { if (event.target === event.currentTarget) onClose(); }} onDoubleClick={event => {
        if (item.type === "image" && event.target instanceof HTMLImageElement) { event.preventDefault(); toggleOriginalSize(); }
      }}>
        {item.type === "text" ? <pre>{item.source}</pre> : <div className={nodeStyles.previewZoom} style={{ zoom }}><CanvasMediaFrame key={item.source} source={item.source} title={item.title} video={item.type === "video"} audio={item.type === "audio"} /></div>}
      </div>
      {zoom !== 1 && <output className={nodeStyles.previewZoomIndicator} aria-label="预览缩放比例">{Math.round(zoom * 100)}%</output>}
      {items.length > 1 && <footer><button type="button" aria-label="上一张结果" onClick={() => changeIndex(-1)}><ChevronLeft size={17} /></button><span>{index + 1} / {items.length}</span><button type="button" aria-label="下一张结果" onClick={() => changeIndex(1)}><ChevronRight size={17} /></button></footer>}
    </dialog>
  );
}
