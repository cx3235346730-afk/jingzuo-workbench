"use client";

import { Film, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getStudioRecordCover, type StudioRecord } from "@/lib/studio/library";
import { canvasVideoMimeType, type CanvasVideoReference } from "@/lib/canvas-video-reference";
import styles from "./canvas-video-library.module.css";

export function CanvasVideoLibrary({ canvasVideos, onSelect, onClose }: {
  canvasVideos: CanvasVideoReference[];
  onSelect: (video: CanvasVideoReference) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [records, setRecords] = useState<StudioRecord[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    const controller = new AbortController();
    fetch("/api/studio/records", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("无法读取作品记录");
        const body = await response.json() as { records?: StudioRecord[] };
        setRecords(Array.isArray(body.records) ? body.records : []);
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "无法读取作品记录"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => { controller.abort(); };
  }, []);

  const videos = useMemo(() => {
    const unique = new Map<string, CanvasVideoReference>();
    for (const item of canvasVideos) if (item.source) unique.set(item.source, item);
    for (const record of records) {
      const source = getStudioRecordCover(record).videoSource;
      if (source && !unique.has(source)) unique.set(source, { name: record.title, source, mimeType: canvasVideoMimeType(source) });
    }
    const search = query.trim().toLocaleLowerCase();
    return [...unique.values()].filter(video => video.name.toLocaleLowerCase().includes(search));
  }, [canvasVideos, query, records]);

  return <dialog ref={dialog} className={styles.dialog} aria-label="选择参考视频" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header><div><strong>选择参考视频</strong><span>来自当前画布和已完成的作品记录</span></div><button type="button" aria-label="关闭视频素材库" onClick={onClose}><X size={18} /></button></header>
    <label className={styles.search}><Search size={16} /><input type="search" aria-label="搜索视频素材" placeholder="搜索视频名称" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {loading && <p className={styles.message} role="status">正在读取视频素材…</p>}
    {error && <p className={styles.message} role="alert">{error}，仍可选择当前画布中的视频。</p>}
    <div className={styles.list} role="list" aria-label="视频素材">
      {videos.slice(0, 100).map(video => <div role="listitem" key={video.source}><button type="button" onClick={() => onSelect(video)}><span className={styles.icon}><Film size={18} /></span><span>{video.name}</span><span>选择</span></button></div>)}
    </div>
    {!loading && !videos.length && <p className={styles.message}>{query ? "没有找到匹配的视频。" : "暂无可用视频，可以先上传本地视频。"}</p>}
    {videos.length > 100 && <p className={styles.message}>显示前 100 个结果，可输入名称查找更多。</p>}
  </dialog>;
}
