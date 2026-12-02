"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Check, Download, ImageIcon, LoaderCircle, RotateCcw, Sparkles, UploadCloud, X, ZoomIn } from "lucide-react";
import { compressImageAttachment } from "@/lib/image-compression";
import { createClientId } from "@/lib/client-id";
import { getResponseDownloadFilename, saveBlobAsDownload } from "@/lib/video/browser-download";
import { buildProductStoryPrompt, isConversionReady, normalizeProductStoryReview, productStoryAnalysisSchema, productStoryReviewSchema, validateConversionReadiness, type ProductStoryAnalysis, type ProductStoryRequest, type ProductStoryReview, type ProductStorySlide } from "@/lib/studio/product-story";
import { layoutFamilyLabels, selectStoryStyleReference, summarizeVisualScores, visualScoreLabels } from "@/lib/studio/conversion-design";
import { readStoryDraft, writeStoryDraft } from "@/lib/studio/story-draft";
import { useStudioLaunchDraft, type StudioLaunchDraft } from "./use-studio-launch-draft";
import { changeStoryDeliveryTarget, createStoryReviewContext, getApprovedStoryStyle, getStoryDeliveryReview, parseStoryDraft, parseStoryImport, preserveFailedStoryJob, storyAnalysisKey, storyResolution, type StoryJob as Job, type StoryProductImage as ProductImage } from "@/lib/studio/story-job";
import { imageReviewLabels } from "@/lib/studio/image-review";
import type { ImageResult } from "@/server/lib/image/generate";
import { storyImageSizes as sizes } from "@/lib/studio/story-image-size";

type Settings = Omit<ProductStoryRequest, "productImages">;
const defaults: Settings = { platform: "Amazon", language: "西班牙语（墨西哥）", aspect: "1:1", count: 10, requirement: "", firstImageMode: "design" };
const framing = { full: "完整主视觉", detail: "局部与细节", "in-use": "真实使用情景", packaging: "包装与配件" };
async function post<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(typeof result.error === "string" ? result.error : "请求未完成，请重试。");
  return result as T;
}

function VisualWorldOverview({ world }: { world: NonNullable<ProductStoryAnalysis["visualWorld"]> }) {
  const themes = [
    { title: "品类情绪", value: world.emotionalGoal },
    { title: "视觉母题", value: world.visualMotif },
    { title: "字体性格", value: world.typography.personality },
    { title: "色彩逻辑", value: world.colorLogic },
    { title: "空间关系", value: world.spatialLogic },
    { title: "表达与克制", value: world.energyControl },
  ];
  return <section className="story-visual-world" aria-label="品类转化视觉设计">
    <div className="story-visual-heading"><span className="studio-eyebrow">CONVERSION VISUAL DESIGN</span><h3>这个产品，应该让人感受到什么</h3><p>{world.artDirection}</p></div>
    <div className="story-world-grid">{themes.map((theme, index) => <section className="story-world-card" key={theme.title}><span>{String(index + 1).padStart(2, "0")}</span><h4>{theme.title}</h4><p>{theme.value}</p></section>)}</div>
    <details><summary>整套统一规则与表达边界</summary><p><strong>主标题：</strong>{world.typography.headlineTreatment}</p><p><strong>正文：</strong>{world.typography.bodyTreatment}</p><p><strong>字体避免：</strong>{world.typography.avoid.join("；")}</p><p><strong>统一规则：</strong>{world.consistencyRules.join("；")}</p><p><strong>不使用：</strong>{world.exclusions.join("；")}</p></details>
  </section>;
}

function SlideConversionDesign({ design }: { design: NonNullable<ProductStorySlide["conversionDesign"]> }) {
  const evidenceFormats = { "detail-crop": "局部放大", interaction: "真实互动", sequence: "连续步骤", comparison: "有据对比", material: "材质证据", annotation: "结构标注", scale: "尺度关系", contents: "实物清单" };
  return <section className="story-conversion-plan" aria-label="本张转化视觉设计">
    <div className="story-conversion-label"><span>{layoutFamilyLabels[design.layoutFamily]}</span><strong>本张视觉导演单</strong></div>
    <h4>先唤起什么感受</h4><p>{design.emotionalIntent}</p>
    <h4>第一眼的视觉重点</h4><p>{design.visualHook}</p>
    <h4>产品如何融入画面</h4><p>{design.subjectAction}</p><p>{design.worldInteraction}</p>
    {design.visualExecution && <details><summary>本张镜头、光线与背景</summary><p><strong>光线：</strong>{design.visualExecution.lighting}</p><p><strong>机位：</strong>{design.visualExecution.camera}</p><p><strong>尺度与裁切：</strong>{design.visualExecution.subjectScale}</p><p><strong>背景：</strong>{design.visualExecution.background}</p><p>{design.visualExecution.styleReference === "finish-only" ? "本张按文字延续完成度，只使用商品原图，避免样张背景和色温干扰。" : "本张延续样张设计语言，具体光线与构图以本页方案为准。"}</p></details>}
    <h4>把卖点做成可见的证据</h4>
    {design.evidenceModules.length ? <div className="story-evidence-modules">{design.evidenceModules.map((module, index) => <section key={index}><div><strong>{evidenceFormats[module.format]}</strong><small>依据原图 {module.sourceImageIndexes.join("、")}</small></div><p>{module.visual}</p><p className="story-evidence-boundary">只表达：{module.claimBoundary}</p></section>)}</div> : <p>本张不额外叠加证据模块，保持主视觉与产品识别清晰。</p>}
    <h4>视线如何走过画面</h4><p className="story-viewing-journey">{design.viewingJourney}</p><p>{design.textHierarchy}</p>
    <div className="story-attention"><h4>注意力分配</h4><dl><div><dt>吸引</dt><dd>{design.visualWeight.attraction}%</dd></div><div><dt>证据</dt><dd>{design.visualWeight.evidence}%</dd></div><div><dt>文字</dt><dd>{design.visualWeight.copy}%</dd></div></dl><small>70 / 20 / 10 是设计参考；以上为本张分配，不代表实测注视率或固定画面面积。</small></div>
    <details><summary>本张独立版式与事实边界</summary><p>{design.compositionSignature}</p><p>{design.claimBoundary}</p></details>
  </section>;
}

function VisualReviewScores({ scores }: { scores: ProductStoryReview["visualScores"] }) {
  const summary = summarizeVisualScores(scores);
  if (!scores || !summary.ready) return <p className="studio-inline-message">本次审稿尚无完整六维视觉评分，不表示转化视觉质量已通过；可重新验收。</p>;
  return <section className="story-visual-scores" aria-label="AI六维视觉审稿评分">
    <header><strong>AI 六维视觉审稿</strong><span>平均 {summary.average.toFixed(1)} / 5</span></header>
    <p>模型对实际成图的审稿意见，不是客观质量认证、销量预测或转化率保证。</p>
    <div className="story-score-grid">{scores.map(score => <section className={`story-score-card ${score.score < 3 ? "is-low" : ""}`} key={score.dimension}><div><strong>{visualScoreLabels[score.dimension]}</strong><span>{score.score} / 5</span></div><meter min={0} max={5} value={score.score} aria-label={`${visualScoreLabels[score.dimension]}：${score.score}分，满分5分`} /><p>{score.reason}</p></section>)}</div>
    <small>{scores.some(score => score.score < 3) ? "存在低于 3 分的维度，已暂停整套后续出图。请人工检查后选择定向重绘或继续。" : summary.passed ? "六维评分达到本次审稿参考阈值，仍需人工核对产品与文案。" : "评分提示仍有提升空间，请结合具体意见人工判断。"}</small>
  </section>;
}

export function ProductStoryStudio({ darkMode, onBack, launchDraft }: { darkMode: boolean; onBack: () => void; launchDraft?: StudioLaunchDraft }) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [settings, setSettings] = useState<Settings>(defaults);
  const [quality, setQuality] = useState<"1k" | "2k" | "4k">("2k");
  const [analysis, setAnalysis] = useState<ProductStoryAnalysis | null>(null);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [analysisKey, setAnalysisKey] = useState("");
  const [model, setModel] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [phase, setPhase] = useState("");
  const [ready, setReady] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [preview, setPreview] = useState<Job | null>(null);
  const [revisions, setRevisions] = useState<Record<number, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const uploadLock = useRef(false);
  const stop = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const settingsId = useId();
  const showSettings = !analysis || settingsExpanded;
  const key = storyAnalysisKey(settings, images);
  const stale = analysisKey !== key;
  const conversionReady = isConversionReady(analysis);
  const busy = Boolean(phase);
  const completed = jobs.filter(job => job.url);
  const approvedStyle = !stale ? getApprovedStoryStyle(jobs, settings.firstImageMode) : undefined;
  useStudioLaunchDraft(launchDraft, ready, text => setSettings(current => ({ ...current, requirement: text })));
  useEffect(() => {
    let mounted = true;
    void readStoryDraft().then(async raw => {
      if (!mounted || !raw) return;
      const draft = await parseStoryDraft(raw);
      if (!mounted) return;
      setImages(draft.images); setSettings(draft.settings); setQuality(draft.quality); setRevisions(draft.revisions);
      setAnalysis(draft.analysis || null); setSettingsExpanded(false); setAnalysisKey(draft.analysisKey); setModel(draft.model); setJobs(draft.jobs);
    }).catch(() => { if (mounted) setMessage("本地草稿不可读，本次仍可正常创作。"); }).finally(() => { if (mounted) setReady(true); });
    return () => { mounted = false; stop.current = true; controller.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => { void writeStoryDraft({ images, settings, analysis, analysisKey, model, jobs, quality, revisions }).catch(() => setMessage("草稿保存失败，请导出方案；已保存作品不受影响。")); }, 500);
    return () => clearTimeout(timer);
  }, [ready, images, settings, analysis, analysisKey, model, jobs, quality, revisions]);
  useEffect(() => { if (preview) dialog.current?.showModal(); else dialog.current?.close(); }, [preview]);
  function changeQuality(next: typeof quality) {
    if (busy || next === quality) return;
    setJobs(current => changeStoryDeliveryTarget(current, sizes[quality][settings.aspect], sizes[next][settings.aspect]));
    setQuality(next);
    if (completed.length) setMessage("目标尺寸已改变，成图和风格选择已保留；旧审稿转为历史记录，请按新目标重新验收。");
  }
  async function upload(files: FileList | null) {
    if (!files?.length || lock.current || uploadLock.current) return;
    uploadLock.current = true; setUploading(true); setMessage("");
    try {
      const candidates = Array.from(files).filter(f => /^image\/(png|jpeg|webp)$/.test(f.type)).slice(0, 12 - images.length);
      if (!candidates.length) throw new Error("请选择 JPG、PNG 或 WEBP，最多12张。");
      const next: ProductImage[] = [];
      for (const file of candidates) {
        if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name}超过25MB。`);
        const compressed = await compressImageAttachment(file, { maxSize: 2560, quality: 0.95, passthroughMaxBytes: 6_000_000 });
        next.push({ ...compressed, mimeType: compressed.mimeType as ProductImage["mimeType"], id: createClientId() });
      }
      if ([...images, ...next].reduce((n, i) => n + i.dataUrl.length, 0) > 48 * 1024 * 1024) throw new Error("参考图总量过大，请减少图片，为成图验收预留空间。");
      setImages(current => [...current, ...next]);
    } catch (error) { setMessage(error instanceof Error ? error.message : "读取图片失败"); }
    finally { setUploading(false); uploadLock.current = false; if (input.current) input.current.value = ""; }
  }
  async function analyze() {
    if (lock.current || !images.length || uploadLock.current) return;
    lock.current = true; controller.current = new AbortController(); setMessage("");
    setPhase("核实产品事实、规划转化视觉并独立检查购买利益与版式；必要时修订一次，通常需要几分钟…");
    try {
      const request = { ...settings, productImages: images.map(i => i.dataUrl) };
      const result = await post<{ analysis: ProductStoryAnalysis; model: string }>("/api/product-studio/analyze", { ...request, forceRefresh: Boolean(analysis) }, controller.current.signal);
      const parsed = productStoryAnalysisSchema.parse(result.analysis);
      validateConversionReadiness(parsed, request);
      setAnalysis(parsed); setSettingsExpanded(false); setAnalysisKey(key); setModel(typeof result.model === "string" ? result.model : "模型未返回名称"); setJobs([]); setRevisions({});
    } catch (error) { setMessage(error instanceof Error ? error.message : "分析未完成，请重试。"); }
    finally { lock.current = false; setPhase(""); }
  }
  async function save(job: Job) {
    await post("/api/creative-records", { records: [{ id: job.id, title: job.title, category: "主图", source: job.url, prompt: job.prompt, revision: job.revision, status: "completed", createdAt: Date.now(), model: job.model, quality: job.dimensions, ratio: settings.aspect, imageReview: getStoryDeliveryReview(job) }] });
    setJobs(current => current.map(i => i.id === job.id ? { ...i, saved: true } : i));
    window.dispatchEvent(new Event("studio-records-updated"));
  }
  async function saveReview(job: Job) {
    try { await save(job); job.saved = true; job.error = undefined; }
    catch { job.saved = false; job.error = "图片与审稿已保留在草稿，资料库同步失败，请重新保存。"; }
  }
  function confirmStyle(job: Job) {
    if (busy || stale || !job.url) return;
    const alreadySelected = job.approvedStyleUrl === job.url;
    setJobs(current => current.map(item => ({ ...item, approvedStyleUrl: !alreadySelected && item.id === job.id ? job.url : undefined })));
    setMessage(alreadySelected ? "已取消风格样张。继续整套前，请重新选定满意的设计。" : `已选第${job.order}张作为风格样张。后续只延续色彩、排字与摄影质感，产品事实仍以原图为准。`);
  }
  async function review(job: Job, style?: string) {
    const productImages = images.map(i => i.dataUrl);
    const reviewContext = await createStoryReviewContext({ analysis: analysis!, settings, productImages, job, styleReference: style, targetSize: sizes[quality][settings.aspect] });
    const result = await post<{ review: ProductStoryReview; dimensions?: string; resolutionNotice?: string }>("/api/product-studio/review", { generatedImage: job.url, productImages, analysis, slide: analysis!.slides[job.order - 1], settings, targetSize: sizes[quality][settings.aspect], revision: job.planEdited ? undefined : job.revision, styleReference: style }, controller.current?.signal);
    return { review: normalizeProductStoryReview(productStoryReviewSchema.parse(result.review)), reviewContext, reviewStyleReference: style, historicalReview: undefined, reviewError: undefined, ...(result.dimensions ? { dimensions: result.dimensions, resolutionNotice: result.resolutionNotice } : {}) };
  }
  async function generate(orders: number[], revision = "") {
    if (lock.current || stale || !analysis || uploadLock.current) return;
    if (orders.length > 1 && !approvedStyle) { setMessage("请先生成一张设计样张，确认满意后选择“用作整套风格样张”，再继续整套。白底商品图不作为套图艺术风格样张。"); return; }
    if (!conversionReady) { setMessage("旧版方案尚无转化视觉设计，请重新分析升级；已有图片与方案仍可查看、下载和导出。"); return; }
    if (revision.length > 12000) { setMessage("本次修改要求超过12000字，请精简后再重绘；不会截断你的修改要求。"); return; }
    try { validateConversionReadiness(productStoryAnalysisSchema.parse(analysis), { ...settings, productImages: images.map(i => i.dataUrl) }); }
    catch (error) { setMessage(error instanceof Error ? error.message : "方案不完整，请重新分析。"); return; }
    lock.current = true; stop.current = false; controller.current = new AbortController(); setMessage("");
    const working = [...jobs];
    const update = (job: Job) => { const i = working.findIndex(j => j.order === job.order); if (i < 0) working.push(job); else working[i] = job; setJobs([...working].sort((a, b) => a.order - b.order)); };
    try {
      for (const order of orders) {
        if (stop.current) break;
        const slide = analysis.slides[order - 1];
        const previous = working.find(j => j.order === order);
        const style = selectStoryStyleReference(slide, getApprovedStoryStyle(working, settings.firstImageMode, order)?.url, settings.firstImageMode);
        const prompt = buildProductStoryPrompt(analysis, slide, settings, { hasStyleReference: Boolean(style), revision });
        const job: Job = { id: createClientId(), order, title: `${order.toString().padStart(2, "0")} · ${slide.title}`, prompt, revision, status: "running", previousUrls: [...(previous?.previousUrls || []), ...(previous?.url ? [previous.url] : [])] };
        update(previous?.url ? { ...previous, status: "running", error: undefined } : job); setPhase(`第 ${order}/${settings.count} 张 · 正在高清创作…`);
        try {
          const result = await post<ImageResult>("/api/image", { prompt, count: 1, keepAlive: true, size: sizes[quality][settings.aspect], requireReference: true, referenceImages: [...images.map((i, index) => ({ ...i, name: `原始产品图${index + 1}`, role: "product" })), ...(style ? [{ dataUrl: style, name: "已生成设计的风格参考", role: "style" }] : []), ...(revision && previous?.url ? [{ dataUrl: previous.url, name: "待修改成图", role: "previous" }] : [])] }, controller.current.signal);
          job.url = result.imageUrls?.[0] || result.imageUrl;
          if (!job.url) throw new Error("图片服务没有返回成图。");
          job.model = result.model; Object.assign(job, storyResolution(sizes[quality][settings.aspect], result.images?.[0])); job.status = "reviewing"; update({ ...job });
          try { await save(job); job.saved = true; } catch { job.error = "已出图，但资料库保存失败，请重新保存。"; }
          setPhase(`第 ${order}/${settings.count} 张 · 实际读图对比产品、文案与构图…`);
          try { Object.assign(job, await review(job, style)); }
          catch (error) {
            job.reviewError = error instanceof Error ? error.message : "验收未完成";
            job.status = "completed"; await saveReview(job); update({ ...job });
            setMessage(`第${order}张已出图，但验收未完成，已暂停后续出图。当前图片已保留，请重新验收，或人工检查后再继续。`);
            break;
          }
          job.status = "completed"; await saveReview(job); update({ ...job });
          if (job.review?.checks.some(c => c.status === "fail") || job.review?.visualScores?.some(score => score.score < 3)) { setMessage(`第${order}张存在验收失败项或低于3分的视觉维度，已暂停后续出图。请定向修正，或人工检查后继续。`); break; }
          if (job.review && (job.review.checks.some(check => check.status === "warn") || !summarizeVisualScores(job.review.visualScores).passed)) setMessage(`第${order}张有需人工关注的审稿意见，请结合实际成图复核；不会自动付费重绘。`);
        } catch (error) { const failed = preserveFailedStoryJob(job, previous, error instanceof Error ? error.message : "本张未完成"); update(failed); if (previous?.url && !job.url) setMessage(`第${order}张重绘未完成，已保留上一张成图，可继续预览、下载或重试。`); break; }
      }
    } finally { lock.current = false; setPhase(""); }
  }
  async function recheck(job: Job) {
    if (lock.current || stale) return;
    lock.current = true; controller.current = new AbortController(); setPhase(`正在重新验收第${job.order}张…`);
    try { const checked = { ...job, ...await review(job, selectStoryStyleReference(analysis!.slides[job.order - 1], getApprovedStoryStyle(jobs, settings.firstImageMode, job.order)?.url, settings.firstImageMode)) }; await saveReview(checked); setJobs(current => current.map(j => j.id === job.id ? checked : j)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "验收失败"); }
    finally { lock.current = false; setPhase(""); }
  }
  async function download(items: Job[], single = false) {
    if (downloading || !items.length) return;
    setDownloading(true);
    try {
      const response = await fetch("/api/images/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageUrls: items.map(i => i.url), name: single ? items[0].title : "内部工作台-卖点套图", single }) });
      if (!response.ok || response.headers.get("Content-Type")?.includes("application/json")) throw new Error("下载失败，请重试。");
      saveBlobAsDownload(await response.blob(), getResponseDownloadFilename(response, single ? "商品图.png" : "商品套图.zip"));
    } catch (error) { setMessage(error instanceof Error ? error.message : "下载失败"); } finally { setDownloading(false); }
  }
  function editSlide(order: number, field: "headline" | "subtitle" | "composition", value: string) {
    setAnalysis(current => current ? { ...current, slides: current.slides.map(s => s.order === order ? { ...s, [field]: value } : s) } : null);
    setJobs(current => current.map(job => job.url ? { ...job, approvedStyleUrl: undefined, planEdited: job.order === order ? true : job.planEdited, historicalReview: job.review || job.historicalReview, review: undefined, reviewContext: undefined, reviewStyleReference: undefined, reviewError: job.order === order ? "本张方案已修改，已有成图尚未按新方案重新验收。" : "整套叙事方案已调整，旧审稿已转为历史记录；请按当前方案重新验收。" } : job));
  }
  async function importPlan(file?: File) {
    if (!file || lock.current || uploadLock.current || !ready) return;
    lock.current = true; setPhase("正在验证方案、产品素材与已有成图记录…");
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error("方案文件不能超过64MB。");
      const plan = await parseStoryImport(JSON.parse(await file.text()));
      const nextImages: ProductImage[] = plan.productImages.map((dataUrl, i) => ({ id: createClientId(), dataUrl, name: `产品参考${i + 1}`, mimeType: (dataUrl.match(/^data:([^;]+)/)?.[1] || "image/png") as ProductImage["mimeType"] }));
      setSettings(plan.settings); setImages(nextImages); setAnalysis(plan.analysis); setSettingsExpanded(false); setModel(plan.model || "已导入方案"); setQuality(plan.quality); setRevisions(plan.revisions);
      setAnalysisKey(storyAnalysisKey(plan.settings, nextImages)); setJobs(plan.jobs); setPreview(null);
      setMessage(isConversionReady(plan.analysis) ? "已载入产品素材、转化视觉方案及已有成图，可继续创作。" : "旧版方案尚无转化视觉设计，请重新分析升级；已有图片和方案仍可查看、下载与导出。");
    } catch (error) { setMessage(error instanceof Error ? `导入失败：${error.message}` : "方案格式无效"); }
    finally { lock.current = false; setPhase(""); if (importInput.current) importInput.current.value = ""; }
  }
  const pending = analysis?.slides.filter(s => !jobs.some(j => j.order === s.order && j.url)).map(s => s.order) || [];
  return <div className={`studio-generator story-generator${showSettings ? "" : " story-settings-collapsed"}`} data-theme={darkMode ? "dark" : "light"}>
    <section id={settingsId} className="studio-generator-config" aria-label="创作设置" hidden={!showSettings}>
      <div className="studio-generator-label"><span>01</span><h2>原始产品证据</h2><button className="studio-text-button" onClick={onBack}><ArrowLeft size={14} />返回</button></div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => void upload(e.target.files)} />
      <button className="studio-upload-zone" disabled={busy || uploading || !ready} onClick={() => input.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy) void upload(e.dataTransfer.files); }}><UploadCloud size={28} /><strong>{uploading ? "正在准备高清图片…" : "上传或拖入产品图"}</strong><small>最多12张 · 单张25MB · 保留高清细节</small><small>正面、背面、结构、配件与包装一起分析</small></button>
      {!!images.length && <div className="studio-upload-thumbs">{images.map((i, index) => <div key={i.id}><img src={i.dataUrl} alt={`参考图${index + 1}：${i.name}`} /><span className="story-reference-number">{index + 1}</span><button disabled={busy} aria-label={`移除参考图${index + 1}`} onClick={() => setImages(current => current.filter(j => j.id !== i.id))}><X size={13} /></button></div>)}</div>}
      <div className="studio-generator-label"><span>02</span><h2>创作目标</h2></div>
      <fieldset disabled={busy || !ready} className="studio-generator-fields">
        <label>目标平台<select value={settings.platform} onChange={e => setSettings(s => ({ ...s, platform: e.target.value }))}>{["Amazon", "TikTok Shop", "Mercado Libre", "Temu", "Shopify", "Shopee"].map(v => <option key={v}>{v}</option>)}</select></label>
        <label>文案与地区<select value={settings.language} onChange={e => setSettings(s => ({ ...s, language: e.target.value }))}>{["西班牙语（墨西哥）", "英语（美国）", "葡萄牙语（巴西）", "中文", "不添加文案"].map(v => <option key={v}>{v}</option>)}</select></label>
        <label>画幅<select value={settings.aspect} onChange={e => setSettings(s => ({ ...s, aspect: e.target.value as Settings["aspect"] }))}>{Object.keys(sizes[quality]).map(v => <option key={v}>{v}</option>)}</select></label>
        <label>目标尺寸<select value={quality} onChange={e => changeQuality(e.target.value as typeof quality)}><option value="1k">1K · 预览</option><option value="2k">2K · 精细创作</option><option value="4k">高像素 · 上限内请求</option></select></label>
        <label>图片数量<select value={settings.count} onChange={e => setSettings(s => ({ ...s, count: Number(e.target.value) }))}>{[1, 4, 6, 10].map(v => <option value={v} key={v}>{v} 张</option>)}</select></label>
        <label>第一张用途<select value={settings.firstImageMode} onChange={e => setSettings(s => ({ ...s, firstImageMode: e.target.value as Settings["firstImageMode"] }))}><option value="design">设计型首图 · 品牌主视觉</option><option value="white-background">白底商品图 · 纯白主图</option></select></label>
      </fieldset>
      <p className="studio-generator-hint">请求目标 {sizes[quality][settings.aspect]}，以生成后的实际像素为准。设计型首图用于商品图库，不代表符合 Amazon MAIN 规范，上架前请核对类目要求。</p>
      <div className="studio-generator-label"><span>03</span><h2>补充创作要求</h2></div>
      <textarea aria-label="补充创作要求" disabled={busy} rows={6} maxLength={8000} value={settings.requirement} onChange={e => setSettings(s => ({ ...s, requirement: e.target.value }))} placeholder="填写目标人群、视觉风格、重点卖点与禁用内容。留空时由当前产品决定配色、场景和构图；不会套用其他产品的卖点。" />
      <button className="studio-button primary studio-generate-button" disabled={busy || uploading || !ready || !images.length} onClick={() => void analyze()}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}{analysis ? "重新分析卖点与转化视觉" : "分析卖点与转化视觉"}</button>
      <p className="studio-generator-hint">先看方案，再确认出图。分析含独立创意复核，必要时调用模型修订一次；图片重绘始终由你主动触发。分析、生成与验收使用你的 API，草稿保存在本浏览器。</p>
    </section>
    <section className="studio-generator-results">
      <div className="studio-results-heading"><div className="story-results-title"><h2>从购买理由，到完整画面</h2><span>{analysis ? `${settings.count} 张 · ${settings.aspect} · 目标 ${sizes[quality][settings.aspect].replace("x", " × ")}` : "产品证据 → 详细策划 → 顺序出图 → 视觉验收"}</span></div><div className="story-heading-actions">{analysis && <button type="button" className="studio-button secondary" aria-expanded={showSettings} aria-controls={settingsId} onClick={() => setSettingsExpanded(current => !current)}>{showSettings ? "收起创作设置" : "展开创作设置"}</button>}<input ref={importInput} hidden type="file" accept="application/json,.json" onChange={e => void importPlan(e.target.files?.[0])} /><button className="studio-text-button" disabled={busy || uploading || !ready} onClick={() => importInput.current?.click()}>导入方案</button>{analysis && <button className="studio-button secondary" disabled={stale || uploading} title={stale ? "素材或目标已改变，请重新分析后导出" : "导出当前已确认方案与成图"} onClick={() => saveBlobAsDownload(new Blob([JSON.stringify({ settings, productImages: images.map(i => i.dataUrl), analysis, model, jobs, quality, revisions }, null, 2)], { type: "application/json" }), "商品卖点与完整创作方案.json")}><Download size={15} />导出方案</button>}</div></div>
      {phase && <p className="studio-inline-message" role="status">{phase}</p>}{busy && <button className="studio-text-button" onClick={() => { stop.current = true; setMessage("当前图片生成与验收完成后停止后续任务。"); }}>当前张完成后停止</button>}{message && <div className="studio-inline-message" role="status">{message}</div>}
      {!analysis ? <div className="studio-generator-empty"><div><ImageIcon size={42} strokeWidth={1} /></div><h3>不止十个标题，而是一套销售逻辑</h3><p>把真实产品证据变成购买理由，<br />再为每个卖点设计不同的表达。</p><span>高清看图 · 细节保真 · 本地化文案</span></div> : <>
        {stale && <div className="studio-inline-message" role="alert">素材或创作目标已改变。请重新分析后再出图；上一版结果仍保留。</div>}
        {!conversionReady && <div className="studio-inline-message story-upgrade-notice" role="status"><strong>旧版方案尚无转化视觉设计，请重新分析升级。</strong><p>已有内容仍可查看、下载、导出和重新验收；升级前暂停生成，避免继续沿用旧版静态排版。</p></div>}
        <article className="story-overview"><span className="studio-eyebrow">PRODUCT STRATEGY · {model}</span><h2>{analysis.product.name}</h2><p>{analysis.product.sameProductAssessment}</p><h3>核心定位</h3><p>{analysis.strategy.positioning}</p><h3>为什么按这个顺序卖</h3><p>{analysis.strategy.funnel}</p><p>{analysis.strategy.sequenceRationale}</p>
          <details><summary>产品事实与逐图证据 · {analysis.imageEvidence.length} 张</summary><p>{analysis.product.identity}</p><ul>{analysis.visibleFacts.map((v, i) => <li key={i}>{v}</li>)}</ul>{analysis.imageEvidence.map(e => <section key={e.imageIndex}><h4>参考图 {e.imageIndex} · {e.role}</h4><p>{e.observations.join("；")}</p><p>可读文字：{e.visibleText.join(" / ") || "无可确认文字"}</p><p>证据：{e.facts.join("；")}</p>{!!e.uncertainties.length && <p>待确认：{e.uncertainties.join("；")}</p>}</section>)}</details>
          <details><summary>受众、购买顾虑与利益</summary>{analysis.audience.map((a, i) => <p key={i}><strong>{a.segment}</strong>：{a.painPoint}<br />购买动机：{a.purchaseMotivation}</p>)}</details>
          <details><summary>整套风格与产品保真规则</summary><p>{analysis.styleGuide.direction}</p><p>{analysis.styleGuide.palette.map(c => `${c.name} ${c.color}：${c.usage}`).join("；")}</p><p>字体：{analysis.styleGuide.typography}</p><p>光线：{analysis.styleGuide.lighting}</p><p>肤色：{analysis.styleGuide.skinTones}</p><ul>{[...analysis.styleGuide.compositionRules, ...analysis.styleGuide.consistencyRules, ...analysis.product.mustPreserve].map((v, i) => <li key={i}>{v}</li>)}</ul></details>
          <details className="story-cautions"><summary>待确认信息与禁止编造项 · 必须核对</summary><ul>{[...analysis.uncertainties, ...analysis.doNotClaim].map((v, i) => <li key={i}>{v}</li>)}</ul></details>
        </article>
        {analysis.visualWorld && <VisualWorldOverview world={analysis.visualWorld} />}
        <section className="story-progress" aria-label="套图制作进度">
          <div><strong>已出图 {completed.length} / {analysis.slides.length} 张</strong><span>{completed.filter(job => getStoryDeliveryReview(job).status === "needs-revision").length} 张待修正 · {completed.filter(job => ["pending", "unavailable"].includes(getStoryDeliveryReview(job).status)).length} 张待验收</span></div>
          <nav aria-label="跳转到逐张方案">{analysis.slides.map(slide => {
            const job = jobs.find(item => item.order === slide.order);
            const status = job?.url ? imageReviewLabels[getStoryDeliveryReview(job).status] : job?.status === "failed" ? "未完成" : job?.status === "running" ? "生成中" : "待生成";
            return <a key={slide.order} href={`#story-slide-${slide.order}`} aria-label={`第${slide.order}张：${slide.title}，${status}`} data-status={job?.url ? getStoryDeliveryReview(job).status : "pending"}>{String(slide.order).padStart(2, "0")}<span>{status}</span></a>;
          })}</nav>
        </section>
        <div className="story-actions"><button className="studio-button primary" disabled={busy || stale || !conversionReady || !pending.length} onClick={() => void generate(pending.slice(0, 1))}><Sparkles size={16} />{jobs.length ? "生成下一张" : "确认方案，先生成样张"}</button><button className="studio-button secondary" disabled={busy || stale || !conversionReady || !pending.length || !approvedStyle} onClick={() => void generate(pending)}>沿用样张，生成剩余 {pending.length} 张</button>{!!completed.length && <button className="studio-button secondary" disabled={downloading} onClick={() => void download(completed)}><Download size={15} />下载已出图</button>}</div>
        <p className="studio-generator-hint">{approvedStyle ? `已确认第${approvedStyle.order}张作为风格样张，只延续色板、排字与摄影质感。` : "先生成设计样张，满意后点击“用作整套风格样张”，再继续剩余图片。白底商品图不作为套图艺术风格样张。"}验收有失败项或任一视觉维度低于3分时暂停后续出图；AI审稿意见仍需人工复核。</p>
        <div className="story-slides">{analysis.slides.map(slide => {
          const job = jobs.find(j => j.order === slide.order);
          return <article className="story-slide" id={`story-slide-${slide.order}`} key={slide.order}><header><span>{String(slide.order).padStart(2, "0")}</span><div><h3>{slide.title}</h3><small>{framing[slide.productFraming]} · 证据图 {slide.evidenceImageIndexes.join("、")}</small></div>{job?.url && <small className="story-output-meta"><span>{job.dimensions}</span><span className="story-review-label" data-status={getStoryDeliveryReview(job).status}>{imageReviewLabels[getStoryDeliveryReview(job).status]}</span></small>}</header>
            <div className="story-slide-body"><div className="story-slide-plan"><h4>这张要打动买家的理由</h4><p>{slide.benefit}</p><p>{slide.visualConcept}</p>
              <details className="story-plan-disclosure"><summary>查看买家问题、产品证据与视觉导演单</summary><h4>买家在问什么</h4><p>{slide.buyerQuestion}</p><h4>事实依据</h4><p>{slide.evidence}</p><h4>为什么排在这里</h4><p>{slide.rankReason}</p>{slide.conversionDesign && <SlideConversionDesign design={slide.conversionDesign} />}</details>
              <details><summary>镜头、模特、完整指令与可编辑文案</summary>
                <label>构图指导<textarea disabled={busy || stale} rows={4} maxLength={6000} value={slide.composition} onChange={e => editSlide(slide.order, "composition", e.target.value)} /></label><p>人物：{slide.modelDirection}</p>
                <label>主标题<input disabled={busy || stale || settings.language === "不添加文案" || settings.firstImageMode === "white-background" && slide.order === 1} maxLength={240} value={slide.headline} onChange={e => editSlide(slide.order, "headline", e.target.value)} /></label>
                <label>副标题<input disabled={busy || stale || settings.language === "不添加文案" || settings.firstImageMode === "white-background" && slide.order === 1} maxLength={400} value={slide.subtitle} onChange={e => editSlide(slide.order, "subtitle", e.target.value)} /></label>
                <p>辅助标签：{slide.labels.join(" / ") || "无"}</p><p>{slide.generationPrompt}</p><p>禁止：{slide.doNotClaim.join("；")}</p></details><div className="story-copy"><strong>{slide.headline || "无额外文案"}</strong><span>{slide.subtitle}</span><small>{slide.labels.join(" · ")}</small></div></div>
              <div className="story-slide-output">{job?.url ? <div className="studio-job-image"><img src={job.url} alt={slide.title} /><button aria-label={`预览第${slide.order}张`} onClick={() => setPreview(job)}><ZoomIn size={18} /></button></div> : <div className="story-awaiting">{job?.status === "running" ? <LoaderCircle className="animate-spin" size={28} /> : <ImageIcon size={28} />}<span>{job?.status === "running" ? "高清创作中…" : job?.status === "failed" ? "本张未完成" : "方案确认后生成"}</span></div>}
                {job?.status === "running" && job.url && <p role="status">正在重绘，暂时展示上一张成图；成功后再替换。</p>}{job?.resolutionNotice && <p className="studio-inline-message">{job.resolutionNotice}</p>}
                {job?.error && <p className="studio-inline-message">{job.error}</p>}{job?.review && job.status !== "running" && <details className={`story-review ${job.review.passed ? "is-pass" : "needs-review"}`} open={!job.review.passed}><summary>{job.review.passed ? "AI审稿通过 · 仍需人工复核" : "AI审稿建议确认或修正"}</summary><p>{job.review.summary}</p>{job.review.checks.map((c, i) => <p key={i}><strong>{c.status === "pass" ? "✓" : c.status === "fail" ? "✕" : "!"} {c.category}</strong><br />{c.detail}</p>)}</details>}
                {job?.review && job.status !== "running" && <VisualReviewScores scores={job.review.visualScores} />}
                {job?.historicalReview && job.status !== "running" && <details className="story-review"><summary>历史审稿 · 不代表当前方案已通过</summary><p>{job.historicalReview.summary}</p><p>当前产品素材或方案与该审稿未绑定；请重新验收，旧结论不作为当前质量评分。</p></details>}
                {job?.status === "reviewing" && <p role="status">正在实际读图验收…</p>}{job?.reviewError && <p className="studio-inline-message">图片已生成，验收未完成：{job.reviewError}</p>}
                <div className="story-actions"><button className="studio-button secondary" disabled={busy || stale || !conversionReady} onClick={() => void generate([slide.order], revisions[slide.order] || "")}>{job?.url ? "重新生成本张" : "生成本张"}</button>{job?.url && <><button className="studio-text-button" disabled={busy || stale} onClick={() => void recheck(job)}>重新验收</button><button className="studio-text-button" disabled={downloading} onClick={() => void download([job], true)}><Download size={14} />下载</button>{!job.saved && <button className="studio-text-button" onClick={() => void save(job).catch(() => setMessage("保存失败，请重试"))}>重新保存</button>}</>}</div>
                {job?.url && <>{!(slide.order === 1 && settings.firstImageMode === "white-background") && <div className="story-style-choice"><button className="studio-button secondary" disabled={busy || stale} aria-pressed={approvedStyle?.id === job.id} onClick={() => confirmStyle(job)}>{approvedStyle?.id === job.id ? <><Check size={15} />已选作风格样张 · 取消</> : getStoryDeliveryReview(job).status === "passed" ? "用作整套风格样张" : "我已检查，仍用此图作风格样张"}</button><small>{approvedStyle?.id === job.id ? "后续设计延续这张的视觉风格；产品细节仍以原图为准。" : "确认设计后才会用于后续图片；选择样张不会生成或重绘。"}</small></div>}<textarea aria-label={`第${slide.order}张修改要求`} disabled={busy || stale || !conversionReady} rows={2} maxLength={4000} value={revisions[slide.order] || ""} onChange={e => setRevisions(r => ({ ...r, [slide.order]: e.target.value }))} placeholder="只改这张：文案、镜头、产品细节…" /><button className="studio-text-button" disabled={busy || stale || !conversionReady || !(revisions[slide.order] || job.review?.revisionPrompt)} onClick={() => void generate([slide.order], [job.review?.revisionPrompt, revisions[slide.order]].filter(Boolean).join("\n"))}><RotateCcw size={14} />结合验收意见定向重绘</button>{job.saved && <small className="story-saved"><Check size={12} />图片与验收状态已保存资料库 · {job.model}</small>}</>}
              </div></div></article>;
        })}</div>
      </>}
    </section>
    <dialog ref={dialog} className="studio-dialog" aria-label="生成图片预览" onCancel={() => setPreview(null)} onClick={e => { if (e.target === e.currentTarget) setPreview(null); }}><div className="studio-dialog-inner"><button className="studio-icon studio-dialog-close" aria-label="关闭预览" onClick={() => setPreview(null)}><X size={20} /></button>{preview && <><h2>{preview.title}</h2><div className="studio-preview"><img src={preview.url} alt={preview.title} /></div><p>{preview.dimensions} · {preview.model}</p>{preview.resolutionNotice && <p className="studio-inline-message">{preview.resolutionNotice}</p>}<button className="studio-button primary" disabled={downloading} onClick={() => void download([preview], true)}><Download size={16} />下载原图</button></>}</div></dialog>
  </div>;
}
