"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Check, LoaderCircle, Maximize2, RotateCcw, Video, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import type { WorkbenchVideo } from "@/lib/workbench-creation";
import { GeneratedVideo } from "./generated-video";
import { getVideoGenerationModelLabel } from "./video-generation-model";
import { VideoSelectionTarget } from "./video-selection-area";
import { getVideoGenerationLabel } from "@/lib/video/generation-status";
import styles from "./workbench-video-batch-result.module.css";

type VideoActions = {
  updatingId: string | null;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
};

function BatchVideoPlaceholder({ video }: { video: WorkbenchVideo }) {
  return <div className={styles.placeholder} role="status">
    {video.status === "submitted" ? <LoaderCircle size={24} className={styles.spinner} aria-hidden="true" /> : <Video size={24} aria-hidden="true" />}
    <span>{video.status === "completed" ? "视频暂不可播放" : getVideoGenerationLabel(video)}</span>
  </div>;
}

/** Only mounted inside the enlarged view; never repeats metadata in the grid. */
export function WorkbenchBatchVideoDetails({ video, updatingId, onCancel, onRetry }: VideoActions & { video: WorkbenchVideo }) {
  const settings = [["生成模型", getVideoGenerationModelLabel(video.model)], ["时长", video.duration], ["比例", video.ratio], ["清晰度", video.quality]].filter(([, value]) => Boolean(value));
  return <div className={styles.detailBody}>
    <div className={styles.previewMedia}>
      {video.status === "completed" && video.videoUrl
        ? <GeneratedVideo className={styles.previewVideo} src={video.videoUrl} controls playsInline preload="metadata" exclusivePreview aria-label="放大视频播放" />
        : <BatchVideoPlaceholder video={video} />}
    </div>
    <div className={styles.information}>
      <p className={styles.detailStatus} role="status">{video.status === "submitted" && <LoaderCircle size={15} className={styles.spinner} aria-hidden="true" />}{video.status === "completed" && <Check size={15} aria-hidden="true" />}{getVideoGenerationLabel(video)}</p>
      <dl className={styles.settings}>{settings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {video.prompt && <section className={styles.prompt}><h3>视频提示词</h3><p>{video.prompt}</p></section>}
      {video.error && <p className={styles.error} role="alert">{video.error}</p>}
      <div className={styles.actions}>
        {video.status === "submitted" && <button type="button" disabled={updatingId !== null} onClick={() => onCancel(video.id)}>{updatingId === video.id ? "正在取消…" : "取消生成"}</button>}
        {video.status === "failed" && <button type="button" disabled={updatingId !== null} onClick={() => onRetry(video.id)}>{updatingId === video.id ? <LoaderCircle size={14} className={styles.spinner} aria-hidden="true" /> : <RotateCcw size={14} aria-hidden="true" />}{updatingId === video.id ? "正在重试…" : "重试这条视频"}</button>}
        {video.status === "completed" && video.videoUrl && <a href={`/api/videos/download?id=${encodeURIComponent(video.id)}`}>下载视频</a>}
      </div>
    </div>
  </div>;
}

export function WorkbenchVideoBatchResult({ videos, updatingId, onCancel, onRetry, container }: VideoActions & {
  videos: WorkbenchVideo[];
  container: RefObject<HTMLElement | null>;
}) {
  const id = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = videos.find(video => video.id === selectedId);
  const completed = videos.filter(video => video.status === "completed").length;
  const pending = videos.filter(video => video.status === "submitted").length;
  return <div className={styles.batch}>
    <p className={styles.progress} role="status">已完成 {completed} / {videos.length} 条{pending > 0 && <span> · {pending} 条生成中，可继续创作</span>}</p>
    {!videos.length && <p className={styles.description}>本批暂无视频，生成后会在这里显示。</p>}
    <Dialog.Root open={Boolean(selected)} triggerId={selected ? `${id}-${selected.id}` : null} onOpenChange={open => { if (!open) setSelectedId(null); }}>
      <ol className={styles.grid} aria-label="本批视频生成结果">
        {videos.map((video, index) => <VideoSelectionTarget key={video.id} as="li" className={styles.tile} ids={video.status === "completed" && video.videoUrl ? [video.id] : []} label={`选择视频：${video.title || `视频 ${index + 1}`}`}>
          <div className={styles.media}>
            {video.status === "completed" && video.videoUrl
              ? <GeneratedVideo className={styles.thumbnailVideo} src={video.videoUrl} controls playsInline preload="metadata" aria-label={`视频 ${index + 1} 直接播放`} />
              : <BatchVideoPlaceholder video={video} />}
          </div>
          <Dialog.Trigger id={`${id}-${video.id}`} type="button" className={styles.expand} aria-haspopup="dialog" aria-label={`放大查看视频 ${index + 1} 及生成信息`} onClick={() => setSelectedId(video.id)}><Maximize2 size={15} aria-hidden="true" /><span>放大查看</span></Dialog.Trigger>
        </VideoSelectionTarget>)}
      </ol>
      <Dialog.Portal container={container} className={styles.portal}>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup} initialFocus={closeButton}>
          <div className={styles.heading}>
            <Dialog.Title className={styles.title}>{selected?.title || `视频 ${videos.findIndex(video => video.id === selectedId) + 1}`}</Dialog.Title>
            <Dialog.Close ref={closeButton} type="button" className={styles.close} aria-label="关闭视频放大查看"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <Dialog.Description className={styles.description}>放大播放与视频生成信息</Dialog.Description>
          {selected && <WorkbenchBatchVideoDetails key={selected.id} video={selected} updatingId={updatingId} onCancel={onCancel} onRetry={onRetry} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
