"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { ImageIcon, LoaderCircle, Play, Video } from "lucide-react";
import { getStudioRecordCover, getStudioVideoCoverTime, type StudioRecord } from "@/lib/studio/library";
import styles from "./studio-record-cover.module.css";

export function StudioRecordCover({ record }: { record: StudioRecord }) {
  const media = getStudioRecordCover(record);
  // Remount only the media state when a pending record receives its final URL.
  return <RecordCoverMedia key={`${media.videoSource}:${media.imageSource}:${record.status}`} record={record} media={media} />;
}

function RecordCoverMedia({ record, media }: { record: StudioRecord; media: ReturnType<typeof getStudioRecordCover> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const poster = record.posterUrl && !imageFailed;
  const showVideo = Boolean(media.videoSource && !poster && !videoFailed);
  const showImage = Boolean(media.imageSource && !imageFailed && !showVideo);
  const pending = record.status === "submitted";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "160px" });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return <div ref={containerRef} className={`studio-record-image ${styles.cover}`}>
    {showVideo && <video
      src={visible ? media.videoSource : undefined}
      aria-label={`${record.title}的视频封面`}
      className={`${styles.media} ${frameReady ? styles.ready : styles.loading}`}
      muted playsInline preload={visible ? "metadata" : "none"} tabIndex={-1} disablePictureInPicture
      onLoadedMetadata={event => {
        const video = event.currentTarget;
        const time = getStudioVideoCoverTime(video.duration);
        if (time > 0) video.currentTime = time;
      }}
      onLoadedData={() => setFrameReady(true)}
      onSeeked={() => setFrameReady(true)}
      onError={() => setVideoFailed(true)}
    />}
    {showImage && <img className={styles.media} src={media.imageSource} alt={`${record.title}的封面`} loading="lazy" decoding="async" onError={() => setImageFailed(true)} />}
    {!showImage && (!showVideo || !frameReady) && <span className={styles.placeholder}>
      {pending || showVideo ? <LoaderCircle size={24} className={styles.spinner} /> : media.video ? <Video size={28} /> : <ImageIcon size={28} />}
      <span data-record-detail>{showVideo ? "封面加载中" : media.message}</span>
    </span>}
    {media.video && (showImage || (showVideo && frameReady)) && <span className={styles.videoBadge} data-record-detail aria-hidden="true"><Play size={13} fill="currentColor" />{record.duration || "视频"}</span>}
    {pending && showImage && <span className={styles.statusBadge} data-record-detail>生成中</span>}
  </div>;
}
