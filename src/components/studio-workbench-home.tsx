"use client";

/* eslint-disable @next/next/no-img-element */
import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Bot, Check, ChevronDown, FileText, FolderOpen, History, ImageIcon, Layers, LoaderCircle, MessageSquare, Paperclip, SendHorizontal, Video, WandSparkles, Workflow, X } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { workbenchReferences } from "@/lib/workbench-references";
import { generationCases } from "@/lib/portfolio/generation-cases";
import { StudioImageCaseLibrary } from "./studio-image-case-library";
import { defaultVideoDraftSettings, VIDEO_BATCH_MAX_COUNT, videoCreationModes, type VideoComposerSettings, type VideoCreationAction, type VideoCreationMode } from "@/lib/video/composer-settings";
import { VideoOutputSettings } from "./video-output-settings";
import { VideoModelPicker } from "./video-model-picker";
import type { StudioReferenceImage } from "./use-studio-launch-draft";
import { useWorkbenchCreation } from "./use-workbench-creation";
import { VideoScriptResult } from "./video-script-result";
import { WorkbenchVideoBatchResult } from "./workbench-video-batch-result";
import { VideoGenerationModel } from "./video-generation-model";
import { GeneratedVideo } from "./generated-video";
import { VideoBatchComposer } from "./video-batch-composer";
import { WorkbenchCreationHistory } from "./workbench-creation-history";
import { getWorkbenchResultLabel, getWorkbenchResultStatus } from "@/lib/workbench-history";
import type { WorkbenchResult } from "@/lib/workbench-creation";
import { getVideoBatchPrompts } from "@/lib/video/batch-prompts";
import { prepareProductReferenceImage, PRODUCT_REFERENCE_MAX_COUNT } from "@/lib/product-reference-images";
import { adaptVideoModelSettings } from "@/lib/video/model-catalog";
import { VideoScriptTypePicker } from "./video-script-type-picker";
import { VideoScriptDurationPicker } from "./video-script-duration-picker";
import { defaultVideoScriptSettings, DEFAULT_SCRIPT_TOTAL_SECONDS, type VideoScriptSettings } from "@/lib/video/script-plan";
import styles from "./studio-workbench-home.module.css";

type Mode = "chat" | "image" | "video";
export type WorkbenchDestination = Mode | "retouch" | "workflow" | "canvas" | "market";
const modes = [
  { id: "chat", label: "对话创作", icon: MessageSquare, placeholder: "描述你的产品和创作想法…" },
  { id: "image", label: "商品图片", icon: ImageIcon, placeholder: "描述你想要的商品图片…" },
  { id: "video", label: "视频创作", icon: Video, placeholder: "描述产品、场景和镜头…" },
] as const;
const shortcuts = [
  { id: "image", title: "商品主图", desc: "主图与场景", icon: ImageIcon },
  { id: "retouch", title: "产品精修", desc: "材质与细节", icon: WandSparkles },
  { id: "workflow", title: "成套详情页", desc: "整套内容规划", icon: Workflow },
  { id: "video", title: "视频创作", desc: "动态产品展示", icon: Video },
  { id: "canvas", title: "自由画布", desc: "连接想法与素材", icon: Layers },
] as const;
const filters = ["全部", "商品视觉", "生活场景", "视频参考"] as const;
const videoCreationIcons = { script: FileText, video: Video, batch: Layers, agent: Bot };
const cases = [
  ...workbenchReferences.map((item, index) => ({ ...item, index })),
  { title: "海边风格", category: "视频参考", image: "/qingyehui/showcase/video-feature-composition-1-3.webp", index: -1, label: "配饰 · 动态叙事", prompt: "基于我的产品参考图，规划一支海边风格的配饰展示视频。使用自然光、海风与柔和运镜，保持产品外形和材质真实。" },
  { title: "旷野骑行", category: "视频参考", image: "/qingyehui/showcase/video-feature-composition-2-3.webp", index: -1, label: "户外 · 创意视频", prompt: "基于我的产品参考图，规划一支旷野骑行风格的户外产品视频。强调移动感、开阔环境和产品使用情境，保持产品真实结构。" },
];

export function StudioWorkbenchHome({ onLaunch, onLibrary, onAllTools, onReference, recent, recordCount, favorites, onToggleFavorite, active = true, reduceMotion = false }: {
  onLaunch: (destination: WorkbenchDestination, prompt?: string, videoSettings?: VideoComposerSettings, videoAction?: VideoCreationAction, referenceImages?: StudioReferenceImage[]) => void;
  onLibrary: () => void;
  onAllTools: () => void;
  onReference: (index: number) => void;
  recent: ReactNode;
  recordCount: number;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  active?: boolean;
  reduceMotion?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("chat");
  const [videoCreationMode, setVideoCreationMode] = useState<VideoCreationMode>("video");
  const [scriptSettings, setScriptSettings] = useState<VideoScriptSettings>(() => ({ ...defaultVideoScriptSettings, totalSeconds: DEFAULT_SCRIPT_TOTAL_SECONDS }));
  const [videoPointerFocus, setVideoPointerFocus] = useState(false);
  const [drafts, setDrafts] = useState<Record<Mode, string>>({ chat: "", image: "", video: "" });
  const [additionalBatchPrompts, setAdditionalBatchPrompts] = useState<string[]>(() => Array(VIDEO_BATCH_MAX_COUNT - 1).fill(""));
  const [filter, setFilter] = useState<(typeof filters)[number]>("全部");
  const [referenceView, setReferenceView] = useState<"cases" | "directions">("cases");
  const [videoSettings, setVideoSettings] = useState<VideoComposerSettings>(() => ({ model: defaultVideoDraftSettings.model, duration: defaultVideoDraftSettings.duration, ratio: defaultVideoDraftSettings.ratio, quality: defaultVideoDraftSettings.quality }));
  const textarea = useRef<HTMLTextAreaElement>(null);
  const referenceInput = useRef<HTMLInputElement>(null);
  const [referenceImages, setReferenceImages] = useState<StudioReferenceImage[]>([]);
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [readingImages, setReadingImages] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const creation = useWorkbenchCreation();
  const historyId = useId();
  const historyButton = useRef<HTMLButtonElement>(null);
  const [historyRevision, setHistoryRevision] = useState<number | null>(null);
  const historyOpen = historyRevision === creation.draftRevision;
  const addReferenceImages = async (files: File[]) => {
    if (!files.length || readingImages) return;
    setReadingImages(true);
    setReferenceError("");
    const added: StudioReferenceImage[] = [];
    const errors: string[] = [];
    const known = new Set(referenceImages.map(image => image.id));
    try {
      // Sequential decoding avoids allocating several full-resolution canvases at once.
      for (const file of files) {
        const id = `${file.name}-${file.size}-${file.lastModified}`;
        if (known.has(id)) continue;
        if (referenceImages.length + added.length >= PRODUCT_REFERENCE_MAX_COUNT) { errors.push(`最多上传 ${PRODUCT_REFERENCE_MAX_COUNT} 张产品图片，多余图片未添加。`); break; }
        try { added.push({ id, ...await prepareProductReferenceImage(file) }); known.add(id); }
        catch (failure) { errors.push(failure instanceof Error ? failure.message : "图片读取失败，请重试"); }
      }
      if (added.length) {
        creation.archiveCurrentResults();
        setReferenceImages(current => [...current, ...added.filter(image => !current.some(item => item.id === image.id))].slice(0, PRODUCT_REFERENCE_MAX_COUNT));
      }
      setReferenceError(errors.join("；"));
    } finally { setReadingImages(false); }
  };
  const home = useRef<HTMLDivElement>(null);
  const current = modes.find(item => item.id === mode)!;
  const videoCreation = videoCreationModes.find(item => item.id === videoCreationMode)!;
  const VideoCreationIcon = videoCreationIcons[videoCreationMode];
  const batchMode = mode === "video" && videoCreationMode === "batch";
  const visibleResults = batchMode ? creation.sessionBatches : creation.currentResults;
  const batchPrompts = getVideoBatchPrompts([drafts.video, ...additionalBatchPrompts]);
  const batchCount = batchPrompts.filter(prompt => prompt.trim()).length;
  const scriptTotalSeconds = scriptSettings.totalSeconds ?? DEFAULT_SCRIPT_TOTAL_SECONDS;
  const visibleCases = cases.filter(item => filter === "全部" || item.category === filter);
  const previewImage = referenceImages.find(image => image.id === previewImageId);
  const updatePrompt = (target: Mode, value: string) => {
    if (drafts[target] === value) return;
    creation.archiveCurrentResults();
    setDrafts(previous => ({ ...previous, [target]: value }));
  };
  const chooseVideoCreationMode = (next: VideoCreationMode) => {
    if (videoCreationMode === next) return;
    creation.archiveCurrentResults();
    setVideoCreationMode(next);
  };
  const updateBatchPrompt = (index: number, prompt: string) => {
    if (index === 0) { updatePrompt("video", prompt); return; }
    if (additionalBatchPrompts[index - 1] === prompt) return;
    creation.archiveCurrentResults();
    setAdditionalBatchPrompts(previous => previous.map((value, position) => position === index - 1 ? prompt : value));
  };
  const updateVideoSettings = (change: Partial<VideoComposerSettings>) => {
    if (Object.entries(change).every(([key, value]) => videoSettings[key as keyof VideoComposerSettings] === value)) return;
    creation.archiveCurrentResults();
    setVideoSettings(previous => ({ ...previous, ...change }));
  };
  const updateScriptSettings = (change: Partial<VideoScriptSettings>) => {
    if (Object.entries(change).every(([key, value]) => scriptSettings[key as keyof VideoScriptSettings] === value)) return;
    creation.archiveCurrentResults();
    setScriptSettings(previous => ({ ...previous, ...change }));
  };
  const chooseMode = (next: Mode) => {
    if (mode !== next) creation.archiveCurrentResults();
    setMode(next);
    setFilter(next === "video" ? "视频参考" : "全部");
    setReferenceView(next === "video" ? "directions" : "cases");
  };
  const continueCreation = () => {
    if (readingImages || creation.busy) return;
    void creation.submit({ mode, videoCreationMode, prompt: drafts[mode].trim(), settings: { ...videoSettings }, referenceImages: [...referenceImages], scriptSettings: { ...scriptSettings, totalSeconds: scriptTotalSeconds }, ...(batchMode ? { batchPrompts } : {}) }).then(result => {
      if (!batchMode || result?.kind !== "batch") return;
      // Clear only submitted text; a new draft entered during a mode switch stays.
      setDrafts(previous => batchPrompts[0].trim() && previous.video === batchPrompts[0] ? { ...previous, video: "" } : previous);
      setAdditionalBatchPrompts(previous => previous.map((value, index) => batchPrompts[index + 1].trim() && value === batchPrompts[index + 1] ? "" : value));
    });
  };
  const submitLabel = batchMode ? batchCount ? `批量生成 ${batchCount} 条视频` : "批量生成视频" : mode === "video" ? videoCreationMode === "script" ? "生成脚本" : videoCreationMode === "agent" ? "发送给 Agent" : "生成视频" : mode === "image" ? "生成图片" : "发送创作想法";
  const renderResult = (result: WorkbenchResult, currentResult = false) => <article key={result.id} className={styles.creationResult}>
    <div className={styles.resultHeading}><strong>{getWorkbenchResultLabel(result)}</strong><div><span>{getWorkbenchResultStatus(result, creation.submittingSegments.some(key => key.startsWith(`${result.id}:`)))}</span>{currentResult && <button type="button" aria-label="收起这条创作结果，保留在制作记录" title="收起结果 · 保留制作记录" onClick={() => creation.dismissResult(result.id)}><X size={16} /></button>}</div></div>
    {result.prompt && !result.scriptPlan && !result.videos && <p className={styles.resultPrompt}>{result.prompt}</p>}
    {result.text && <div className={styles.resultText}>{result.text}</div>}
    {result.videos && <WorkbenchVideoBatchResult videos={result.videos} container={home} updatingId={creation.updatingId} onCancel={id => void creation.cancelVideo(id)} onRetry={id => void creation.retryVideo(id)} />}
    {result.scriptPlan && <VideoScriptResult result={result} container={home} submittingSegments={creation.submittingSegments} segmentErrors={creation.segmentErrors} updatingId={creation.updatingId} onGenerateSegment={index => void creation.generateScriptVideo(result.id, index)} onGenerateAll={() => void creation.generateAllScriptVideos(result.id)} onChangeVideoSettings={(index, settings) => creation.updateScriptVideoSettings(result.id, index, settings)} onCancelVideo={id => void creation.cancelVideo(id)} />}
    {result.imageUrls?.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" aria-label={`查看生成图片 ${index + 1}`}><img className={styles.resultImage} src={url} alt={`生成的商品图片 ${index + 1}`} /></a>)}
    {result.video && <VideoGenerationModel model={result.video.model} />}
    {result.video?.status === "submitted" && <p className={styles.resultProgress}><LoaderCircle size={16} className={styles.spinner} />视频正在制作，可以继续创作其他内容。<button type="button" disabled={Boolean(creation.updatingId)} onClick={() => void creation.cancelVideo(result.id)}>取消生成</button></p>}
    {result.video?.error && <p role="alert" className={styles.creationError}>{result.video.error}</p>}
    {result.video?.status === "failed" && <button type="button" className={styles.resultAction} disabled={Boolean(creation.updatingId)} onClick={() => void creation.retryVideo(result.id)}>重试生成</button>}
    {result.video?.status === "completed" && result.video.videoUrl && <><GeneratedVideo className={styles.resultVideo} src={result.video.videoUrl} controls playsInline preload="metadata" /><a className={styles.resultAction} href={`/api/videos/download?id=${encodeURIComponent(result.id)}`}>下载视频</a></>}
    {result.kind === "script" && result.text && <button type="button" className={styles.resultAction} onClick={() => { chooseMode("video"); chooseVideoCreationMode("video"); updatePrompt("video", result.text!.slice(0, 6000)); textarea.current?.focus(); }}>用此脚本制作视频</button>}
  </article>;
  return <div ref={home} className={styles.home}>
    <section className={styles.create} aria-labelledby="workbench-heading">
      <h1 id="workbench-heading">今天，<span>想创作什么？</span></h1>
      <div className={styles.modes} role="tablist" aria-label="创作模式">
        {modes.map((item, index) => <button key={item.id} id={`workbench-tab-${item.id}`} type="button" role="tab" aria-selected={mode === item.id} aria-controls="workbench-composer" tabIndex={mode === item.id ? 0 : -1} onClick={() => chooseMode(item.id)} onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? modes.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + modes.length) % modes.length;
          chooseMode(modes[next].id);
          event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
        }}><item.icon size={16} />{item.label}</button>)}
      </div>
      <form id="workbench-composer" className={`${styles.composer} ${mode === "video" ? styles.videoComposer : ""}`} role="tabpanel" aria-labelledby={`workbench-tab-${mode}`} onKeyDownCapture={() => setVideoPointerFocus(false)} onSubmit={event => { event.preventDefault(); continueCreation(); }}>
        <div className={styles.composerInput}>
          <>
            <input ref={referenceInput} type="file" accept="image/*" multiple hidden aria-label="选择本地参考图片" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void addReferenceImages(files); }} />
            {referenceImages.length > 0 && <div className={styles.referenceStack} data-reduce-motion={reduceMotion} onMouseLeave={() => setPreviewImageId(null)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPreviewImageId(null); }}>
              {previewImage && <div className={styles.referenceZoom} role="status"><img src={previewImage.dataUrl} alt={`预览 ${previewImage.name}`} /><span>{previewImage.name}</span></div>}
              <div className={styles.referenceTray} role="group" aria-label={`已选择 ${referenceImages.length} 张参考图片`}>
                {referenceImages.map(image => <div key={image.id} className={styles.referenceCard} data-active={previewImageId === image.id} onMouseEnter={() => setPreviewImageId(image.id)}>
                  <button type="button" className={styles.referenceThumbnail} aria-label={`预览 ${image.name}`} onFocus={() => setPreviewImageId(image.id)} onClick={() => setPreviewImageId(image.id)}><img src={image.dataUrl} alt={image.name} /></button>
                  <button type="button" className={styles.referenceRemove} aria-label={`移除 ${image.name}`} onFocus={() => setPreviewImageId(image.id)} onClick={() => { creation.archiveCurrentResults(); setPreviewImageId(null); setReferenceImages(current => current.filter(item => item.id !== image.id)); }}><X size={12} /></button>
                </div>)}
              </div>
            </div>}
          </>
          {batchMode ? <VideoBatchComposer prompts={batchPrompts} onPromptChange={updateBatchPrompt} container={home} inputRef={textarea} disabled={creation.busy} /> : <textarea ref={textarea} aria-label={`${current.label}创作想法`} placeholder={mode === "video" ? videoCreationMode === "script" ? scriptSettings.type === "tvc" ? "上传产品信息图，设置总时长，可选填广告要求；留空由 AI 策划。输出完整图生视频提示词，超过 15 秒另附拆分版本…" : "上传产品图，选择类型与视频设置即可生成脚本；要求可留空。也可补充风格或指定“每段 10 秒”…" : videoCreation.placeholder : current.placeholder} value={drafts[mode]} maxLength={6000} onChange={event => updatePrompt(mode, event.target.value)} />}
        </div>
        {referenceError && <p className={styles.referenceError} role="alert">{referenceError}</p>}
        {referenceImages.length > 0 && <p className={styles.referenceStatus} role="status">已上传 {referenceImages.length} / {PRODUCT_REFERENCE_MAX_COUNT} 张产品图片。{referenceImages.some(image => (image.originalSizeBytes ?? image.sizeBytes) > image.sizeBytes) ? "大图已自动优化上传副本，尽量保留产品细节与文字，支持透明背景，不修改原文件。" : referenceImages.length === PRODUCT_REFERENCE_MAX_COUNT ? "已达到本次上传数量上限。" : "可继续添加产品细节图与参数图。"}</p>}
        <div className={styles.composerBar}>
          <button type="button" className={styles.material} aria-label="上传本地参考图片" aria-busy={readingImages} title={readingImages ? "正在处理图片…" : `上传本地图片 · 已添加 ${referenceImages.length} / ${PRODUCT_REFERENCE_MAX_COUNT} 张，单张原图不超过 50 MB`} disabled={readingImages} onClick={() => referenceInput.current?.click()}>{readingImages ? <LoaderCircle size={18} className={styles.spinner} aria-hidden="true" /> : <Paperclip size={18} strokeWidth={1.8} aria-hidden="true" />}</button>
        {mode === "video" ? <div className={`${styles.videoSettings} ${videoCreationMode === "script" ? styles.scriptSettings : ""}`} role="group" aria-label="视频创作参数" data-pointer-focus={videoPointerFocus} onPointerDownCapture={() => setVideoPointerFocus(true)}>
          <Menu.Root modal={false}>
            <Menu.Trigger type="button" className={styles.creationModeTrigger} aria-label={`创作方式：${videoCreation.label}`}><VideoCreationIcon size={17} aria-hidden="true" /><span>{videoCreation.label}</span><ChevronDown size={13} className={styles.creationModeChevron} aria-hidden="true" /></Menu.Trigger>
            <Menu.Portal container={home} className={styles.creationModePortal}>
              <Menu.Positioner side="bottom" align="start" sideOffset={10} collisionPadding={{ top: 106, bottom: 16, left: 16, right: 16 }} positionMethod="fixed" className={styles.creationModePositioner}>
                <Menu.Popup className={styles.creationModePopup} aria-label="选择创作方式">
                  <Menu.Group>
                    <Menu.GroupLabel className={styles.creationModeHeading}>选择创作方式</Menu.GroupLabel>
                    <Menu.RadioGroup value={videoCreationMode} onValueChange={(value: VideoCreationMode) => chooseVideoCreationMode(value)}>
                      {videoCreationModes.map(item => {
                        const Icon = videoCreationIcons[item.id];
                        return <Menu.RadioItem key={item.id} value={item.id} closeOnClick label={item.label} className={styles.creationModeItem}>
                          <span className={styles.creationModeIcon}><Icon size={19} strokeWidth={1.7} aria-hidden="true" /></span>
                          <span className={styles.creationModeCopy}><strong>{item.label}</strong><small>{item.description}</small></span>
                          <Menu.RadioItemIndicator className={styles.creationModeCheck}><Check size={16} aria-hidden="true" /></Menu.RadioItemIndicator>
                        </Menu.RadioItem>;
                      })}
                    </Menu.RadioGroup>
                  </Menu.Group>
                  <div className={styles.creationModeFooter}>切换保留输入 · 批量视频保留在本次会话</div>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {videoCreationMode === "agent" ? <span className={styles.agentToolbarHint}>对话梳理创意与制作步骤</span> : videoCreationMode === "script" ? <>
            <VideoScriptTypePicker value={scriptSettings.type} onChange={type => updateScriptSettings({ type })} container={home} disabled={creation.busy} />
            <VideoScriptDurationPicker value={scriptTotalSeconds} onChange={totalSeconds => updateScriptSettings({ totalSeconds })} container={home} disabled={creation.busy} />
            <span className={`${styles.agentToolbarHint} ${styles.scriptToolbarHint}`}>{scriptSettings.type === "tvc" ? "产品图分析 → 卖点提炼 → TVC 广告提示词" : "GPT 创意导演 · 默认每段 15 秒"}</span>
          </> : <>
            <VideoModelPicker value={videoSettings.model} hasImages={referenceImages.length > 0} hasVideos={false} onChange={model => updateVideoSettings(adaptVideoModelSettings(model, videoSettings))} disabled={creation.busy} onOpen={() => {}} />
            <VideoOutputSettings settings={videoSettings} onChange={change => updateVideoSettings(change)} container={home} pointerFocus={videoPointerFocus} disabled={creation.busy} hasImages={referenceImages.length > 0} hasVideos={false} />
          </>}
        </div> : null}
          <button type="submit" className={styles.continue} disabled={readingImages || creation.busy} data-ready={batchMode ? batchCount > 0 : Boolean(drafts[mode].trim()) || referenceImages.length > 0} aria-label={creation.busy ? "正在处理…" : submitLabel} aria-busy={creation.busy} title={creation.busy ? "正在处理…" : submitLabel}>{creation.busy ? <LoaderCircle size={19} className={styles.spinner} aria-hidden="true" /> : <SendHorizontal size={19} strokeWidth={1.8} aria-hidden="true" />}</button>
        </div>
        {mode === "video" && videoCreationMode === "script" && scriptSettings.type === "custom" && <label className={styles.scriptCustomType}>
          <span>自定义类型</span>
          <input type="text" aria-label="自定义脚本类型" placeholder="例如：品牌纪录片、剧情短片、产品教程" value={scriptSettings.customType} maxLength={100} required disabled={creation.busy} onChange={event => updateScriptSettings({ customType: event.target.value })} />
        </label>}
      </form>
      <p className={styles.hint} data-idle-chat={mode === "chat" && !creation.busy} role="status">{creation.busy ? mode === "video" && videoCreationMode === "script" && scriptSettings.type === "tvc" ? "正在分析产品图片、提炼卖点并编写 TVC 广告与分镜，请稍候…" : `${submitLabel}中，请稍候…` : batchMode ? "每条提示词生成一条视频，共用上方参考图片与所选参数；空白条目跳过。同批视频在同一张画布制作，按实际提交数量消耗额度。" : mode === "video" ? videoCreationMode === "script" ? `总时长 ${scriptTotalSeconds} 秒，${scriptSettings.type === "tvc" ? scriptTotalSeconds > 15 ? "先分析图片卖点，再输出分镜与完整提示词，另附每段最多 15 秒的拆分版本" : "先分析图片卖点，再输出分镜与完整提示词，无需拆分" : "默认每段 15 秒"}。上传产品图后要求可留空，也可指定市场、字幕与旁白语言；最多 ${PRODUCT_REFERENCE_MAX_COUNT} 张。生成脚本不会自动生成视频。` : videoCreationMode === "agent" ? "在工作台继续对话，完善创意与制作步骤。" : "开始生成后，进度与视频将在下方展示。" : mode === "image" ? "开始生成后，图片结果将在下方展示。" : "直接发送想法，在工作台继续对话。"}</p>
      {creation.error && <p className={styles.creationError} role="alert">{creation.error}</p>}
      {creation.pollError && <p className={styles.creationError} role="status">{creation.pollError}</p>}
      {visibleResults.length > 0 && <section className={styles.creationResults} aria-label="当前创作结果">
        <p className={styles.currentResultNote}>{batchMode ? "本次会话的批量视频 · 可继续输入提示词" : "当前结果 · 修改输入后自动收进制作记录"}</p>
        {visibleResults.map(result => renderResult(result, true))}
      </section>}
      <div className={styles.shortcuts} role="group" aria-label="常用创作工具">
        {shortcuts.map(item => <button key={item.id} aria-label={item.title} title={item.desc} onClick={() => {
          if (item.id === "video" || item.id === "image") { chooseMode(item.id); textarea.current?.focus({ preventScroll: true }); return; }
          onLaunch(item.id);
        }}><item.icon size={18} strokeWidth={1.7} /><span>{item.title}</span></button>)}
        <button ref={historyButton} type="button" aria-label="制作记录" title="查看制作记录" aria-expanded={historyOpen} aria-controls={historyId} onClick={() => setHistoryRevision(historyOpen ? null : creation.draftRevision)}><History size={18} strokeWidth={1.7} /><span>制作记录</span></button>
      </div>
      <WorkbenchCreationHistory key={creation.draftRevision} id={historyId} open={historyOpen} onClose={() => { setHistoryRevision(null); historyButton.current?.focus({ preventScroll: true }); }} results={creation.results} submittingSegments={creation.submittingSegments} warning={creation.historyWarning} renderResult={result => renderResult(result)} />
    </section>
    <section className={styles.examples} aria-labelledby="workbench-examples">
      <button className={styles.allTools} onClick={onAllTools}>查看全部工具<ArrowUpRight size={13} /></button>
      <div className={styles.sectionHeading}><h2 id="workbench-examples">找一点灵感</h2><div className={styles.referenceTabs} role="group" aria-label="灵感内容"><button type="button" aria-pressed={referenceView === "cases"} onClick={() => setReferenceView("cases")}>图片案例<span>{generationCases.length}</span></button><button type="button" aria-pressed={referenceView === "directions"} onClick={() => setReferenceView("directions")}>创作方向<span>{cases.length}</span></button></div></div>
      {referenceView === "cases" && active && <StudioImageCaseLibrary variant="inspiration" favorites={favorites} onToggleFavorite={onToggleFavorite} />}
      {referenceView === "directions" && <>
      <div className={styles.filters} role="group" aria-label="参考案例分类">{filters.map(item => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}</div>
      <div className={styles.caseGrid}>{visibleCases.map(item => <button key={item.title} className={styles.caseCard} data-reference={item.index} onClick={() => {
        if (item.index >= 0) onReference(item.index);
        else {
          chooseMode("video");
          updatePrompt("video", item.prompt);
          textarea.current?.focus({ preventScroll: true });
          textarea.current?.scrollIntoView({ block: "center", behavior: reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      }}><div className={styles.caseImage}><img src={item.image} alt={`${item.title}风格参考`} loading="lazy" /><span>{item.category === "视频参考" ? "填入创作方向" : "查看创作方向"}<ArrowUpRight size={14} /></span></div><div className={styles.caseCaption}><strong>{item.title}</strong><small>{item.label}</small></div></button>)}</div>
      <p className={styles.referenceNote}>风格参考，不会自动生成或复制案例中的产品。</p>
      </>}
    </section>
    <details className={styles.recent}>
      <summary><span><FolderOpen size={16} />最近作品<small>{recordCount} 件已保存</small></span><ChevronDown size={16} /></summary>
      <div className={styles.recentContent}>{recent}<button className={styles.library} onClick={onLibrary}>查看全部作品<ArrowUpRight size={15} /></button></div>
    </details>
  </div>;
}
