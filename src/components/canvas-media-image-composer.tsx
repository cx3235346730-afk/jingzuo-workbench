"use client";

import { ArrowUp, Bot, LoaderCircle, Maximize2, Sparkles } from "lucide-react";
import { CanvasGptModelPicker } from "./canvas-gpt-model-picker";
import { CanvasImageNodeComposer } from "./canvas-image-node-composer";
import type { CanvasTextReference } from "@/lib/canvas-models";
import type { CanvasComposerSize } from "@/lib/canvas-composer-size";
import { canvasImageMentionError, type CanvasImageMention } from "@/lib/canvas-image-mentions";
import { getCanvasMediaEditReferences, type CanvasEditReference } from "@/lib/canvas-node-interactions";
import styles from "./canvas-media-image-composer.module.css";

export type CanvasMediaImageData = {
  modelKey?: string;
  analysisModelKey?: string;
  composerSize?: CanvasComposerSize;
  source?: string; fileName?: string; mimeType?: string; prompt?: string; promptImageMentions?: CanvasImageMention[]; imageRatio?: string; imageResolution?: "1k" | "2k" | "4k";
  status?: "idle" | "running" | "submitted" | "completed" | "error"; error?: string; imageWarning?: string; analysis?: string; promptJobId?: string; promptOptimizationError?: string; optimizedPrompt?: string;
};

/** Share the editor frame without silently changing the uploaded-image generation provider. */
export function CanvasMediaImageComposer({ nodeId = "uploaded-image", data, editReferences, textReferences = [], onPatch, onAnalyze, onGenerate, onOptimize, onPreview }: {
  nodeId?: string;
  data: CanvasMediaImageData;
  editReferences?: CanvasEditReference[];
  textReferences?: CanvasTextReference[];
  onPatch: (patch: Partial<CanvasMediaImageData>) => void;
  onAnalyze: () => void;
  onGenerate: () => void;
  onOptimize: () => void;
  onPreview: (id: string) => void;
}) {
  const busy = data.status === "running" || data.status === "submitted";
  const ratio = data.imageRatio ?? "1:1";
  const resolution = data.imageResolution ?? "2k";
  const imageReferences = editReferences ?? getCanvasMediaEditReferences(nodeId, data, []);
  const hasInstruction = Boolean(data.prompt?.trim() || textReferences.some(ref => ref.text));
  const linked = imageReferences.length > 1;
  const mentionError = canvasImageMentionError(data.prompt ?? "", data.promptImageMentions, imageReferences);
  return <CanvasImageNodeComposer
    kindLabel="图片"
    prompt={data.prompt ?? ""}
    composerSize={data.composerSize}
    onComposerSizeChange={composerSize => onPatch({ composerSize })}
    onPromptChange={prompt => onPatch({ prompt })}
    imageReferences={imageReferences}
    textReferences={textReferences}
    onPreviewText={onPreview}
    editTargetId={linked ? nodeId : undefined}
    imageMentions={data.promptImageMentions}
    onPromptMentionChange={(prompt, promptImageMentions) => onPatch({ prompt, promptImageMentions })}
    placeholder={linked ? "描述要怎样修改当前图片，例如：把背景换成参考图里的海边，保留人物和构图" : "描述二次创作要求，输入 @ 引用上传的图片"}
    busy={busy}
    modelControl={<CanvasGptModelPicker kind="image" label="图片编辑模型" value={data.modelKey} disabled={busy} onChange={modelKey => onPatch({ modelKey })} />}
    settingsSummary={`${ratio} · ${resolution.toUpperCase()} · 1张`}
    settings={<><h3>图片设置</h3><fieldset disabled={busy}>
      <div>图片分析模型<CanvasGptModelPicker kind="text" label="图片分析模型" value={data.analysisModelKey} disabled={busy} onChange={analysisModelKey => onPatch({ analysisModelKey })} /></div>
      <label>画面比例<select aria-label="画面比例" value={ratio} onChange={event => onPatch({ imageRatio: event.target.value })}>{["1:1", "16:9", "9:16", "4:3", "3:4"].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
      <label>分辨率<select aria-label="分辨率" value={resolution} onChange={event => onPatch({ imageResolution: event.target.value as "1k" | "2k" | "4k" })}>{["1k", "2k", "4k"].map(value => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label>
    </fieldset><p>沿用网站图片编辑接口，每次生成 1 张关联的新图片，原图保持不变。确认后手动生成，使用账户额度。</p></>}
    referenceCount={imageReferences.length}
    referenceLabel={linked ? `${imageReferences.length - 1} 张参考图 · 1 张待修改图` : "原图参考"}
    references={imageReferences.map(image => <div key={image.id} className={styles.reference}>
      {/* eslint-disable-next-line @next/next/no-img-element -- A local uploaded data-URL thumbnail does not use image optimization. */}
      <img src={image.source} alt={image.id === nodeId ? "二次创作原图" : "参考图"} width={44} height={44} />
      <span title={image.name}>{linked && (image.id === nodeId ? "待修改图 · " : "参考图 · ")}{image.name}</span><button type="button" aria-label={image.id === nodeId ? "查看二次创作原图" : `查看参考图 ${image.name}`} onClick={() => onPreview(image.id)}><Maximize2 size={15} /></button>
    </div>)}
    optimizeAction={<><button type="button" aria-label="优化提示词" title="优化提示词（使用账户额度）" disabled={busy || Boolean(data.promptJobId) || !hasInstruction} onClick={onOptimize}>{data.promptJobId ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}</button><button type="button" aria-label="分析图片" title="分析原图（使用账户额度）" disabled={busy || !data.source || Boolean(mentionError)} onClick={onAnalyze}><Bot size={16} /></button></>}
    generateAction={<button type="button" data-generate="true" aria-label={busy ? "图片处理中" : "生成新图片"} title="基于原图生成新图片（使用账户额度）" disabled={busy || Boolean(data.promptJobId) || !data.source || !hasInstruction || Boolean(mentionError)} onClick={onGenerate}>{busy ? <LoaderCircle size={18} className="animate-spin" /> : <ArrowUp size={20} />}</button>}
    extraSettings={<>{data.analysis && <details><summary>图片分析结果</summary><p className={styles.result}>{data.analysis}</p></details>}{data.optimizedPrompt && data.optimizedPrompt !== data.prompt && <details><summary>优化建议</summary><p className={styles.result}>{data.optimizedPrompt}</p><button type="button" disabled={busy} onClick={() => onPatch({ prompt: data.optimizedPrompt, promptOptimizationError: undefined })}>使用优化结果</button></details>}</>}
    notice={<>{busy && <p role="status">正在处理图片，请保持页面开启。</p>}{(data.error || data.promptOptimizationError) && <p role="alert" className={styles.error}>{data.error || data.promptOptimizationError}</p>}{mentionError && <p role="status">{mentionError}</p>}{data.imageWarning && <p role="status">{data.imageWarning}</p>}</>}
  />;
}
