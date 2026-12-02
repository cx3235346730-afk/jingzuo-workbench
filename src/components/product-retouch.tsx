"use client";

/* eslint-disable @next/next/no-img-element -- 用户上传与生成结果使用动态 URL，不能交给 Next 图片优化管线。 */

import { useMemo, useRef, useState } from "react";
import { Download, Loader2, Plus, RotateCcw, Sparkles, Trash2, UploadCloud, X, ZoomIn } from "lucide-react";
import { compressImageAttachment } from "@/lib/image-compression";
import { checkRetouchResultAvailability, failRetouchItem, retouchBatchAction, retouchResultMetadata, type RetouchItem, type RetouchStatus } from "@/lib/retouch/result-state";
import type { ImageResult } from "@/server/lib/image/generate";
import {
  MAX_RETOUCH_IMAGES,
  RETOUCH_CONCURRENCY,
  RETOUCH_SOURCE_MAX_SIZE,
  RETOUCH_SOURCE_QUALITY,
  buildWhiteBackgroundRetouchRequest,
} from "@/lib/retouch/white-background";

type ImageGenerationResponse = Partial<ImageResult> & {
  error?: string;
};

type Props = {
  darkMode: boolean;
  onBack: () => void;
};

function statusLabel(status: RetouchStatus) {
  if (status === "processing") return "精修中";
  if (status === "completed") return "已完成";
  if (status === "failed") return "失败";
  return "待处理";
}

function safeDownloadName(name: string, index: number) {
  const baseName = name.replace(/\.[^.]+$/, "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim();
  return `white-background-${baseName || `image-${index + 1}`}.png`;
}

function yieldToBrowser() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

export function ProductRetouch({ darkMode, onBack }: Props) {
  const [items, setItems] = useState<RetouchItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ completed: 0, total: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [checkingIds, setCheckingIds] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const processLock = useRef(false);
  const uploadLock = useRef(false);

  const completedItems = useMemo(
    () => items.filter((item) => item.resultUrl),
    [items],
  );
  const failedCount = items.filter((item) => item.status === "failed").length;
  const remainingCount = items.filter((item) => item.status !== "completed").length;
  const allCompleted = items.length > 0 && items.every(item => item.status === "completed");
  const unreadableItems = items.filter(item => item.resultUrl && item.availabilityWarning);
  const recheckOnly = retouchBatchAction(items) === "read";

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0 || uploadLock.current || processLock.current) return;

    const imageFiles = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      setError("没有识别到可用图片，请选择 JPG、PNG、WEBP 等图片文件。");
      return;
    }

    const capacity = MAX_RETOUCH_IMAGES - items.length;
    if (capacity <= 0) {
      setError(`一次最多处理 ${MAX_RETOUCH_IMAGES} 张图片，请先删除部分图片。`);
      return;
    }

    const acceptedFiles = imageFiles.slice(0, capacity);
    uploadLock.current = true;
    setIsUploading(true);
    setUploadProgress({ completed: 0, total: acceptedFiles.length });
    setError("");
    let failedUploads = 0;

    try {
      const uploadedAt = Date.now();
      for (const [index, file] of acceptedFiles.entries()) {
        await yieldToBrowser();
        try {
          const compressed = await compressImageAttachment(file, {
            maxSize: RETOUCH_SOURCE_MAX_SIZE,
            quality: RETOUCH_SOURCE_QUALITY,
            passthroughMaxBytes: 2_500_000,
          });
          const nextItem: RetouchItem = {
            id: `retouch-source-${uploadedAt}-${index}-${Math.random().toString(16).slice(2)}`,
            dataUrl: compressed.dataUrl,
            mimeType: compressed.mimeType,
            name: compressed.name,
            status: "queued",
          };
          setItems((current) => [...current, nextItem].slice(0, MAX_RETOUCH_IMAGES));
        } catch {
          failedUploads += 1;
        } finally {
          setUploadProgress({ completed: index + 1, total: acceptedFiles.length });
        }
      }

      setProgress({ completed: 0, total: 0 });

      const skipped = imageFiles.length - acceptedFiles.length;
      if (failedUploads > 0 || skipped > 0) {
        setError([
          failedUploads > 0 ? `${failedUploads} 张图片读取失败` : "",
          skipped > 0 ? `超过上限的 ${skipped} 张未添加` : "",
        ].filter(Boolean).join("；"));
      }
    } catch {
      setError("图片读取失败，请检查文件后重试。");
    } finally {
      uploadLock.current = false;
      setIsUploading(false);
      setUploadProgress({ completed: 0, total: 0 });
    }
  }

  function removeItem(id: string) {
    if (isProcessing || isUploading) return;
    setItems((current) => current.filter((item) => item.id !== id));
    setError("");
    setProgress({ completed: 0, total: 0 });
  }

  function clearAll() {
    if (isProcessing || isUploading) return;
    setItems([]);
    setError("");
    setPreview(null);
    setProgress({ completed: 0, total: 0 });
  }

  async function requestRetouch(item: RetouchItem) {
    const response = await fetch("/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...buildWhiteBackgroundRetouchRequest(item), keepAlive: true }),
    });

    let payload: ImageGenerationResponse = {};
    try {
      payload = (await response.json()) as ImageGenerationResponse;
    } catch {
      throw new Error("图片服务返回内容不完整，请重试。");
    }

    const url = payload.imageUrls?.[0] || payload.imageUrl;
    if (!response.ok || !url) throw new Error(payload.error || "白底精修失败，请稍后重试。");
    return { resultUrl: url, ...retouchResultMetadata(payload), availabilityWarning: await checkRetouchResultAvailability(url) };
  }

  async function recheckResult(item: RetouchItem) {
    if (!item.resultUrl || checkingIds.includes(item.id)) return;
    setCheckingIds(current => [...current, item.id]);
    try {
      const availabilityWarning = await checkRetouchResultAvailability(item.resultUrl);
      setItems(current => current.map(candidate => candidate.id === item.id && candidate.resultUrl === item.resultUrl
        ? { ...candidate, availabilityWarning, loadAttempt: (candidate.loadAttempt || 0) + 1 }
        : candidate));
    } finally { setCheckingIds(current => current.filter(id => id !== item.id)); }
  }

  async function handleRetouch(forceAll = false) {
    if (items.length === 0 || processLock.current || uploadLock.current) return;
    const targets = forceAll ? items : items.filter((item) => item.status !== "completed");
    if (targets.length === 0) return;
    processLock.current = true;

    const targetIds = new Set(targets.map((item) => item.id));
    setItems((current) => current.map((item) => (
      targetIds.has(item.id)
        ? { ...item, status: "queued", error: undefined }
        : item
    )));
    setIsProcessing(true);
    setError("");
    setProgress({ completed: 0, total: targets.length });

    let nextIndex = 0;
    let failureCount = 0;
    let saveFailureCount = 0;
    const workers = Array.from(
      { length: Math.min(RETOUCH_CONCURRENCY, targets.length) },
      async () => {
        while (nextIndex < targets.length) {
          const currentIndex = nextIndex;
          nextIndex += 1;
          const item = targets[currentIndex];

          setItems((current) => current.map((candidate) => (
            candidate.id === item.id ? { ...candidate, status: "processing", error: undefined } : candidate
          )));

          try {
            const result = await requestRetouch(item);
            setItems((current) => current.map((candidate) => (
              candidate.id === item.id
                ? { ...candidate, ...result, status: "completed", error: undefined, loadAttempt: (candidate.loadAttempt || 0) + 1 }
                : candidate
            )));
            try {
              const saved = await fetch("/api/creative-records", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ records: [{ id: `retouch-${item.id}-${Date.now()}`, title: `${item.name} · 白底精修`, category: "精修", source: result.resultUrl, prompt: buildWhiteBackgroundRetouchRequest(item).prompt, status: "completed", createdAt: Date.now(), model: result.model, quality: result.dimensions, ratio: "1:1" }] }),
              });
              if (!saved.ok) saveFailureCount += 1;
              else window.dispatchEvent(new Event("studio-records-updated"));
            } catch { saveFailureCount += 1; }
          } catch (caughtError) {
            failureCount += 1;
            const message = caughtError instanceof Error ? caughtError.message : "白底精修失败，请重试。";
            setItems((current) => current.map((candidate) => (
              candidate.id === item.id
                ? failRetouchItem(candidate, message)
                : candidate
            )));
          } finally {
            setProgress((current) => ({ completed: current.completed + 1, total: targets.length }));
          }
        }
      },
    );

    try {
      await Promise.all(workers);
      setError([
        saveFailureCount > 0 ? `${saveFailureCount} 张精修结果未能保存到作品库，请先下载保存。` : "",
        failureCount > 0 ? `${failureCount} 张本次精修未完成，已有成图已保留；重试会重新提交生成。` : "",
      ].filter(Boolean).join(" "));
    } finally {
      processLock.current = false;
      setIsProcessing(false);
    }
  }

  async function downloadSingle(item: RetouchItem, index: number) {
    if (!item.resultUrl || isDownloading) return;
    setIsDownloading(true);
    setError("");
    try {
      const response = await fetch("/api/images/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrls: [item.resultUrl],
          name: safeDownloadName(item.name, index).replace(/\.png$/i, ""),
          single: true,
        }),
      });
      if (!response.ok) throw new Error("图片下载失败");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = safeDownloadName(item.name, index);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError("图片下载失败，请稍后重试。");
    } finally {
      setIsDownloading(false);
    }
  }

  async function downloadAll() {
    if (isDownloading || completedItems.length === 0) return;
    setIsDownloading(true);
    setError("");
    try {
      const response = await fetch("/api/images/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrls: completedItems.map((item) => item.resultUrl),
          name: "white-background-retouch",
        }),
      });
      if (!response.ok) throw new Error("批量下载失败");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `white-background-retouch-${completedItems.length}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError("批量下载失败，请稍后重试。");
    } finally {
      setIsDownloading(false);
    }
  }

  const theme = darkMode
    ? {
        text: "text-[#f4f4f5]",
        subtle: "text-[#adb0b8]",
        border: "border-white/10",
        hover: "hover:bg-white/[.06]",
        primary: "bg-[#c7f64a] text-[#18181b] hover:bg-[#d2ff5a]",
        panel: "border-white/10 bg-[#18191d]",
      }
    : {
        text: "text-[#18181b]",
        subtle: "text-[#62636a]",
        border: "border-[#dbdce2]",
        hover: "hover:bg-black/[.04]",
        primary: "bg-[#c7f64a] text-[#18181b] hover:bg-[#bde83f]",
        panel: "border-[#dbdce2] bg-[#ffffff]",
      };

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <header className={`flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6 ${darkMode ? "border-white/6" : "border-black/6"}`}>
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={onBack} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${theme.hover}`} aria-label="返回">
            <X className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h2 className={`truncate text-sm font-semibold ${theme.text}`}>批量白底精修</h2>
            <p className={`truncate text-[11px] ${theme.subtle}`}>正视图 · 饱满塑形 · 白底精修</p>
          </div>
        </div>
        {completedItems.length > 0 ? (
          <button
            type="button"
            onClick={() => void downloadAll()}
            disabled={isDownloading}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-50 ${theme.primary}`}
          >
            {isDownloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isDownloading ? "打包中..." : `下载全部 (${completedItems.length})`}</span>
            <span className="sm:hidden">下载</span>
          </button>
        ) : null}
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="mx-auto max-w-6xl space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              void handleUpload(event.target.files);
              event.currentTarget.value = "";
            }}
          />

          <section className={`rounded-[14px] border p-4 md:p-5 ${theme.panel}`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className={`text-base font-semibold ${theme.text}`}>上传需要精修的产品图</h3>
                <p className={`mt-1 max-w-2xl text-sm leading-6 ${theme.subtle}`}>
                  最多上传 {MAX_RETOUCH_IMAGES} 张。以正视白底、主体约占 84%–90% 为精修目标，请求 2048×2048 分辨率，结果显示实际尺寸。软体产品去除运输压皱与塌陷，恢复饱满体积，同时保持原色、款式、文字和真实配件。
                </p>
                <ul className={`mt-3 flex flex-wrap gap-2 text-[11px] font-medium ${theme.subtle}`} aria-label="默认精修标准">
                  {[
                    "正视透视校正",
                    "主体大而完整",
                    "软体饱满塑形",
                    "目标 2048×2048",
                    "#FFFFFF 纯白底",
                    "真实材质光泽",
                  ].map((standard) => (
                    <li key={standard} className={`rounded-md border px-2 py-1 ${theme.border}`}>{standard}</li>
                  ))}
                </ul>
                {isUploading ? (
                  <div className="mt-4 max-w-2xl" role="status" aria-live="polite">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className={`font-semibold ${theme.text}`}>正在逐张准备高清图片</span>
                      <span className={`tabular-nums ${theme.subtle}`}>{uploadProgress.completed}/{uploadProgress.total}</span>
                    </div>
                    <div className={`mt-2 h-1.5 overflow-hidden rounded-full ${darkMode ? "bg-white/8" : "bg-black/8"}`}>
                      <div
                        className="h-full rounded-full bg-[#c7f64a] transition-[width] duration-200"
                        style={{ width: `${uploadProgress.total > 0 ? Math.round((uploadProgress.completed / uploadProgress.total) * 100) : 0}%` }}
                      />
                    </div>
                    <p className={`mt-1.5 text-[11px] ${theme.subtle}`}>按顺序异步处理，避免多张大图同时占用页面。</p>
                  </div>
                ) : null}
              </div>
              {items.length > 0 ? (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading || isProcessing || items.length >= MAX_RETOUCH_IMAGES}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-40 ${theme.border} ${theme.hover} ${theme.text}`}
                  >
                    {isUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    {isUploading ? `读取 ${uploadProgress.completed}/${uploadProgress.total}` : "添加图片"}
                  </button>
                  <button
                    type="button"
                    onClick={clearAll}
                    disabled={isProcessing || isUploading}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-40 ${theme.hover} ${theme.subtle}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    清空
                  </button>
                </div>
              ) : null}
            </div>

            {items.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className={`mt-5 flex min-h-52 w-full flex-col items-center justify-center gap-3 rounded-[12px] border border-dashed transition disabled:opacity-50 ${darkMode ? "border-white/16 hover:border-white/28 hover:bg-white/[.03]" : "border-black/14 hover:border-black/28 hover:bg-black/[.015]"}`}
              >
                {isUploading ? <Loader2 className={`h-9 w-9 animate-spin ${theme.subtle}`} /> : <UploadCloud className={`h-9 w-9 ${theme.subtle}`} />}
                <span className={`text-sm font-semibold ${theme.text}`}>{isUploading ? `正在准备图片 ${uploadProgress.completed}/${uploadProgress.total}` : "点击选择多张产品图"}</span>
                <span className={`text-xs ${theme.subtle}`}>{isUploading ? "逐张读取并保留高清细节，页面可继续响应" : "支持 JPG、PNG、WEBP，可一次多选"}</span>
              </button>
            ) : (
              <div className="mt-5 grid gap-3 lg:grid-cols-2">
                {items.map((item, index) => (
                  <article key={item.id} className={`min-w-0 overflow-hidden rounded-[12px] border ${theme.border}`}>
                    <div className="flex min-w-0 items-center justify-between gap-3 border-b px-3 py-2.5 dark:border-white/8">
                      <div className="min-w-0">
                        <p className={`truncate text-xs font-semibold ${theme.text}`}>{index + 1}. {item.name}</p>
                        <p className={`mt-0.5 text-[11px] ${theme.subtle}`}>{item.resultUrl ? `${item.dimensions ? `实际 ${item.dimensions}` : "实际尺寸待核对"}${item.model ? ` · ${item.model}` : ""}` : "精修目标：正视 · 完整主体 · 2048×2048 · 白底"}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                          item.status === "completed"
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : item.status === "failed"
                              ? "bg-red-500/12 text-red-700 dark:text-red-300"
                              : item.status === "processing"
                                ? "bg-[#c7f64a]/12 text-[#6e861d] dark:text-[#dff79f]"
                                : darkMode ? "bg-white/[.07] text-white/60" : "bg-black/[.05] text-[#6a6b71]"
                        }`}>{statusLabel(item.status)}</span>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          disabled={isProcessing || isUploading}
                          className={`flex h-7 w-7 items-center justify-center rounded-md transition disabled:opacity-30 ${theme.hover} ${theme.subtle}`}
                          aria-label={`删除 ${item.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2">
                      <figure className={`relative aspect-square overflow-hidden border-r ${theme.border} ${darkMode ? "bg-black/15" : "bg-[#f5f5f6]"}`}>
                        <img src={item.dataUrl} alt={`${item.name} 原图`} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                        <figcaption className="absolute bottom-2 left-2 rounded-md bg-black/58 px-2 py-1 text-[10px] font-semibold text-white">原图</figcaption>
                      </figure>
                      <div className="relative aspect-square overflow-hidden bg-white">
                        {item.resultUrl ? (
                          <>
                            <img key={item.loadAttempt || 0} src={item.resultUrl} alt={`${item.name} 白底精修结果`} loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setItems(current => current.map(candidate => candidate.id === item.id ? { ...candidate, availabilityWarning: "图片暂时读取失败，成图地址已保留。重新读取不会重新生成。" } : candidate))} />
                            <span className="absolute bottom-2 left-2 rounded-md bg-[#c7f64a] px-2 py-1 text-[10px] font-semibold text-[#18181b]">{item.dimensions || "白底精修成图"}</span>
                            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/0 opacity-0 transition hover:bg-black/25 hover:opacity-100 focus-within:bg-black/25 focus-within:opacity-100">
                              <button
                                type="button"
                                onClick={() => setPreview({ url: item.resultUrl!, name: item.name })}
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-[#1d1d1f]"
                                aria-label={`放大 ${item.name} 精修结果`}
                              >
                                <ZoomIn className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void downloadSingle(item, index)}
                                disabled={isDownloading}
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/92 text-[#1d1d1f]"
                                aria-label={`下载 ${item.name} 精修结果`}
                              >
                                <Download className="h-4 w-4" />
                              </button>
                            </div>
                          </>
                        ) : item.status === "processing" ? (
                          <div className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-[#62636a]">
                            <Loader2 className="h-7 w-7 animate-spin" />
                            <span className="text-xs font-semibold">正在精修白底主图</span>
                          </div>
                        ) : item.status === "failed" ? (
                          <div className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-[#b4232c]">
                            <X className="h-6 w-6" />
                            <span className="line-clamp-3 text-xs leading-5">{item.error || "精修失败，请重试。"}</span>
                          </div>
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-[#8a8b91]">
                            <Sparkles className="h-6 w-6" />
                            <span className="text-xs font-medium">等待白底精修</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {(item.error || item.resolutionNotice || item.availabilityWarning) && <div className={`space-y-1.5 border-t px-3 py-2.5 text-xs leading-5 ${theme.border} ${theme.text}`} role="status">
                      {item.error && <p>{item.error}</p>}
                      {item.resolutionNotice && <p>{item.resolutionNotice}</p>}
                      {item.availabilityWarning && <div><p>{item.availabilityWarning}</p><button type="button" className={`mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 font-semibold disabled:opacity-50 ${theme.border} ${theme.hover}`} disabled={checkingIds.includes(item.id)} onClick={() => void recheckResult(item)}>{checkingIds.includes(item.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}重新读取图片</button></div>}
                    </div>}
                  </article>
                ))}
              </div>
            )}
          </section>

          {items.length > 0 ? (
            <section className={`rounded-[14px] border p-4 ${theme.panel}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className={`text-sm font-semibold ${theme.text}`}>
                    已有成图 {completedItems.length}/{items.length} 张
                  </p>
                  <p className={`mt-1 text-xs leading-5 ${theme.subtle}`}>
                    同时处理最多 {RETOUCH_CONCURRENCY} 张；单张失败不会中断其余任务。重做期间保留上一版成图，结果可随时预览、下载；请核对包装文字、颜色和实际尺寸。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { if (recheckOnly) void Promise.all(unreadableItems.map(recheckResult)); else void handleRetouch(allCompleted); }}
                  disabled={isProcessing || isUploading || checkingIds.length > 0}
                  className={`inline-flex h-11 min-w-48 items-center justify-center gap-2 rounded-[12px] px-5 text-sm font-semibold transition disabled:opacity-50 ${theme.primary}`}
                >
                  {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {isProcessing
                    ? `精修中 ${progress.completed}/${progress.total}`
                    : checkingIds.length > 0
                      ? "正在重新读取图片…"
                    : recheckOnly
                      ? `重新读取图片 (${unreadableItems.length})`
                    : allCompleted
                      ? `重新精修全部 (${items.length})`
                      : failedCount > 0 && remainingCount === failedCount
                        ? `重试失败图片 (${failedCount})`
                        : `开始批量白底精修 (${remainingCount})`}
                </button>
              </div>
              {isProcessing ? (
                <div className="mt-4" role="status" aria-live="polite">
                  <div className={`h-1.5 overflow-hidden rounded-full ${darkMode ? "bg-white/8" : "bg-black/8"}`}>
                    <div
                      className="h-full rounded-full bg-[#c7f64a] transition-[width] duration-300"
                      style={{ width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%` }}
                    />
                  </div>
                  <p className={`mt-2 text-xs ${theme.subtle}`}>已完成 {progress.completed} 张，共 {progress.total} 张</p>
                </div>
              ) : null}
            </section>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-[10px] bg-[#d9363e]/10 px-3 py-2 text-sm leading-6 text-[#d9363e]">{error}</p>
          ) : null}
        </div>
      </div>

      {preview ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm" onClick={() => setPreview(null)}>
          <img src={preview.url} alt={`${preview.name} 白底精修预览`} className="max-h-[90vh] max-w-[90vw] rounded-lg bg-white object-contain" />
          <button type="button" onClick={() => setPreview(null)} className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30" aria-label="关闭预览">
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
