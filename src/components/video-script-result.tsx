"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Check, ChevronDown, Copy, LoaderCircle, Maximize2, Video, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { getVideoScriptTypeLabel } from "@/lib/video/script-plan";
import { getGptModelLabel } from "@/lib/ai/model-defaults";
import { getScriptVideoBlockReason, getScriptVideoSettings, getScriptVideoModules, getScriptVideoModuleTitle, hasIndependentScriptFullVideo } from "@/lib/workbench-script-video";
import type { VideoComposerSettings } from "@/lib/video/composer-settings";
import type { WorkbenchResult } from "@/lib/workbench-creation";
import { getVideoGenerationLabel } from "@/lib/video/generation-status";
import { getVideoModelOption, libtvVideoModels } from "@/lib/video/model-catalog";
import { VideoOutputSettings } from "./video-output-settings";
import { GeneratedVideo } from "./generated-video";
import { VideoSelectionTarget } from "./video-selection-area";
import { TvcScriptAnalysis } from "./tvc-script-analysis";
import styles from "./studio-workbench-home.module.css";
import previewStyles from "./video-script-result.module.css";

async function copyPrompt(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); return; } catch { /* Use the selection fallback on LAN browsers. */ }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.className = styles.clipboardField;
  field.setAttribute("readonly", "");
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try { copied = document.execCommand("copy"); } finally { field.remove(); focused?.focus({ preventScroll: true }); }
  if (!copied) throw new Error("复制未成功，请选中下方提示词手动复制。");
}

function getModuleTitle(result: WorkbenchResult, index: number) {
  return getScriptVideoModuleTitle(result, index);
}

function getDisplaySettings(result: WorkbenchResult, index: number): VideoComposerSettings {
  const settings = getScriptVideoSettings(result, index);
  const video = result.scriptVideos?.[index];
  if (!video || video.status === "cancelled") return settings;
  const model = libtvVideoModels.find(option => option.value === video.model || option.label === video.model);
  return { ...settings, model: model?.value ?? settings.model, duration: video.duration, ratio: video.ratio, quality: video.quality ?? settings.quality };
}

/** The prompt and production information are only presented in the enlarged view. */
export function ScriptVideoInformation({ result, index }: { result: WorkbenchResult; index: number }) {
  const plan = result.scriptPlan!;
  const segment = getScriptVideoModules(result).find(item => item.index === index);
  const settings = getDisplaySettings(result, index);
  const values = [
    ["视频模型", getVideoModelOption(settings.model)?.label ?? result.scriptVideos?.[index]?.model ?? settings.model],
    ["生成时长", settings.duration], ["画面比例", settings.ratio === "adaptive" ? "Auto（预览 9:16）" : settings.ratio],
    ["清晰度", settings.quality.toUpperCase()],
    ["脚本编排", segment ? `${segment.startSeconds}–${segment.endSeconds} 秒` : `0–${plan.totalSeconds} 秒 · ${plan.segments.length} 段视频`],
    ["参考素材", `${result.scriptSource?.referenceImageCount ?? 0} 张产品图`],
  ];
  return <>
    <dl className={previewStyles.information}>{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {segment?.purpose && <section className={previewStyles.detailSection}><h3>创作说明</h3><p>{segment.purpose}</p></section>}
    <section className={previewStyles.detailSection}><h3>{index === 0 ? "完整成片提示词" : "视频提示词"}</h3><div className={previewStyles.prompt} tabIndex={0} aria-label={index === 0 ? "完整成片可复制提示词" : `第 ${index} 段可复制提示词`}>{index === 0 ? plan.fullPrompt : segment?.prompt}</div></section>
    {segment && settings.duration !== `${segment.durationSeconds}s` && <p className={previewStyles.note}>生成时长按视频设置中的 {settings.duration} 提交，并按所选时长调整节奏；提示词仍保留原脚本的 {segment.durationSeconds} 秒编排。</p>}
    {index === 0 && <p className={previewStyles.note}>此模块使用完整提示词和原始参考图，一次生成一条完整视频；设置仅应用于成片，不修改第1段、第2段。</p>}
  </>;
}

export function VideoScriptResult({ result, container, submittingSegments, segmentErrors, updatingId, onGenerateSegment, onGenerateAll, onChangeVideoSettings, onCancelVideo }: {
  result: WorkbenchResult;
  container: RefObject<HTMLElement | null>;
  submittingSegments: string[];
  segmentErrors: Record<string, string>;
  updatingId: string | null;
  onGenerateSegment: (index: number) => void;
  onGenerateAll: () => void;
  onChangeVideoSettings: (index: number, settings: Partial<VideoComposerSettings>) => void;
  onCancelVideo: (id: string) => void;
}) {
  const plan = result.scriptPlan!;
  const completeTvc = plan.scriptSettings?.type === "tvc" && Boolean(plan.fullPrompt);
  const shortTvc = completeTvc && plan.totalSeconds <= 15;
  const independentFull = hasIndependentScriptFullVideo(result);
  const modules = getScriptVideoModules(result);
  const batchIndexes = plan.segments.filter(segment => {
    const video = result.scriptVideos?.[segment.index];
    return (!video || video.status === "cancelled") && !getScriptVideoBlockReason(result, segment.index);
  }).map(segment => segment.index);
  const batchSubmitting = batchIndexes.some(index => submittingSegments.includes(`${result.id}:${index}`));
  const id = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  const detailsContainer = useRef<HTMLDivElement>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [copiedSegment, setCopiedSegment] = useState<number | null>(null);
  const [copyError, setCopyError] = useState("");
  const renderVideoSettings = (index: number, disabled: boolean, inDialog = false) => <VideoOutputSettings settings={getScriptVideoSettings(result, index)} onChange={settings => onChangeVideoSettings(index, settings)} container={inDialog ? detailsContainer : container} pointerFocus={false} disabled={disabled} triggerLabel="视频设置" triggerClassName={previewStyles.settingsButton} durationLabel={index === 0 ? "成片生成时长" : "本段生成时长"} hasImages={(result.scriptSource?.referenceImageCount ?? 0) > 0} hasVideos={false} />;
  const segmentState = (index: number) => {
    const video = result.scriptVideos?.[index];
    const submitting = submittingSegments.includes(`${result.id}:${index}`);
    const pending = video?.status === "submitted";
    const completed = video?.status === "completed";
    return { video, submitting, pending, completed, retry: video?.status === "failed" || video?.status === "cancelled", blockReason: getScriptVideoBlockReason(result, index), settings: getDisplaySettings(result, index) };
  };
  const renderGenerateButton = (index: number, centered = false) => {
    const { submitting, pending, completed, retry, blockReason } = segmentState(index);
    const busy = submitting || pending;
    const done = completed;
    return <button type="button" className={`${previewStyles.action} ${centered ? previewStyles.centerButton : ""}`} disabled={busy || done || Boolean(blockReason)} aria-busy={busy} aria-label={`${retry ? "重试生成" : "一键生成"}${index === 0 ? getModuleTitle(result, 0) : shortTvc ? "完整 TVC 视频" : `第 ${index} 段视频`}`} title={blockReason ?? "按提示词、原始产品图和所选参数直接提交 LibTV（会消耗 LibTV 额度）"} onClick={() => onGenerateSegment(index)}>
      {busy ? <LoaderCircle size={17} className={previewStyles.spinner} aria-hidden="true" /> : done ? <Check size={17} aria-hidden="true" /> : <Video size={17} aria-hidden="true" />}
      {submitting ? "正在提交…" : busy ? "生成中…" : done ? "已生成" : retry ? "重试生成视频" : "生成视频"}
    </button>;
  };
  const renderCopyButton = (index: number) => <button type="button" className={previewStyles.action} aria-label={index === 0 ? `复制${getModuleTitle(result, 0)}提示词` : shortTvc ? "复制完整 TVC 提示词" : `复制第 ${index} 段提示词`} onClick={() => {
    const prompt = index === 0 ? plan.fullPrompt! : plan.segments.find(segment => segment.index === index)!.prompt;
    setCopyError("");
    void copyPrompt(prompt).then(() => setCopiedSegment(index)).catch(error => setCopyError(error instanceof Error ? error.message : "复制失败。"));
  }}>{copiedSegment === index ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copiedSegment === index ? "已复制" : index === 0 || shortTvc ? "复制完整提示词" : "复制提示词"}</button>;
  const selected = selectedIndex === null ? null : segmentState(selectedIndex);
  return <div className={previewStyles.result}>
    <p className={styles.scriptSummary}>脚本总时长 {plan.totalSeconds} 秒<span>{independentFull ? `1条完整成片 · ${plan.segments.length}个分段版本` : shortTvc ? "完整视频提示词" : `${plan.segments.length} 段视频提示词`}</span>{plan.scriptSettings && <span>{getVideoScriptTypeLabel(plan.scriptSettings)}</span>}</p>
    <Dialog.Root open={selectedIndex !== null} triggerId={selectedIndex === null ? null : `${id}-${selectedIndex}`} onOpenChange={open => { if (!open) { setSelectedIndex(null); setCopyError(""); } }}>
      {!independentFull && !completeTvc && batchIndexes.length > 1 && <div className={previewStyles.toolbar}>
        <button type="button" className={previewStyles.action} disabled={batchSubmitting} aria-busy={batchSubmitting} title={`一次提交 ${batchIndexes.length} 个片段，在同一张 LibTV 画布生成，会消耗 ${batchIndexes.length} 个视频任务的额度`} onClick={onGenerateAll}>{batchSubmitting ? <LoaderCircle size={15} className={previewStyles.spinner} aria-hidden="true" /> : <Video size={15} aria-hidden="true" />}{batchSubmitting ? "正在批量提交…" : `一键生成全部 ${batchIndexes.length} 段`}</button>
      </div>}
      <ol className={previewStyles.grid} aria-label={shortTvc ? "完整 TVC 提示词" : "分段视频提示词"}>
      {modules.map(segment => {
        const key = `${result.id}:${segment.index}`;
        const { video, submitting, pending, completed, blockReason, settings } = segmentState(segment.index);
        const status = submitting ? "正在提交" : video ? getVideoGenerationLabel(video) : "脚本已就绪 · 待生成";
        return <VideoSelectionTarget key={segment.index} as="li" className={previewStyles.tile} ids={completed && video?.videoUrl ? [video.id] : []} label={`选择${getModuleTitle(result, segment.index)}视频：${segment.title}`}>
          <Dialog.Trigger id={`${id}-${segment.index}`} type="button" className={previewStyles.openModule} aria-label={`放大查看${segment.index === 0 ? getModuleTitle(result, 0) : shortTvc ? "完整 TVC 视频" : `第 ${segment.index} 段视频`}的提示词与视频设置`} onClick={() => setSelectedIndex(segment.index)} />
          <div className={previewStyles.frame} data-script-video-ratio={settings.ratio}>
            {completed && video?.videoUrl && <GeneratedVideo className={previewStyles.thumbnail} src={video.videoUrl} muted playsInline preload="metadata" aria-hidden="true" />}
            <span className={previewStyles.status} role="status">{pending || submitting ? <LoaderCircle size={14} className={previewStyles.spinner} aria-hidden="true" /> : completed ? <Check size={14} aria-hidden="true" /> : <Video size={14} aria-hidden="true" />}{status}</span>
            <Maximize2 className={previewStyles.expandIcon} size={17} aria-hidden="true" />
            {completed ? <span className={previewStyles.viewCompleted}><Video size={21} aria-hidden="true" />点击放大播放</span> : renderGenerateButton(segment.index, true)}
            <span className={previewStyles.hint}>点击空白处查看提示词与参数</span>
          </div>
          <div className={previewStyles.footer}>
            <h3>{getModuleTitle(result, segment.index)}</h3>
            <p>{getVideoModelOption(settings.model)?.label ?? settings.model}</p>
            <p>脚本 {segment.startSeconds}–{segment.endSeconds} 秒 · 生成 {settings.duration}</p>
            <div className={previewStyles.settingsRow}>{renderVideoSettings(segment.index, submitting || Boolean(video && video.status !== "cancelled"))}<span>{settings.ratio === "adaptive" ? "Auto" : settings.ratio} · {settings.quality.toUpperCase()}</span></div>
            {pending && video && <button type="button" className={previewStyles.action} disabled={updatingId === video.id} onClick={() => onCancelVideo(video.id)}>{updatingId === video.id ? "正在取消…" : "取消生成"}</button>}
            {completed && video?.videoUrl && <a className={previewStyles.action} href={`/api/videos/download?id=${encodeURIComponent(video.id)}`}>下载本段视频</a>}
            {blockReason && (!video || video.status === "cancelled") && <p className={previewStyles.note}>{blockReason}</p>}
            {(segmentErrors[key] || video?.error) && <p role="alert" className={previewStyles.note}>{segmentErrors[key] || video?.error}</p>}
          </div>
        </VideoSelectionTarget>;
      })}
      </ol>
      <Dialog.Portal container={container} className={previewStyles.portal}>
        <Dialog.Backdrop className={previewStyles.backdrop} />
        <Dialog.Popup ref={detailsContainer} className={previewStyles.popup} initialFocus={closeButton}>
          <div className={previewStyles.heading}><Dialog.Title className={previewStyles.title}>{selectedIndex === null ? "视频详情" : getModuleTitle(result, selectedIndex)}</Dialog.Title><Dialog.Close ref={closeButton} type="button" className={previewStyles.close} aria-label="关闭脚本视频详情"><X size={20} aria-hidden="true" /></Dialog.Close></div>
          <Dialog.Description className={previewStyles.note}>查看提示词、创作信息与视频设置</Dialog.Description>
          {selected && selectedIndex !== null && <div className={previewStyles.detailBody} data-completed={selected.completed}>
            <div className={previewStyles.detailMedia}>
              <div className={previewStyles.detailFrame} data-script-video-ratio={selected.settings.ratio}>
                {selected.completed && selected.video?.videoUrl ? <GeneratedVideo className={previewStyles.player} src={selected.video.videoUrl} controls playsInline preload="metadata" exclusivePreview aria-label={`${getModuleTitle(result, selectedIndex)}生成视频`} /> : <div className={previewStyles.detailPlaceholder}><Video size={28} aria-hidden="true" /><span role="status">{selected.submitting ? "正在提交" : selected.video ? getVideoGenerationLabel(selected.video) : "脚本已就绪 · 待生成"}</span>{renderGenerateButton(selectedIndex)}</div>}
              </div>
            </div>
            <div className={previewStyles.dialogControls}>
              <div className={previewStyles.dialogActions}>{renderVideoSettings(selectedIndex, selected.submitting || Boolean(selected.video && selected.video.status !== "cancelled"), true)}{renderCopyButton(selectedIndex)}
                {selected.pending && selected.video && <button type="button" className={previewStyles.action} disabled={updatingId === selected.video.id} onClick={() => onCancelVideo(selected.video!.id)}>{updatingId === selected.video.id ? "正在取消…" : "取消生成"}</button>}
                {selected.completed && selected.video?.videoUrl && <a className={previewStyles.action} href={`/api/videos/download?id=${encodeURIComponent(selected.video.id)}`}>下载本段视频</a>}
              </div>
              {(copyError || selected.video?.error || segmentErrors[`${result.id}:${selectedIndex}`]) && <p role="alert" className={previewStyles.note}>{copyError || selected.video?.error || segmentErrors[`${result.id}:${selectedIndex}`]}</p>}
              {selected.blockReason && <p className={previewStyles.note}>{selected.blockReason}</p>}
            </div>
            <div className={previewStyles.detailInformation}><ScriptVideoInformation result={result} index={selectedIndex} /></div>
          </div>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
    <p className={styles.scriptVideoNote}>{independentFull ? "成片与分段是同一脚本的两种制作方式，可任选模块单独生成；每次使用对应提示词、原始产品图和本模块的视频设置，分别消耗 LibTV 额度。分段不会自动合成。" : shortTvc ? "点击生成视频将按完整提示词、分析时的产品素材与所选视频设置制作整支广告，并消耗 LibTV 额度。" : "批量生成会把同一脚本的所有片段放在同一张 LibTV 画布；仍可单独生成或重试某一段。多个片段不会自动合成为完整视频。"}</p>
    <details className={styles.scriptDetails} aria-label="脚本详细信息">
      <summary><span>查看分析、分镜与其他详细信息</span><ChevronDown size={16} aria-hidden="true" /></summary>
      <div className={styles.scriptDetailsContent}>
        <p className={styles.scriptSummary}>分析模型：{getGptModelLabel(plan.model)}{!shortTvc && <span>{completeTvc ? "每段最多 15" : `单段 ${plan.segmentSeconds}`} 秒</span>}</p>
        {completeTvc && plan.productAnalysis && <TvcScriptAnalysis plan={plan} />}
        <div className={styles.scriptAnalysis}>
          {result.prompt && <section><h3>原始制作要求</h3><p>{result.prompt}</p></section>}
          {!plan.productAnalysis && <section><h3>{completeTvc ? "TVC 广告卖点分析" : "创意分析"}</h3><p>{plan.analysis}</p></section>}
          <section><h3>核心创意与视觉方向</h3><p>{plan.creativeDirection}</p></section>
          <section><h3>{shortTvc ? "产品一致性与声画执行" : "统一设定与片段衔接"}</h3><p>{plan.continuity}</p></section>
          {!shortTvc && plan.segments.some(segment => segment.purpose) && <section><h3>片段创作说明</h3><ol className={styles.scriptSegmentNotes}>{plan.segments.filter(segment => segment.purpose).map(segment => <li key={segment.index}><strong>第 {segment.index} 段 · {segment.title}</strong><p>{segment.purpose}</p></li>)}</ol></section>}
          {completeTvc && !shortTvc && <section><h3>完整提示词与拆分版本</h3><p>完整提示词覆盖整支广告，拆分版本用于分段生成同一支广告。</p></section>}
        </div>
      </div>
    </details>
  </div>;
}
