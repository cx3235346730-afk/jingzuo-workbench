"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Download, ImageIcon, LoaderCircle, Plus, RotateCcw, Sparkles, UploadCloud, X, ZoomIn } from "lucide-react";
import { compressImageAttachment } from "@/lib/image-compression";
import { createClientId } from "@/lib/client-id";
import { getResponseDownloadFilename, saveBlobAsDownload } from "@/lib/video/browser-download";
import { runImageBatch } from "@/lib/studio/image-batch";
import type { ImageRequest } from "@/server/lib/image/generate";

type ProductImage = { id: string; dataUrl: string; name: string; mimeType: string };
type ImageJob = { id: string; title: string; prompt: string; request: ImageRequest; status: "queued" | "running" | "completed" | "failed"; url?: string; error?: string; saved?: boolean };
const angles = ["核心主视觉", "真实使用场景", "材质细节特写", "核心卖点展示", "尺寸与结构", "品质与工艺", "适用人群", "生活方式", "礼赠场景", "品牌收束"];

export function EcommerceMainImageGenerator({ darkMode, onBack }: { darkMode: boolean; onBack: () => void }) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [note, setNote] = useState("");
  const [platform, setPlatform] = useState("Amazon");
  const [language, setLanguage] = useState("西班牙语（墨西哥）");
  const [aspect, setAspect] = useState<NonNullable<ImageRequest["aspect"]>>("square");
  const [count, setCount] = useState(4);
  const [quality, setQuality] = useState<NonNullable<ImageRequest["sizePreset"]>>("2k");
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<ImageJob | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef(false);
  const uploadingRef = useRef(false);
  const downloadLock = useRef(false);
  const completed = jobs.filter(job => job.status === "completed");
  const failed = jobs.filter(job => job.status === "failed");
  const resolved = completed.length + failed.length;

  useEffect(() => { if (preview) dialog.current?.showModal(); else dialog.current?.close(); }, [preview]);
  async function upload(files: FileList | null) {
    if (!files?.length || running.current || uploadingRef.current) return;
    uploadingRef.current = true; setUploading(true); setMessage("");
    const candidates = Array.from(files).filter(file => /image\/(png|jpeg|webp)/.test(file.type)).slice(0, 10 - images.length);
    if (!candidates.length) { setMessage(images.length >= 10 ? "最多上传 10 张产品图，请先移除部分图片。" : "请选择 JPG、PNG 或 WEBP 图片。"); setUploading(false); uploadingRef.current = false; return; }
    try {
      const selected = await Promise.allSettled(candidates.map(async file => {
        if (file.size > 25 * 1024 * 1024) throw new Error("单张图片不能超过 25 MB");
        const compressed = await compressImageAttachment(file);
        return { id: createClientId(), dataUrl: compressed.dataUrl, name: compressed.name, mimeType: compressed.dataUrl.match(/^data:([^;]+);/)?.[1] || "image/jpeg" };
      }));
      const accepted = selected.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
      setImages(current => [...current, ...accepted].slice(0, 10));
      if (accepted.length !== candidates.length) setMessage(`${candidates.length - accepted.length} 张图片未能读取，请检查格式和大小后重试。`);
    } finally { setUploading(false); uploadingRef.current = false; if (input.current) input.current.value = ""; }
  }
  async function save(job: ImageJob, url: string) {
    const response = await fetch("/api/creative-records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ records: [{ id: job.id, title: job.title, category: "主图", source: url, prompt: job.prompt, status: "completed", createdAt: Date.now() }] }) });
    if (!response.ok) throw new Error("作品已生成，但保存到资料库失败。请点击重新保存。");
    setJobs(current => current.map(item => item.id === job.id ? { ...item, saved: true } : item));
    window.dispatchEvent(new Event("studio-records-updated"));
  }
  async function generate(retry = false) {
    if (running.current || uploadingRef.current || !images.length) return;
    running.current = true; setBusy(true); setMessage("");
    const requests: ImageJob[] = retry ? failed.map(job => ({ ...job, status: "queued", error: undefined })) : Array.from({ length: count }, (_, index) => {
      const prompt = [`跨境电商商品视觉，第 ${index + 1}/${count} 张：${angles[index]}`, `目标平台：${platform}；输出画幅：${aspect}；文案语言：${language}。`, "以上传的真实产品为唯一产品依据，保留外形、标识、包装和配色，不虚构功能、参数、认证或销量。保持整套的字体、光线与品牌色调一致。每张采用不同构图与视觉重点，清晰表达产品。只输出一张完整单图，不要九宫格或拼贴。", note.trim() ? `补充要求：${note.trim()}` : "风格：简洁、高级，真实材质与柔和光线，留白充分。"].join("\n\n");
      return { id: createClientId(), title: `${images[0].name.replace(/\.[^.]+$/, "")} · ${angles[index]}`, prompt, status: "queued" as const, request: { prompt, count: 1, sizePreset: quality, aspect, requireReference: true, referenceImages: images.map(image => ({ name: image.name, dataUrl: image.dataUrl, mimeType: image.mimeType })) } };
    });
    setJobs(current => retry ? current.map(job => requests.find(request => request.id === job.id) || job) : requests);
    try {
      await runImageBatch(requests, async job => {
        setJobs(current => current.map(item => item.id === job.id ? { ...item, status: "running" } : item));
        try {
          const response = await fetch("/api/image", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(job.request) });
          const result = await response.json();
          const url = result.imageUrls?.[0] || result.imageUrl;
          if (!response.ok || !url) throw new Error(result.error || "图片生成失败，请重试。");
          setJobs(current => current.map(item => item.id === job.id ? { ...item, status: "completed", url } : item));
          try { await save(job, url); } catch (error) { setMessage(error instanceof Error ? error.message : "作品保存失败，请重试保存。"); }
        } catch (error) { setJobs(current => current.map(item => item.id === job.id ? { ...item, status: "failed", error: error instanceof Error ? error.message : "生成失败" } : item)); }
      }, 3);
    } finally { running.current = false; setBusy(false); }
  }
  async function download(items: ImageJob[], single = false) {
    if (downloadLock.current || !items.length) return;
    downloadLock.current = true; setDownloading(true); setMessage("");
    try {
      const response = await fetch("/api/images/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageUrls: items.map(item => item.url), name: single ? items[0].title : "内部工作台-商品主图", single }) });
      if (!response.ok || response.headers.get("Content-Type")?.includes("application/json")) { const data = await response.json().catch(() => ({})); throw new Error(data.error || "下载失败，请稍后重试。"); }
      const blob = await response.blob();
      if (!blob.size) throw new Error("下载文件为空，请重试。");
      saveBlobAsDownload(blob, getResponseDownloadFilename(response, single ? "主图.png" : "主图.zip"));
    } catch (error) { setMessage(error instanceof Error ? error.message : "下载失败"); }
    finally { downloadLock.current = false; setDownloading(false); }
  }

  return <div className="studio-generator" data-theme={darkMode ? "dark" : "light"}>
    <section className="studio-generator-config">
      <div className="studio-generator-label"><span>01</span><h2>上传产品</h2><button className="studio-text-button" onClick={onBack}><ArrowLeft size={14} />返回</button></div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={event => void upload(event.target.files)} />
      <button className={`studio-upload-zone ${dragging ? "is-dragging" : ""}`} disabled={busy || uploading} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files); }} onClick={() => input.current?.click()}><span>{uploading ? <LoaderCircle className="animate-spin" size={25} /> : <UploadCloud size={25} />}</span><strong>{uploading ? "正在准备图片…" : "拖入产品图，或点击上传"}</strong><small>JPG、PNG、WEBP · 单张最多 25 MB</small><small>建议上传正面、背面与材质细节</small></button>
      {images.length > 0 && <div className="studio-upload-thumbs">{images.map(image => <div key={image.id}><img src={image.dataUrl} alt={image.name} /><button disabled={busy || uploading} aria-label={`移除${image.name}`} onClick={() => setImages(current => current.filter(item => item.id !== image.id))}><X size={13} /></button></div>)}{images.length < 10 && <button disabled={busy || uploading} onClick={() => input.current?.click()} aria-label="添加产品图片"><Plus size={20} /></button>}</div>}
      <div className="studio-generator-label"><span>02</span><h2>设定输出</h2></div>
      <fieldset disabled={busy} className="studio-generator-fields"><label>目标平台<select value={platform} onChange={event => setPlatform(event.target.value)}>{["Amazon", "TikTok Shop", "Mercado Libre", "Temu", "Shopify", "Shopee"].map(item => <option key={item}>{item}</option>)}</select></label><label>文案语言<select value={language} onChange={event => setLanguage(event.target.value)}>{["西班牙语（墨西哥）", "英语", "葡萄牙语（巴西）", "中文", "不添加文案"].map(item => <option key={item}>{item}</option>)}</select></label><label>图片比例<select value={aspect} onChange={event => setAspect(event.target.value as NonNullable<ImageRequest["aspect"]>)}>{["1:1", "4:5", "3:4", "9:16", "16:9"].map(item => <option key={item}>{item}</option>)}</select></label><label>输出清晰度<select value={quality} onChange={event => setQuality(event.target.value as NonNullable<ImageRequest["sizePreset"]>)}><option value="1k">1K · 快速预览</option><option value="2k">2K · 标准创作</option><option value="4k">4K · 高清输出</option></select></label><label className="studio-count-label">生成数量<span className="studio-count-options">{[1, 4, 6, 10].map(value => <button type="button" key={value} aria-pressed={count === value} className={count === value ? "selected" : ""} onClick={() => setCount(value)}>{value} 张</button>)}</span></label></fieldset>
      <div className="studio-generator-label"><span>03</span><h2>补充创作要求</h2><small>选填</small></div><textarea aria-label="补充创作要求" disabled={busy} value={note} onChange={event => setNote(event.target.value)} placeholder="描述产品卖点、目标人群或喜欢的风格。例如：暖白背景，自然光，突出磨砂材质…" rows={4} />
      <button className="studio-button primary studio-generate-button" disabled={busy || uploading || !images.length} onClick={() => void generate()}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}{busy ? `正在创作 ${resolved}/${jobs.length}` : `生成 ${count} 张商品图`}<ArrowUpRight size={16} /></button><p className="studio-generator-hint">生成后自动保存到作品资料库</p>
      {message && <div className="studio-inline-message" role="status">{message}</div>}
    </section>
    <section className="studio-generator-results"><div className="studio-results-heading"><div><h2>创作预览</h2><span>{jobs.length ? `${completed.length} 张已完成${busy ? " · 正在继续创作" : ""}` : "你的好设计，即将在这里出现"}</span></div>{completed.length > 0 && <button className="studio-button secondary" disabled={downloading} onClick={() => void download(completed)}><Download size={16} />{downloading ? "准备下载…" : "打包下载"}</button>}</div>
      {busy && <progress className="studio-batch-progress" max={jobs.length} value={resolved} aria-label="图片生成进度" />}
      {!jobs.length ? <div className="studio-generator-empty"><div><ImageIcon size={41} strokeWidth={1} /></div><h3>每一张图，都为你的产品而作</h3><p>上传产品图片，选择平台与画幅，<br />让不同的视觉角度讲述同一个好产品。</p><span>真实产品 · 统一风格 · 独立构图</span></div> : <div className="studio-job-grid">{jobs.map(job => <article className={`studio-job-card status-${job.status}`} key={job.id}><div className="studio-job-image">{job.url ? <><img src={job.url} alt={job.title} /><button onClick={() => setPreview(job)} aria-label={`预览${job.title}`}><ZoomIn size={18} /></button></> : job.status === "failed" ? <div className="studio-job-status"><RotateCcw size={24} /><strong>这张未能完成</strong><p>{job.error}</p></div> : <div className="studio-job-status">{job.status === "running" ? <LoaderCircle className="animate-spin" size={27} /> : <ImageIcon size={27} />}<span>{job.status === "running" ? "正在创作…" : "排队中"}</span></div>}</div><div className="studio-job-caption"><strong>{job.title}</strong>{job.url && <div><span>{job.saved ? <><Check size={12} />已保存</> : <button onClick={() => void save(job, job.url!).catch(error => setMessage(error.message))}>重新保存到资料库</button>}</span><button disabled={downloading} onClick={() => void download([job], true)} aria-label={`下载${job.title}`}><Download size={16} /></button></div>}</div></article>)}</div>}
      {failed.length > 0 && !busy && <div className="studio-retry-bar"><p>{failed.length} 张生成失败，已完成的作品已保留。</p><button className="studio-button secondary" onClick={() => void generate(true)}><RotateCcw size={15} />仅重试失败的 {failed.length} 张</button></div>}
    </section>
    <dialog ref={dialog} className="studio-dialog" aria-label="生成图片预览" onCancel={() => setPreview(null)} onClick={event => { if (event.target === event.currentTarget) setPreview(null); }}><div className="studio-dialog-inner"><button className="studio-icon studio-dialog-close" aria-label="关闭预览" onClick={() => setPreview(null)}><X size={20} /></button>{preview && <><h2>{preview.title}</h2><div className="studio-preview"><img src={preview.url} alt={preview.title} /></div><button className="studio-button primary" disabled={downloading} onClick={() => void download([preview], true)}><Download size={16} />{downloading ? "下载中…" : "下载图片"}</button>{message && <p role="status">{message}</p>}</>}</div></dialog>
  </div>;
}
