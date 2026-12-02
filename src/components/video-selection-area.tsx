"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Download, LoaderCircle, MousePointer2, X } from "lucide-react";
import { downloadSelectedVideosIndividually, getVideoIdsInRectangle, requestSelectedVideoArchive, uniqueDownloadableVideos, type DownloadableVideo, type SelectionRect } from "@/lib/video/selection";
import { saveBlobAsDownload } from "@/lib/video/browser-download";
import { createVideoSelectionGeometryCache, createVideoSelectionStore } from "@/lib/video/selection-store";
import styles from "./video-selection-area.module.css";

type VideoSelection = { active: boolean; selectOnClick: boolean; busy: boolean; store: ReturnType<typeof createVideoSelectionStore>; available: Set<string>; toggle: (ids: string[]) => void };
const SelectionContext = createContext<VideoSelection | null>(null);
const emptyStore = createVideoSelectionStore();

// History's grouped rows need the full selection; individual cards do not.
export function useVideoSelection() {
  const controls = useContext(SelectionContext);
  const store = controls?.store ?? emptyStore;
  const selected = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return controls ? { ...controls, selected } : null;
}

function useSelectedCount(controls: VideoSelection | null, ids: string[]) {
  const store = controls?.store ?? emptyStore;
  const key = JSON.stringify(ids);
  const subscription = useMemo(() => {
    const watchedIds = JSON.parse(key) as string[];
    return {
      subscribe: (listener: () => void) => store.subscribeIds(watchedIds, listener),
      snapshot: () => watchedIds.reduce((count, id) => count + Number(store.getSnapshot().has(id)), 0),
    };
  }, [store, key]);
  return useSyncExternalStore(subscription.subscribe, subscription.snapshot, subscription.snapshot);
}

export function VideoSelectionCheckbox({ ids, label, corner = false }: { ids: string[]; label: string; corner?: boolean }) {
  const selection = useContext(SelectionContext);
  const input = useRef<HTMLInputElement>(null);
  const eligible = ids.filter(id => selection?.available.has(id));
  const count = useSelectedCount(selection, eligible);
  const partial = count > 0 && count < eligible.length;
  useEffect(() => { if (input.current) input.current.indeterminate = partial; }, [partial]);
  if (!selection?.active || !eligible.length && !selection.selectOnClick) return null;
  return <label className={`${styles.checkbox} ${corner ? styles.corner : ""}`} title={eligible.length ? label : "视频完成后可选择"}>
    <input ref={input} type="checkbox" aria-label={label} aria-checked={partial ? "mixed" : count > 0} checked={eligible.length > 0 && count === eligible.length} disabled={!eligible.length || selection.busy} onChange={() => selection.toggle(eligible)} />
  </label>;
}

export function VideoSelectionTarget({ ids, label, children, className = "", as = "div", inlineCheckbox = false }: {
  ids: string[]; label: string; children: ReactNode; className?: string; as?: "div" | "li" | "article"; inlineCheckbox?: boolean;
}) {
  const selection = useContext(SelectionContext);
  const eligible = ids.filter(id => selection?.available.has(id));
  const count = useSelectedCount(selection, eligible);
  const Tag = as;
  return <Tag className={`${className} ${styles.target}`} data-video-select-ids={selection?.active && eligible.length ? JSON.stringify(eligible) : undefined} data-video-selected={selection?.active && count > 0} onClickCapture={event => {
    if (!selection?.selectOnClick || selection.busy || !eligible.length) return;
    const target = event.target as Element;
    if (target.closest("input,label,video,a,[data-video-select-open]")) return;
    const button = target.closest("button");
    if (button && !button.hasAttribute("data-video-select-toggle")) return;
    event.preventDefault(); event.stopPropagation(); selection.toggle(eligible);
  }}>
    <VideoSelectionCheckbox ids={eligible} label={label} corner={!inlineCheckbox} />
    {children}
  </Tag>;
}

export function VideoSelectionArea({ videos, children, label = "创作视频批量选择", className = "", directSelection = false, defaultDownloadMode = "archive" }: {
  videos: DownloadableVideo[]; children: ReactNode; label?: string; className?: string;
  directSelection?: boolean; defaultDownloadMode?: "individual" | "archive";
}) {
  const [active, setActive] = useState(false);
  const enabled = directSelection || active;
  const [downloadMode, setDownloadMode] = useState(defaultDownloadMode);
  const [store] = useState(createVideoSelectionStore);
  const selected = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const setSelected = store.setSelected;
  const [busy, setBusy] = useState(false);
  const archiveController = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => archiveController.current?.abort(), []);
  const root = useRef<HTMLElement>(null);
  const [overlayHost, setOverlayHost] = useState<HTMLElement | null>(null);
  const attachRoot = useCallback((element: HTMLElement | null) => {
    root.current = element;
    if (element) setOverlayHost(element.ownerDocument.body);
  }, []);
  const rectangleOverlay = useRef<SVGSVGElement>(null);
  const rectangleShape = useRef<SVGRectElement>(null);
  const frame = useRef(0);
  const ignoreClick = useRef(false);
  const resetClick = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useRef<{
    pointerId: number; pageX: number; pageY: number; clientX: number; clientY: number;
    base: ReadonlySet<string>; additive: boolean; started: boolean; dirty: boolean;
    geometry: ReturnType<typeof createVideoSelectionGeometryCache>;
  } | null>(null);
  const availableVideos = useMemo(() => uniqueDownloadableVideos(videos), [videos]);
  const available = useMemo(() => new Set(availableVideos.map(video => video.id)), [availableVideos]);
  const selectedVideos = useMemo(() => availableVideos.filter(video => selected.has(video.id)), [availableVideos, selected]);
  const toggle = useCallback((ids: string[]) => {
    if (busy) return;
    const eligible = ids.filter(id => available.has(id));
    setSelected(current => {
      const next = new Set([...current].filter(id => available.has(id)));
      const remove = eligible.length > 0 && eligible.every(id => next.has(id));
      eligible.forEach(id => { if (remove) next.delete(id); else next.add(id); });
      return next;
    });
    setError(""); setMessage("");
  }, [busy, available, setSelected]);
  const controls = useMemo(() => ({ active: enabled, selectOnClick: active && !directSelection, busy, store, available, toggle }), [enabled, active, directSelection, busy, store, available, toggle]);

  const updateRectangle = () => {
    const current = drag.current;
    if (!current?.started || !root.current) return;
    const pageX = current.clientX + window.scrollX;
    const pageY = current.clientY + window.scrollY;
    const rect: SelectionRect = { left: Math.min(current.pageX, pageX), top: Math.min(current.pageY, pageY), right: Math.max(current.pageX, pageX), bottom: Math.max(current.pageY, pageY) };
    const hits = getVideoIdsInRectangle(rect, current.geometry.get()).filter(id => available.has(id));
    setSelected(new Set([...(current.additive ? [...current.base].filter(id => available.has(id)) : []), ...hits]));
    // Keep the pointer overlay out of React and the 610-card subscription tree.
    rectangleShape.current?.setAttribute("x", String(rect.left - window.scrollX));
    rectangleShape.current?.setAttribute("y", String(rect.top - window.scrollY));
    rectangleShape.current?.setAttribute("width", String(rect.right - rect.left));
    rectangleShape.current?.setAttribute("height", String(rect.bottom - rect.top));
    rectangleOverlay.current?.setAttribute("data-visible", "true");
    current.dirty = false;
  };

  const finishDrag = (cancel = false) => {
    cancelAnimationFrame(frame.current);
    const current = drag.current;
    if (current?.started) {
      if (cancel) setSelected(current.base);
      else updateRectangle();
      ignoreClick.current = true;
      clearTimeout(resetClick.current);
      resetClick.current = setTimeout(() => { ignoreClick.current = false; }, 0);
    }
    drag.current = null;
    if (current && root.current?.hasPointerCapture(current.pointerId)) root.current.releasePointerCapture(current.pointerId);
    rectangleOverlay.current?.setAttribute("data-visible", "false");
  };

  const autoScroll = () => {
    const current = drag.current;
    if (!current?.started) return;
    const amount = current.clientY < 70 ? -14 : current.clientY > window.innerHeight - 50 ? 14 : 0;
    if (amount) {
      const previousY = window.scrollY;
      window.scrollBy(0, amount);
      if (window.scrollY !== previousY) current.dirty = true;
    }
    if (current.dirty) updateRectangle();
    frame.current = requestAnimationFrame(autoScroll);
  };

  const startDrag = (event: PointerEvent<HTMLElement>) => {
    if (!enabled || busy || !available.size || event.button !== 0 || event.pointerType === "touch") return;
    const target = event.target as Element;
    if (target.closest("input,label,video,a,textarea,select,summary,[data-video-select-open]")) return;
    const button = target.closest("button");
    if (button && !button.hasAttribute("data-video-select-toggle")) return;
    const geometry = createVideoSelectionGeometryCache(() => {
      if (!root.current) return [];
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      return [...root.current.querySelectorAll<HTMLElement>("[data-video-select-ids]")].flatMap(element => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 ? [{
          rect: { left: rect.left + scrollX, top: rect.top + scrollY, right: rect.right + scrollX, bottom: rect.bottom + scrollY },
          ids: JSON.parse(element.dataset.videoSelectIds || "[]") as string[],
        }] : [];
      });
    });
    drag.current = { pointerId: event.pointerId, pageX: event.clientX + window.scrollX, pageY: event.clientY + window.scrollY, clientX: event.clientX, clientY: event.clientY, base: store.getSnapshot(), additive: event.shiftKey || event.ctrlKey || event.metaKey, started: false, dirty: true, geometry };
  };

  useEffect(() => {
    const invalidate = () => { if (drag.current) { drag.current.geometry.invalidate(); drag.current.dirty = true; } };
    const scroll = (event: Event) => {
      if (!drag.current) return;
      drag.current.dirty = true;
      // The page scroll is already represented by document-space coordinates.
      if (event.target !== document) drag.current.geometry.invalidate();
    };
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(invalidate);
    if (root.current) observer?.observe(root.current);
    window.addEventListener("resize", invalidate);
    window.addEventListener("scroll", scroll, { capture: true, passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", invalidate);
      window.removeEventListener("scroll", scroll, true);
      cancelAnimationFrame(frame.current);
      clearTimeout(resetClick.current);
    };
  }, []);
  useEffect(() => { drag.current?.geometry.invalidate(); }, [available]);

  const download = async () => {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (downloadMode === "individual") {
        const result = await downloadSelectedVideosIndividually(selectedVideos, {
          onProgress: (current, total) => setMessage(`正在逐个下载 ${current} / ${total}…`),
        });
        setMessage(`已发起 ${result.completed.length} 个视频的逐个下载。若浏览器询问，请允许此网站下载多个文件。`);
        if (result.failed.length) {
          setSelected(new Set(result.failed.map(video => video.id)));
          setError(`${result.failed.length} 个视频下载失败，已保留选择，可再次下载。${result.failed[0].title}：${result.failed[0].message}`);
        }
      } else {
        setMessage(`正在打包 ${selectedVideos.length} 个视频…`);
        const controller = new AbortController();
        archiveController.current = controller;
        const archive = await requestSelectedVideoArchive(selectedVideos, fetch, controller.signal);
        saveBlobAsDownload(archive.blob, archive.filename);
        setMessage(`已准备好 ${selectedVideos.length} 个视频的下载包。`);
      }
    } catch (failure) {
      if (archiveController.current?.signal.aborted) setMessage("已取消打包，所选视频仍保留。可以重新下载。");
      else { setMessage(""); setError(failure instanceof Error && failure.name !== "TypeError" ? failure.message : "下载中断，请重试或选择逐个下载。"); }
    } finally { archiveController.current = null; setBusy(false); }
  };

  return <SelectionContext.Provider value={controls}>
    <section ref={attachRoot} className={`${className} ${styles.area} ${enabled ? styles.active : ""} ${directSelection ? styles.direct : ""}`} aria-label={label} onDragStart={event => { if (enabled && (event.target as Element).closest("[data-video-select-ids]")) event.preventDefault(); }} onPointerDown={startDrag} onPointerMove={event => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      current.clientX = event.clientX; current.clientY = event.clientY; current.dirty = true;
      if (!current.started && Math.hypot(event.clientX + window.scrollX - current.pageX, event.clientY + window.scrollY - current.pageY) >= 6) {
        current.started = true;
        root.current?.setPointerCapture(event.pointerId);
        frame.current = requestAnimationFrame(autoScroll);
      }
      if (current.started) event.preventDefault();
    }} onPointerUp={event => { if (drag.current?.pointerId === event.pointerId) { drag.current.clientX = event.clientX; drag.current.clientY = event.clientY; finishDrag(); } }} onPointerCancel={() => finishDrag(true)} onLostPointerCapture={() => { if (drag.current?.started) finishDrag(true); }} onClickCapture={event => { if (ignoreClick.current) { event.preventDefault(); event.stopPropagation(); ignoreClick.current = false; } }} onKeyDown={event => {
      if (event.key !== "Escape" || busy) return;
      if (drag.current) finishDrag(true);
      else { setActive(false); setSelected(new Set()); }
    }}>
      {availableVideos.length > 0 && <div className={styles.toolbar} role="group" aria-label="视频批量下载操作">
        {!directSelection && <button type="button" disabled={busy} aria-pressed={active} onClick={() => { setActive(!active); setSelected(new Set()); setError(""); setMessage(""); }}>{active ? <X size={15} /> : <MousePointer2 size={15} />}{active ? "退出选择" : "批量选择"}</button>}
        {enabled && <>
          <button type="button" disabled={busy} onClick={() => { setSelected(new Set(available)); setError(""); }}>全选已完成</button>
          <button type="button" disabled={busy || !selectedVideos.length} onClick={() => { setSelected(new Set()); setError(""); }}>清空选择</button>
          <span className={styles.count} role="status" aria-live="polite">已选择 {selectedVideos.length} 条视频</span>
          <select className={styles.downloadMode} aria-label="下载方式" value={downloadMode} disabled={busy} onChange={event => setDownloadMode(event.target.value as "individual" | "archive")}><option value="individual">逐个下载</option><option value="archive">打包 ZIP</option></select>
          <button type="button" className={styles.download} disabled={busy || !selectedVideos.length} onClick={() => void download()}>{busy ? <LoaderCircle size={15} className={styles.spinner} /> : <Download size={15} />}{busy ? downloadMode === "individual" ? "下载中…" : "打包中…" : `下载所选（${selectedVideos.length}）`}</button>
          {busy && downloadMode === "archive" && <button type="button" onClick={() => archiveController.current?.abort()}>取消打包</button>}
        </>}
      </div>}
      {enabled && availableVideos.length > 0 && <p className={styles.hint}>{directSelection ? "勾选视频" : "勾选要下载的视频"}<span className={styles.dragHint}>，或直接拖拽框选；按住 Shift / Ctrl / ⌘ 可追加选择，Esc 清空</span>。仅下载已完成的成片。{downloadMode === "individual" && "逐个保存为独立视频文件。"}</p>}
      {error && <p className={styles.message} role="alert">{error}</p>}
      {message && <p className={styles.message} role="status">{message}</p>}
      {children}
      {/* A transformed/animated page ancestor must never become the fixed overlay's origin. */}
      {overlayHost && createPortal(<svg ref={rectangleOverlay} className={styles.rectangle} data-video-selection-overlay="true" data-visible="false" aria-hidden="true"><rect ref={rectangleShape} /></svg>, overlayHost)}
    </section>
  </SelectionContext.Provider>;
}
