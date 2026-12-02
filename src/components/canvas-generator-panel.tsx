"use client";
import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowDown, ArrowUp, LoaderCircle, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { getCanvasDurationLimit, getCanvasModes, inferCanvasMode, modeLabels, normalizeCanvasDuration, normalizeCanvasParams, normalizeShotRows, selectedCanvasModel, validateCanvasInputs, type CanvasField, type CanvasGeneratorKind, type CanvasParam, type CanvasReference, type CanvasTextReference, type GeneratorKind, type ModelOption, type ModelSchema, type ShotRow, type TimelineClip } from "@/lib/canvas-models";
import styles from "./canvas-generator-panel.module.css";
import { CanvasImageNodeComposer, getCanvasNodeSettingsSummary } from "./canvas-image-node-composer";
import { CanvasSymphonySettings } from "./canvas-symphony-settings";
import { CanvasModelPicker } from "./canvas-model-picker";
import { CanvasVideoModePicker } from "./canvas-video-mode-picker";
import { CanvasVideoNodeSettings } from "./canvas-video-node-settings";
import { defaultCanvasVideoParams, savedCanvasModelKey, savedCanvasParams } from "@/lib/canvas-video-settings";
import { getCanvasModelMarks, getServerCanvasModelMarks, parseCanvasModelMarks, prioritizeCanvasModels, refreshCanvasModelMarks, subscribeCanvasModelMarks } from "@/lib/canvas-model-preferences";
import { getCanvasModelPreviewRatio } from "@/lib/canvas-preview-ratio";
import { CANVAS_AUTO_IMAGE_RATIO, canvasRatioDisplay, type CanvasDefaultRatio } from "@/lib/canvas-ratio-defaults";
import { getCanvasVideoModelRefreshDay, getNextCanvasVideoModelRefresh } from "@/lib/canvas-model-refresh";
import type { CanvasComposerSize } from "@/lib/canvas-composer-size";
import { isSymphonyModel } from "@/lib/canvas-symphony";
import { LOCAL_H3_REF_ID, isLocalH3, modelBlockReason } from "@/lib/video-model-selection";
import { useModelAccess } from "./video-model-access-provider";
import { H3_REFERENCE_DURATION_LABEL, H3_REFERENCE_MAX_IMAGES } from "@/lib/local-h3";
import { canvasVideoInputLimits } from "@/lib/canvas-video-reference";
import { createClientId } from "@/lib/client-id";
import { canvasImageMentionError, reorderCanvasReferenceIds, type CanvasImageMention } from "@/lib/canvas-image-mentions";
import { CanvasPromptInput } from "./canvas-prompt-input";
export type CanvasGeneratorData = {
  text?: string;
  videoModel?: string; videoDuration?: string; videoRatio?: string; videoQuality?: string;
  videoDefaultsPending?: boolean;
  videoModeAutoPending?: boolean;
  composerSize?: CanvasComposerSize;
  canvasDefaultRatio?: CanvasDefaultRatio;
  promptImageMentions?: CanvasImageMention[];
  videoInputLimits?: { text?: number; image?: number; video?: number };
  kind: string; prompt?: string; modelKey?: string; generationMode?: string; generationParams?: Record<string, CanvasParam>; previewRatio?: string; referenceOrder?: string[]; excludedReferences?: string[]; rows?: ShotRow[]; clips?: TimelineClip[]; mix?: { videoAudioMuted: boolean; videoAudioVolume: number; audioTrackMuted: boolean; audioTrackVolume: number }; status?: string; error?: string; shortcut?: string; promptJobId?: string; promptOptimizationError?: string; optimizedPrompt?: string; promptOptimizationSource?: string;
};
let geminiAccessRequest: Promise<void> | undefined;
export function ensureCanvasGeminiAccess() {
  geminiAccessRequest ??= fetch("/api/canvas/gemini-access", { cache: "no-store" })
    .then(response => { if (!response.ok) geminiAccessRequest = undefined; })
    .catch(() => { geminiAccessRequest = undefined; });
  return geminiAccessRequest;
}
const modelPromises = new Map<string, { day?: number; value: Promise<{ models?: ModelOption[]; schema?: ModelSchema }> }>();
export async function loadCanvasModels(kind: GeneratorKind, model?: string, refresh = false, music = false) {
  const url = `/api/canvas/models?kind=${kind}${model ? `&model=${encodeURIComponent(model)}` : ""}${music ? "&mode=text2music" : ""}`;
  const day = kind === "video" ? getCanvasVideoModelRefreshDay() : undefined;
  if (refresh || modelPromises.get(url)?.day !== day) modelPromises.delete(url);
  if (!modelPromises.has(url)) modelPromises.set(url, { day, value: (async () => {
    if (["text", "script", "storyboard"].includes(kind)) {
      await ensureCanvasGeminiAccess();
    }
    return fetch(refresh && !model ? `${url}&refresh=1` : url, { cache: "no-store" });
  })().then(async response => { const value = await response.json(); if (!response.ok) throw new Error(value.error || "无法读取模型"); return value; }).catch(error => { modelPromises.delete(url); throw error; }) });
  return modelPromises.get(url)!.value;
}
export function orderedCanvasReferences(refs: CanvasReference[], data: CanvasGeneratorData) {
  const rank = (id: string) => { const index = data.referenceOrder?.indexOf(id) ?? -1; return index < 0 ? 1000 : index; };
  return refs.filter(ref => !data.excludedReferences?.includes(ref.id)).sort((a, b) => rank(a.id) - rank(b.id));
}
function JsonEditor({ value, onCommit, label }: { value: unknown; onCommit: (value: unknown) => void; label: string }) {
  const [draft, setDraft] = useState(JSON.stringify(value, null, 2)); const [error, setError] = useState("");
  return <><textarea aria-label={label} value={draft} onChange={event => setDraft(event.target.value)} onBlur={() => { try { const next = JSON.parse(draft); onCommit(next); setError(""); } catch (reason) { setError(reason instanceof SyntaxError ? "JSON 格式不完整，已保留上一次有效内容。" : reason instanceof Error ? reason.message : "内容格式无效。"); } }} />{error && <small role="alert" className={styles.error}>{error}</small>}</>;
}
function CanvasDurationField({ field, value, disabled, onChange }: { field: CanvasField; value: number; disabled: boolean; onChange: (value: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState({ value, text: String(value) });
  const text = draft.value === value ? draft.text : String(value);
  const min = field.min!;
  const max = getCanvasDurationLimit(field)!;
  const update = (next: number) => { setDraft({ value: next, text: String(next) }); onChange(next); };
  const commit = () => update(normalizeCanvasDuration(field, text.trim() ? Number(text) : value));
  return <div className={styles.durationField} title={field.tips}>
    <div className={styles.durationHeading}><label htmlFor={id}>{field.label}</label><span id={`${id}-limit`}>{min}–{max} 秒 · 最长 {max} 秒</span></div>
    <div className={styles.durationControl}>
      <input type="range" aria-label={`${field.label}滑块`} aria-describedby={`${id}-limit`} min={min} max={max} step={field.step ?? 1} value={value} disabled={disabled || min === max} onChange={event => update(normalizeCanvasDuration(field, Number(event.target.value)))} />
      <input id={id} type="number" aria-describedby={`${id}-limit`} inputMode="decimal" min={min} max={max} step={field.step ?? 1} value={text} disabled={disabled || min === max} onChange={event => {
        const nextText = event.target.value;
        setDraft({ value, text: nextText });
        const next = Number(nextText);
        if (nextText.trim() && Number.isFinite(next) && next === normalizeCanvasDuration(field, next)) onChange(next);
      }} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
      <span aria-hidden="true">s</span>
    </div>
  </div>;
}
function ShotEditor({ rows, onChange, onCreateShots }: { rows: ShotRow[]; onChange: (rows: ShotRow[]) => void; onCreateShots: (kind: "image" | "video") => void }) {
  const update = (index: number, patch: Partial<ShotRow>) => onChange(normalizeShotRows(rows.map((row, i) => i === index ? { ...row, ...patch } : row)));
  return <div className={styles.shots}><div className={styles.sectionTitle}><strong>分镜表 · {rows.length} 镜</strong><button type="button" onClick={() => onChange(normalizeShotRows([...rows, { id: createClientId(), durationSeconds: 5 }]))}><Plus size={13} />添加镜头</button></div>{rows.map((row, index) => <details key={row.id} className={styles.shot} open={rows.length === 1}>
    <summary>镜头 {index + 1} · {row.durationSeconds}s · {row.plotDescription || "待完善画面描述"}</summary>
    <label>时长（秒）<input type="number" min={1} max={15} value={row.durationSeconds} onChange={event => update(index, { durationSeconds: Number(event.target.value) })} /></label>
    {([ ["plotDescription", "画面 / 剧情"], ["characters", "角色信息（JSON）"], ["shotSize", "景别"], ["characterAction", "动作"], ["emotion", "情绪"], ["sceneTags", "场景标签"], ["lightingAndAtmosphere", "光线与氛围"], ["audioEffects", "音效"], ["dialogue", "对白"], ["imageGenerationPrompt", "分镜图片提示词"], ["videoMotionPrompt", "视频运动提示词"] ] as const).map(([key, label]) => <label key={key}>{label}{key === "characters" ? <JsonEditor key={`${row.id}-characters`} label="角色信息 JSON" value={row.characters ?? []} onCommit={value => { if (!Array.isArray(value)) throw new Error("角色信息需要使用 JSON 数组。"); update(index, { characters: value }); }} /> : <textarea value={typeof row[key] === "string" ? row[key] as string : row[key] == null ? "" : JSON.stringify(row[key])} onChange={event => update(index, { [key]: event.target.value })} />}</label>)}
    <div className={styles.row}><button type="button" disabled={index === 0} aria-label={`上移镜头 ${index + 1}`} onClick={() => { const next = [...rows]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(normalizeShotRows(next)); }}><ArrowUp size={14} /></button><button type="button" disabled={index === rows.length - 1} aria-label={`下移镜头 ${index + 1}`} onClick={() => { const next = [...rows]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; onChange(normalizeShotRows(next)); }}><ArrowDown size={14} /></button><button type="button" aria-label={`删除镜头 ${index + 1}`} onClick={() => onChange(normalizeShotRows(rows.filter((_, i) => i !== index)))}><Trash2 size={14} /></button></div>
  </details>)}{rows.length > 0 && <div className={styles.row}><button type="button" onClick={() => onCreateShots("image")}>拆成分镜图片节点</button><button type="button" onClick={() => onCreateShots("video")}>拆成镜头视频节点</button></div>}</div>;
}
function ClipEditor({ data, refs, patch }: { data: CanvasGeneratorData; refs: CanvasReference[]; patch: (patch: Partial<CanvasGeneratorData>) => void }) {
  const clips = data.clips ?? []; const mix = data.mix ?? { videoAudioMuted: false, videoAudioVolume: 1, audioTrackMuted: false, audioTrackVolume: 1 };
  const update = (index: number, value: Partial<TimelineClip>) => patch({ clips: clips.map((clip, i) => i === index ? { ...clip, ...value } : clip) });
  return <><div className={styles.sectionTitle}><strong>合成时间线</strong><span>单位：秒</span></div><p className={styles.hint}>连接视频与配乐，设置片段位置、素材入点和时长。视频按时间排序，音频可与视频重叠。</p><div className={styles.row}>{refs.filter(ref => /^(video|audio)\//.test(ref.mimeType)).map(ref => <button key={ref.id} type="button" onClick={() => patch({ clips: [...clips, { id: createClientId(), sourceNodeId: ref.id, type: ref.mimeType.startsWith("audio/") ? "audio" : "video", startTime: Math.max(0, ...clips.filter(c => c.type === "video").map(c => c.startTime + c.duration)), sourceOffset: 0, duration: 5, decibel: 0 }] })}><Plus size={12} />{ref.name}</button>)}</div>
    {clips.map((clip, index) => <div key={clip.id} className={styles.clip}><strong>{index + 1}. {refs.find(ref => ref.id === clip.sourceNodeId)?.name ?? "素材已断开"} · {clip.type === "audio" ? "音轨" : "视频轨"}</strong><div className={styles.grid}>{([ ["startTime", "时间线起点"], ["sourceOffset", "素材入点"], ["duration", "片段时长"], ["sourceDuration", "原素材时长"], ["decibel", "增益 dB"] ] as const).map(([key, label]) => <label key={key}>{label}<input type="number" step="0.1" min={key === "decibel" ? -60 : key === "duration" ? .1 : 0} max={key === "decibel" ? 20 : undefined} value={clip[key] ?? ""} onChange={event => update(index, { [key]: event.target.value === "" ? undefined : Number(event.target.value) })} /></label>)}</div><button type="button" onClick={() => patch({ clips: clips.filter((_, i) => i !== index) })}><Trash2 size={13} />删除片段</button></div>)}
    <details><summary>音轨混音</summary><div className={styles.grid}>{([ ["videoAudioVolume", "视频原声音量"], ["audioTrackVolume", "配乐音量"] ] as const).map(([key, label]) => <label key={key}>{label}<input type="range" min={0} max={1} step={.01} value={mix[key]} onChange={event => patch({ mix: { ...mix, [key]: Number(event.target.value) } })} /></label>)}{([ ["videoAudioMuted", "静音视频原声"], ["audioTrackMuted", "静音配乐"] ] as const).map(([key, label]) => <label key={key} className={styles.check}><input type="checkbox" checked={mix[key]} onChange={event => patch({ mix: { ...mix, [key]: event.target.checked } })} />{label}</label>)}</div></details></>;
}
export function CanvasGeneratorPanel({ data, references, onPatch, onRun, onCreateShots, onOptimize, inputText = "", textReferences = [], onPreviewText, presentation = "inspector", onAddReference, extraSettings }: { data: CanvasGeneratorData; references: CanvasReference[]; onPatch: (patch: Partial<CanvasGeneratorData>) => void; onRun: () => void; onCreateShots: (kind: "image" | "video") => void; onOptimize: () => void; inputText?: string; textReferences?: CanvasTextReference[]; onPreviewText?: (id: string) => void; presentation?: "inspector" | "image-node" | "node"; onAddReference?: () => void; extraSettings?: ReactNode }) {
  const kind = data.kind as CanvasGeneratorKind;
  const access = useModelAccess();
  const music = kind === "audio" && data.generationMode === "text2music";
  const kindLabel = music ? "配乐" : ({ text: "文本", image: "图片", video: "视频", audio: "音频", script: "脚本", storyboard: "分镜", "video-clip": "视频合成" } as const)[kind];
  const [catalog, setModels] = useState<ModelOption[]>();
  const models = catalog ?? []; const [schemaResult, setSchema] = useState<{ key: string; schema?: ModelSchema }>(); const [error, setError] = useState(""); const [revision, setRevision] = useState(0); const [shortcuts, setShortcuts] = useState<{ scene: string; label: string; explain: string }[]>([]);
  const busy = data.status === "running" || data.status === "submitted";
  const [videoModelDay, setVideoModelDay] = useState(getCanvasVideoModelRefreshDay);
  const marks = useSyncExternalStore(subscribeCanvasModelMarks, getCanvasModelMarks, getServerCanvasModelMarks);
  const [marksReady, setMarksReady] = useState(false);
  useEffect(() => { let live = true; void refreshCanvasModelMarks().finally(() => { if (live) setMarksReady(true); }); return () => { live = false; }; }, []);
  useEffect(() => {
    if (kind !== "video" || busy) return;
    const checkDay = () => { if (!document.hidden) setVideoModelDay(getCanvasVideoModelRefreshDay()); };
    const now = Date.now();
    const delay = videoModelDay === getCanvasVideoModelRefreshDay(now) ? getNextCanvasVideoModelRefresh(now) - now + 50 : 0;
    const timer = window.setTimeout(checkDay, delay);
    document.addEventListener("visibilitychange", checkDay);
    window.addEventListener("focus", checkDay);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", checkDay); window.removeEventListener("focus", checkDay); };
  }, [kind, busy, videoModelDay]);
  useEffect(() => { if (kind === "video-clip") return; let live = true; loadCanvasModels(kind, undefined, revision > 0, music).then(value => { if (live) setModels((value.models ?? []).filter(model => kind !== "script" && kind !== "storyboard" || model.supportModality === "scriptText")); }).catch(reason => { if (live) setError(reason.message); }); return () => { live = false; }; }, [kind, revision, videoModelDay, music]);
  const savedKey = savedCanvasModelKey(data);
  const defaultModel = kind === "video" && data.videoDefaultsPending && !savedKey && marksReady ? prioritizeCanvasModels(models.filter(option => !isSymphonyModel(option.modelKey)), parseCanvasModelMarks(marks), isLocalH3)[0]?.modelKey : undefined;
  const key = kind === "video" && data.videoDefaultsPending && !savedKey ? defaultModel : selectedCanvasModel(models, savedKey)?.modelKey;
  const selectionError = catalog && !key ? (catalog.length ? "所选模型已下线，请重新选择模型。" : "此模块当前没有可用的模型。") : "";
  useEffect(() => { if (!key || kind === "video-clip") return; let live = true; loadCanvasModels(kind, key, revision > 0, music).then(value => { if (live) { setSchema({ key, schema: value.schema }); setError(""); } }).catch(reason => { if (live) setError(reason.message); }); return () => { live = false; }; }, [kind, key, revision, videoModelDay, music]);
  useEffect(() => { if (kind !== "image") return; let live = true; fetch("/api/canvas/models?shortcuts=1").then(r => r.json()).then(value => { if (live) setShortcuts(value.shortcuts ?? []); }).catch(() => undefined); return () => { live = false; }; }, [kind]);
  const schema = schemaResult?.key === key ? schemaResult?.schema : undefined;
  const refs = orderedCanvasReferences(references, data);
  const modes = schema && kind !== "video-clip" ? getCanvasModes(schema, kind) : [];
  const autoMode = schema && kind !== "video-clip" ? inferCanvasMode(schema, kind, refs) : undefined;
  const mode = data.generationMode && modes.includes(data.generationMode) ? data.generationMode : kind === "video" && data.videoDefaultsPending && !data.videoModeAutoPending && modes.includes("mixed2video") ? "mixed2video" : autoMode ?? modes[0] ?? "";
  const inputParams = schema && kind === "video" && data.videoDefaultsPending ? defaultCanvasVideoParams(schema, mode, refs) : schema ? savedCanvasParams(data, schema, mode, refs) : {};
  const { params, fields } = schema ? canvasRatioDisplay(schema, mode, inputParams, refs, kind, data.canvasDefaultRatio) : { params: {}, fields: [] };
  useEffect(() => { if (schema && key && kind === "video" && data.videoDefaultsPending) onPatch({ modelKey: key, videoModel: key, generationMode: data.videoModeAutoPending || (data.generationMode === undefined && mode !== "mixed2video") ? undefined : mode, generationParams: inputParams, videoDefaultsPending: false, videoModeAutoPending: undefined, canvasDefaultRatio: undefined }); }, [schema, key, kind, mode, data.generationMode, data.videoDefaultsPending, data.videoModeAutoPending, inputParams, onPatch]);
  useEffect(() => {
    if (schema && key && savedCanvasModelKey(data) !== key) onPatch({ modelKey: key });
  }, [schema, key, data, onPatch]);
  const previewRatio = getCanvasModelPreviewRatio(fields, params);
  const inputLimits = schema && kind === "video" ? canvasVideoInputLimits(schema) : undefined;
  const inputLimitsKey = JSON.stringify(inputLimits ?? {});
  const savedInputLimitsKey = JSON.stringify(data.videoInputLimits ?? {});
  useEffect(() => {
    if (schema && kind === "video" && inputLimitsKey !== savedInputLimitsKey) onPatch({ videoInputLimits: canvasVideoInputLimits(schema) });
  }, [schema, kind, inputLimitsKey, savedInputLimitsKey, onPatch]);
  useEffect(() => {
    if (schema && (kind === "image" || kind === "video") && data.previewRatio !== previewRatio) onPatch({ previewRatio });
  }, [schema, kind, data.previewRatio, previewRatio, onPatch]);
  const promptForRun = data.prompt?.trim() || (kind === "text" ? data.text : "") || "";
  const inputValidation = kind === "video-clip" ? "视频合成已暂停，当前不会调用 LibTV 或消耗其积分。" : data.shortcut && (refs.length !== 1 || !refs[0].mimeType.startsWith("image/")) ? "快捷操作需要且只能选中一张参考原图。" : schema ? validateCanvasInputs(schema, kind, mode, data.shortcut ? "/" : `${promptForRun}\n${inputText}`, refs) : "";
  const localModel = isLocalH3(key);
  const referenceModel = key === LOCAL_H3_REF_ID;
  const symphony = kind === "video" && isSymphonyModel(key);
  const blocked = symphony ? (schema && !schema.config?.symphonyEnabled ? "Symphony 商家任务提交尚未启用。" : "") : kind === "video" ? modelBlockReason(key ?? "", access.local, access.cloud) : "";
  const desktopIssue = symphony && schema?.config?.desktopBatch && (!["symphony:reference-video","symphony:seedance-2.0-mini","symphony:video-1.5-pro"].includes(key ?? "") || refs.length !== 1) ? "A 店批量生成支持 Seedance 2.0、Seedance 2.0 Mini 和 Video 1.5 Pro，请连接一张参考图。" : "";
  const validation = selectionError || blocked || desktopIssue || inputValidation || canvasImageMentionError(data.prompt ?? "", data.promptImageMentions, refs);
  const setParam = (name: string, value: CanvasParam) => {
    const next = { ...params, [name]: value };
    const isRatio = fields.some(field => field.key === name && /ratio|比例|画幅/i.test(`${field.key} ${field.label}`));
    onPatch({ modelKey: key, generationParams: kind === "video" && schema ? normalizeCanvasParams(schema, mode, next, refs) : next, ...(isRatio ? { canvasDefaultRatio: value === CANVAS_AUTO_IMAGE_RATIO ? "auto" : undefined } : {}) });
  };
  const symphonySettings = symphony && key && <CanvasSymphonySettings key={key} modelKey={key} params={params} disabled={busy || !schema} onChange={setParam} />;
  const renderField = (field: typeof fields[number]) => field.isDuration && !field.options.length && field.min !== undefined && getCanvasDurationLimit(field) !== undefined
    ? <CanvasDurationField key={`${key}-${mode}-${field.key}-${field.min}-${field.max}`} field={field} value={Number(params[field.key] ?? field.default ?? field.min)} disabled={busy} onChange={value => setParam(field.key, value)} />
    : <label key={field.key} title={field.tips}>{field.label}{field.options.length ? <select value={JSON.stringify(params[field.key] ?? field.default)} onChange={event => setParam(field.key, JSON.parse(event.target.value))}>{field.options.map((option, i) => <option key={i} value={JSON.stringify(option.value)}>{option.label}</option>)}</select> : field.component === "switch" ? <input type="checkbox" checked={Boolean(params[field.key])} onChange={event => setParam(field.key, typeof field.default === "number" ? Number(event.target.checked) : event.target.checked)} /> : <input type={field.min !== undefined || typeof field.default === "number" ? "number" : "text"} min={field.min} max={field.max} step={field.step} maxLength={field.maxLength} value={typeof params[field.key] === "object" ? JSON.stringify(params[field.key]) : String(params[field.key] ?? "")} onChange={event => setParam(field.key, field.min !== undefined || typeof field.default === "number" ? Number(event.target.value) : event.target.value)} />}{field.isDuration && <small className={styles.durationLimit}>{getCanvasDurationLimit(field) !== undefined ? `当前模型最长 ${getCanvasDurationLimit(field)} 秒` : field.options.some(option => String(option.label).toLowerCase() === "auto") ? "时长由参考素材决定" : "时长范围以模型官方参数为准"}</small>}</label>;
  if (presentation !== "inspector" && kind !== "video-clip") return <CanvasImageNodeComposer
    kindLabel={kindLabel}
    placeholder={music ? "描述器乐配乐的情绪、节奏和乐器，或连接上游文本" : kind === "image" ? "描述你想要的画面，输入 @ 引用参考图片" : kind === "text" ? mode === "video2text" ? "想了解视频里的什么？将按时间抽帧分析画面，不含声音。" : mode === "image2text" ? "写下你想了解的画面细节，输入 @ 引用图片" : "写下你想讲的故事、场景或角色设定…" : kind === "audio" ? "输入需要朗读的配音文案" : kind === "script" || kind === "storyboard" ? "描述主题、剧情与分镜，输入 @ 引用参考图片" : "描述你想要生成的视频，输入 @ 引用参考图片"}
    prompt={data.prompt ?? ""}
    composerSize={data.composerSize}
    onComposerSizeChange={composerSize => onPatch({ composerSize })}
    onPromptChange={prompt => onPatch({ prompt })}
    textReferences={textReferences}
    onPreviewText={onPreviewText}
    imageReferences={refs}
    imageMentions={data.promptImageMentions}
    onPromptMentionChange={(prompt, promptImageMentions) => onPatch({ prompt, promptImageMentions })}
    onReorderReference={(from, to) => onPatch({ referenceOrder: reorderCanvasReferenceIds(refs.map(ref => ref.id), from, to) })}
    busy={busy}
    modelControl={<CanvasModelPicker models={models} value={key} disabled={busy} videoAccess={kind === "video"} onChange={modelKey => onPatch({ modelKey, generationMode: music ? "text2music" : undefined, generationParams: {}, videoInputLimits: undefined, videoDefaultsPending: kind === "video", shortcut: undefined })} />}
    modeControl={kind === "video" && !symphony && modes.length ? <CanvasVideoModePicker modes={modes} value={data.generationMode} autoMode={autoMode} disabled={busy || !schema} onChange={generationMode => onPatch({ modelKey: key, generationMode, generationParams: {}, videoDefaultsPending: true, videoModeAutoPending: generationMode === undefined })} /> : undefined}
    settingsSummary={symphony ? `9:16 · 720p · ${params.duration ?? 5}s · ${params.count ?? 1}条` : kind === "text" ? modeLabels[mode] : getCanvasNodeSettingsSummary(fields, params, kind === "image" ? "张" : kind === "video" || kind === "audio" ? "条" : "份")}
    settingsRatio={previewRatio}
    settingsLayout={kind === "video" || kind === "text" ? kind : undefined}
    settings={<>{symphony ? symphonySettings : kind === "video" ? <CanvasVideoNodeSettings fields={fields} params={params} showAdvanced disabled={busy || !schema} onChange={setParam} renderFallback={renderField} /> : <><h3>{kindLabel}设置</h3><fieldset disabled={busy || !schema}><label>生成模式<select aria-label="生成模式" value={mode} onChange={event => onPatch({ modelKey: key, generationMode: event.target.value, generationParams: {} })}>{modes.map(value => <option key={value} value={value}>{modeLabels[value] ?? value}</option>)}</select></label><div className={styles.grid}>{fields.filter(field => !field.advanced).map(renderField)}</div>{fields.some(field => field.advanced) && <details><summary>高级设置</summary>{fields.filter(field => field.advanced).map(renderField)}</details>}{shortcuts.length > 0 && <label>图片快捷操作<select aria-label="图片快捷操作" value={data.shortcut ?? ""} onChange={event => onPatch({ shortcut: event.target.value || undefined })}><option value="">常规生成</option>{shortcuts.map(shortcut => <option key={shortcut.scene} value={shortcut.scene}>{shortcut.label}</option>)}</select></label>}</fieldset></>}{kind !== "video" && <button type="button" disabled={busy} onClick={() => { setSchema(undefined); setError(""); setRevision(value => value + 1); }}><RefreshCw size={13} />重新读取模型参数</button>}<p>{symphony ? "使用店铺 Symphony 积分。" : referenceModel ? `本地多参考 · 最多 ${H3_REFERENCE_MAX_IMAGES} 图 + 1 视频 · ${H3_REFERENCE_DURATION_LABEL} 秒输出。默认参考视频开头 3 秒，仅引用画面和运动，不引用原声。可在高级设置调整片段；视频限 50MB、至少 2 秒。` : localModel ? "本地 H3 · 不消耗 LibTV 积分" : kind === "video" ? "LibTV 云端模型，确认参数后手动生成。" : "使用所选 GPT 模型生成。"}</p></>}
    referenceCount={references.length}
    onAddReference={onAddReference}
    references={<div className={styles.references}>{referenceModel && <p className={styles.hint}>最多 {H3_REFERENCE_MAX_IMAGES} 张图片 + 1 段视频。提示词可用 @1、@2 指定各素材的用途。</p>}{references.map(ref => <div key={ref.id} className={styles.reference}><input type="checkbox" aria-label={`引用 ${ref.name}`} checked={!data.excludedReferences?.includes(ref.id)} onChange={event => onPatch({ excludedReferences: event.target.checked ? (data.excludedReferences ?? []).filter(id => id !== ref.id) : [...data.excludedReferences ?? [], ref.id] })} /><span>{refs.indexOf(ref) >= 0 ? `@${refs.indexOf(ref) + 1} ` : ""}{ref.name}</span><button type="button" disabled={busy || refs.indexOf(ref) <= 0} aria-label={`上移参考 ${ref.name}`} onClick={() => { const ids = refs.map(item => item.id); const index = ids.indexOf(ref.id); [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]]; onPatch({ referenceOrder: ids }); }}><ArrowUp size={12} /></button><button type="button" disabled={busy || refs.indexOf(ref) < 0 || refs.indexOf(ref) === refs.length - 1} aria-label={`下移参考 ${ref.name}`} onClick={() => { const ids = refs.map(item => item.id); const index = ids.indexOf(ref.id); [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]]; onPatch({ referenceOrder: ids }); }}><ArrowDown size={12} /></button></div>)}</div>}
    optimizeAction={<button type="button" aria-label="优化提示词" title="优化提示词（使用账户额度）" disabled={busy || Boolean(data.promptJobId) || !(data.prompt?.trim() || inputText.trim())} onClick={onOptimize}>{data.promptJobId ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}</button>}
    generateAction={<button type="button" data-generate="true" aria-label={busy ? `${kindLabel}生成中` : data.status === "completed" ? `重新生成${kindLabel}` : `开始生成${kindLabel}`} title={blocked || (busy ? "制作中，可离开后再查看" : symphony ? "提交到 Symphony 商家队列" : localModel ? "使用本地 H3 生成视频" : kind === "video" ? "确认后生成，使用 LibTV 账户额度" : "使用网站后台 GPT 接口生成")} disabled={busy || Boolean(data.promptJobId) || Boolean(validation) || !schema} onClick={() => { onPatch({ modelKey: key, generationMode: mode, generationParams: params }); onRun(); }}>{busy ? <LoaderCircle size={18} className="animate-spin" /> : <ArrowUp size={20} />}</button>}
    extraSettings={<>{(kind === "script" || kind === "storyboard") && <details><summary>分镜表 · {data.rows?.length ?? 0} 镜</summary><fieldset disabled={busy}><ShotEditor rows={data.rows ?? []} onChange={rows => onPatch({ rows, status: rows.length ? "completed" : "idle" })} onCreateShots={onCreateShots} /></fieldset></details>}{extraSettings}</>}
    notice={<>{symphony && schema?.config?.symphonyEnabled && !schema.config.executionEnabled ? <p role="status">店铺执行机尚未接入。提交后将保存在队列中，可在领取前撤回。</p> : null}{!schema && !error && !selectionError && <p role="status">正在读取模型参数…</p>}{(error || data.error || data.promptOptimizationError) && <p role="alert" className={styles.error}>{error || data.error || data.promptOptimizationError}</p>}{validation && validation !== "请补充提示词及当前模型要求的参考素材。" && Boolean(symphony || selectionError || data.prompt?.trim() || refs.length) && <p role="status">{validation}</p>}{data.optimizedPrompt && data.optimizedPrompt !== data.prompt && <details><summary>优化建议</summary><p>{data.optimizedPrompt}</p><button type="button" disabled={busy} onClick={() => onPatch({ prompt: data.optimizedPrompt, promptOptimizationError: undefined })}>使用优化结果</button></details>}</>}
  />;
  return <div className={`${styles.panel} nodrag nowheel`} role={presentation === "node" ? "region" : undefined} aria-label={presentation === "node" ? "视频合成节点设置" : undefined} onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    {presentation === "node" && extraSettings}
    {kind !== "video-clip" && <><div className={styles.sectionTitle}><strong>生成模型</strong>{kind !== "video" && <button type="button" title="重新读取模型参数" onClick={() => { setSchema(undefined); setError(""); setRevision(value => value + 1); }}><RefreshCw size={13} /></button>}</div><CanvasModelPicker models={models} value={key} disabled={busy} videoAccess={kind === "video"} onChange={modelKey => onPatch({ modelKey, generationMode: music ? "text2music" : undefined, generationParams: {}, videoDefaultsPending: kind === "video", shortcut: undefined })} />{!schema && !error && !selectionError && <p className={styles.hint}><LoaderCircle size={13} className="animate-spin" />正在读取模型参数</p>}<p className={styles.hint}>{models.find(model => model.modelKey === key)?.description}</p>
    <div className={styles.promptInput}><span>提示词</span><CanvasPromptInput prompt={data.prompt ?? ""} mentions={data.promptImageMentions} references={refs} disabled={busy} placeholder="描述你的创作要求，输入 @ 引用参考图片" onChange={prompt => onPatch({ prompt })} onMention={(prompt, promptImageMentions) => onPatch({ prompt, promptImageMentions })} onAddReference={onAddReference} /></div><button type="button" disabled={busy || Boolean(data.promptJobId) || !(data.prompt?.trim() || inputText.trim())} onClick={onOptimize}>{data.promptJobId ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}{data.promptJobId ? "提示词优化中" : "优化提示词"}</button>{data.promptOptimizationError && <p role="alert" className={styles.error}>{data.promptOptimizationError}</p>}{data.optimizedPrompt && data.optimizedPrompt !== data.prompt && <details><summary>优化建议</summary><p className={styles.hint}>{data.optimizedPrompt}</p><button type="button" disabled={busy} onClick={() => onPatch({ prompt: data.optimizedPrompt, promptOptimizationError: undefined })}>使用优化结果</button></details>}<label>生成模式<select aria-label="生成模式" value={mode} disabled={busy || !schema} onChange={event => onPatch({ modelKey: key, generationMode: event.target.value, generationParams: {} })}>{modes.map(value => <option key={value} value={value}>{modeLabels[value] ?? value}</option>)}</select></label>{symphony ? symphonySettings : <div className={styles.grid}>{fields.filter(field => !field.advanced).map(renderField)}</div>}{fields.some(field => field.advanced) && <details><summary>高级设置</summary><div className={styles.grid}>{fields.filter(field => field.advanced).map(renderField)}</div></details>}
    {data.shortcut && <p className={styles.hint}>快捷操作使用后台图片模型。</p>}{kind === "image" && shortcuts.length > 0 && <label>图片快捷操作<select aria-label="图片快捷操作" value={data.shortcut ?? ""} onChange={event => onPatch({ shortcut: event.target.value || undefined })}><option value="">常规生成</option>{shortcuts.map(shortcut => <option key={shortcut.scene} value={shortcut.scene}>{shortcut.label}</option>)}</select></label>}</>}
    {references.length > 0 && <div className={styles.references}><strong>上游参考 · {refs.length}</strong><p className={styles.hint}>{referenceModel ? "用 @1、@2 指定各素材用途；图片参考外观，视频参考运动。可勾选或调整顺序。" : mode === "frames2video" ? "@1 是首帧，@2 是尾帧；可调整顺序。" : "只引用图片节点当前选中的结果。关闭勾选可以暂时排除素材。"}</p>{references.slice().sort((a, b) => refs.indexOf(a) - refs.indexOf(b)).map(ref => <div key={ref.id} className={styles.reference}><input type="checkbox" aria-label={`引用 ${ref.name}`} checked={!data.excludedReferences?.includes(ref.id)} onChange={event => onPatch({ excludedReferences: event.target.checked ? (data.excludedReferences ?? []).filter(id => id !== ref.id) : [...data.excludedReferences ?? [], ref.id] })} /><span>{refs.indexOf(ref) >= 0 ? `@${refs.indexOf(ref) + 1} ` : ""}{ref.name}</span><button type="button" disabled={refs.indexOf(ref) <= 0} aria-label={`上移参考 ${ref.name}`} onClick={() => { const ids = refs.map(item => item.id); const index = ids.indexOf(ref.id); [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]]; onPatch({ referenceOrder: ids }); }}><ArrowUp size={12} /></button><button type="button" disabled={refs.indexOf(ref) < 0 || refs.indexOf(ref) === refs.length - 1} aria-label={`下移参考 ${ref.name}`} onClick={() => { const ids = refs.map(item => item.id); const index = ids.indexOf(ref.id); [ids[index + 1], ids[index]] = [ids[index], ids[index + 1]]; onPatch({ referenceOrder: ids }); }}><ArrowDown size={12} /></button></div>)}</div>}
    {kind === "video-clip" && <ClipEditor data={data} refs={refs} patch={onPatch} />}
    {(kind === "script" || kind === "storyboard") && <fieldset disabled={busy}><ShotEditor rows={data.rows ?? []} onChange={rows => onPatch({ rows, status: rows.length ? "completed" : "idle" })} onCreateShots={onCreateShots} /></fieldset>}
    {(error || data.error) && <p role="alert" className={styles.error}>{error || data.error}</p>}{validation && <p className={styles.hint}>{validation}</p>}<button type="button" className={styles.generate} data-generate="true" disabled={busy || Boolean(data.promptJobId) || Boolean(validation) || kind !== "video-clip" && !schema} onClick={() => { onPatch({ modelKey: key, generationMode: mode, generationParams: params }); onRun(); }}>{busy ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}{busy ? "制作中 · 可离开后再查看" : kind === "video-clip" ? "合成视频" : data.status === "completed" ? "重新生成" : "开始生成"}</button><p className={styles.hint}>{symphony ? "使用店铺 Symphony 积分。" : referenceModel ? `本地多参考 · 最多 ${H3_REFERENCE_MAX_IMAGES} 图 + 1 视频 · ${H3_REFERENCE_DURATION_LABEL} 秒输出。默认读取视频开头 3 秒，仅参考画面和运动，不引用原声；可在高级设置调整片段。视频限 50MB、至少 2 秒。` : localModel ? "本地 H3 · 5 / 8 秒 · 支持文本或首尾帧生成" : kind === "video" ? "LibTV 云端生成，提交前会校验素材数量与类型。" : "使用所选 GPT 模型生成。"}</p>
  </div>;
}
