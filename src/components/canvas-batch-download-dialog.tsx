"use client";

import { Download, X } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import type { CanvasBatchMode, CanvasPreparedFile } from "@/lib/canvas-batch-download";
import styles from "./canvas-workspace.module.css";

export type CanvasBatchDownloadResult = {
  mode: CanvasBatchMode;
  count: number;
  files: CanvasPreparedFile[];
  failed: Array<{ title: string; message: string }>;
};

function DownloadLink({ file, archive }: { file: CanvasPreparedFile; archive: boolean }) {
  const bindLink = useCallback((link: HTMLAnchorElement | null) => {
    if (!link) return;
    const url = URL.createObjectURL(file.blob);
    link.href = url;
    // Give a just-started download time to take ownership when the dialog closes.
    return () => { window.setTimeout(() => URL.revokeObjectURL(url), 10_000); };
  }, [file.blob]);

  return <a ref={bindLink} download={file.name} className={styles.batchSaveLink}>
    <Download size={16} aria-hidden="true" />
    <span>{archive ? "保存 ZIP 文件" : file.name}</span>
  </a>;
}

export function CanvasBatchDownloadDialog({ result, onClose }: { result: CanvasBatchDownloadResult; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  const archive = result.mode === "archive";
  const title = archive ? result.files.length ? "压缩包已就绪" : "打包失败" : "逐个下载";
  return <dialog ref={dialogRef} className={styles.batchDownloadDialog} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2>{title}</h2><button type="button" className={styles.iconButton} onClick={onClose} aria-label="关闭下载窗口"><X size={16} /></button></header>
    {archive && result.files.length > 0 && <p>{result.files[0]!.name} · {result.count} 个素材</p>}
    {result.files.map(file => <DownloadLink key={file.name} file={file} archive={archive} />)}
    {result.failed.map((failure, index) => <p key={index}>{failure.title} 下载失败。{failure.message === "Failed to fetch" ? "请检查素材链接后重试。" : failure.message}</p>)}
  </dialog>;
}
