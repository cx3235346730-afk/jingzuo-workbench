import type { WorkbenchResult, WorkbenchVideo } from "./workbench-creation";
import { defaultVideoDraftSettings, type VideoComposerSettings } from "./video/composer-settings";
import { adaptVideoModelSettings, getVideoModelDurationError, getVideoModelOption } from "./video/model-catalog";
import { getVideoModelChoices } from "./video/model-selection";
import { getVideoScriptTypeLabel, type VideoScriptSegment } from "./video/script-plan";

/** The complete video is a separate alternative to its clips, never a batch alias. */
export function hasIndependentScriptFullVideo(result: WorkbenchResult) {
  return Boolean(result.scriptPlan?.fullPrompt && result.scriptPlan.totalSeconds > 15);
}

export function getScriptVideoModules(result: WorkbenchResult): VideoScriptSegment[] {
  const plan = result.scriptPlan;
  if (!plan) return [];
  return [
    ...(hasIndependentScriptFullVideo(result) ? [{ index: 0, startSeconds: 0, endSeconds: plan.totalSeconds, durationSeconds: plan.totalSeconds, title: `${plan.totalSeconds}秒成片`, purpose: "按完整提示词一次生成整条视频，与分段视频独立制作。", prompt: plan.fullPrompt! }] : []),
    ...plan.segments,
  ];
}

export function getScriptVideoModuleTitle(result: WorkbenchResult, index: number) {
  const plan = result.scriptPlan!;
  return index === 0 || plan.fullPrompt && plan.totalSeconds <= 15 ? `${plan.totalSeconds}秒成片` : `第${index}段`;
}

/** Index 0 is an independent complete video when present; old clip-only plans retain shared settings. */
export function getScriptVideoSettings(result: WorkbenchResult, index: number): VideoComposerSettings {
  if (hasIndependentScriptFullVideo(result)) {
    const full = index === 0;
    const model = getVideoModelOption(full ? "wanx3.0-prime" : "star-video2-fast")!;
    const duration = full ? result.scriptPlan!.totalSeconds : result.scriptPlan!.segments.find(segment => segment.index === index)?.durationSeconds ?? model.duration.max;
    return { model: model.value, ratio: "9:16", quality: model.defaultQuality, duration: `${duration}s`, ...result.scriptVideoSettings?.[index] };
  }
  const duration = index === 0
    ? Math.max(1, ...(result.scriptPlan?.segments.map(segment => segment.durationSeconds) ?? []))
    : result.scriptPlan?.segments.find(segment => segment.index === index)?.durationSeconds ?? 15;
  return {
    model: defaultVideoDraftSettings.model, ratio: defaultVideoDraftSettings.ratio, quality: defaultVideoDraftSettings.quality,
    ...result.scriptSource?.settings, ...result.scriptPlan?.outputSettings,
    duration: `${duration}s`,
    ...result.scriptVideoSettings?.[0], ...result.scriptVideoSettings?.[index],
  };
}

export function updateScriptVideoSettings(result: WorkbenchResult, index: number, change: Partial<VideoComposerSettings>): WorkbenchResult {
  if (!result.scriptPlan || index !== 0 && !result.scriptPlan.segments.some(segment => segment.index === index)) return result;
  const shared = index === 0 && !hasIndependentScriptFullVideo(result);
  const locked = (target: number) => Boolean(result.scriptVideos?.[target] && result.scriptVideos[target].status !== "cancelled");
  if (shared ? result.scriptPlan.segments.some(segment => locked(segment.index)) : locked(index)) return result;
  const applyChange = (target: number) => {
    const current = getScriptVideoSettings(result, target);
    // A model-only change adapts each clip separately; an explicit duration
    // change takes precedence and is validated before submission.
    return { ...current, ...(change.model ? adaptVideoModelSettings(change.model, current) : {}), ...change };
  };
  const settings = applyChange(index);
  const updates = shared ? Object.fromEntries(result.scriptPlan.segments.map(segment => [segment.index, applyChange(segment.index)])) : {};
  return { ...result, scriptVideoSettings: { ...result.scriptVideoSettings, ...updates, [index]: settings } };
}

export function getScriptVideoBlockReason(result: WorkbenchResult, index: number): string | null {
  const segment = getScriptVideoModules(result).find(item => item.index === index);
  if (!segment) return "没有找到这段提示词，请重新生成脚本。";
  const existing = result.scriptVideos?.[index];
  if (existing && existing.status !== "cancelled") return null;
  if (segment.prompt.length > 6000) return "这份完整提示词超出视频生成长度限制，请重新分析以获得可直接生成的完整提示词；原文已保留，可继续复制。";
  if (!result.scriptSource) return "这份旧脚本未保存原始素材，请重新分析后生成视频。";
  if ((result.scriptSource.referenceImages?.length ?? 0) !== result.scriptSource.referenceImageCount) return "原始产品参考图未能恢复，请重新上传产品图并分析后生成视频。";
  const settings = getScriptVideoSettings(result, index);
  const model = getVideoModelOption(settings.model);
  const unavailable = getVideoModelChoices({ hasImages: result.scriptSource.referenceImageCount > 0, hasVideos: false }).find(option => option.value === settings.model)?.unavailableReason;
  if (unavailable) return unavailable;
  const durationError = getVideoModelDurationError(settings.model, /^\d+s$/.test(settings.duration) ? Number(settings.duration.slice(0, -1)) : NaN);
  if (durationError) return durationError;
  if (model && !model.qualities.some(option => option.value === settings.quality)) return "当前模型不支持所选清晰度，请在视频设置中调整。";
  return null;
}

export function buildScriptVideoRequest(result: WorkbenchResult, index: number) {
  const blocked = getScriptVideoBlockReason(result, index);
  if (blocked) throw new Error(blocked);
  const plan = result.scriptPlan!;
  const segment = getScriptVideoModules(result).find(item => item.index === index)!;
  if (!result.scriptSource) throw new Error("请重新分析后生成视频。");
  const typeLabel = plan.scriptSettings ? getVideoScriptTypeLabel(plan.scriptSettings) : "视频创作";
  return {
    clientDraftId: result.scriptVideos?.[index]?.status === "cancelled"
      ? `script-${result.id}-${index}-cancelled-${result.scriptVideos[index].id.replace(/[^a-z0-9-]/gi, "").slice(-60)}-1`
      : `script-${result.id}-${index}`,
    promptProfile: "script-segment" as const,
    title: `${typeLabel} ${getScriptVideoModuleTitle(result, index)}${index === 0 ? "" : ` ${segment.title}`}`,
    prompt: segment.prompt,
    settings: { ...getScriptVideoSettings(result, index), mode: "custom", modeLabel: typeLabel },
    referenceImages: (result.scriptSource.referenceImages ?? []).map(({ name, mimeType, dataUrl }) => ({ name, mimeType, dataUrl })),
  };
}

export function buildScriptVideoBatchRequest(result: WorkbenchResult, indexes: number[]) {
  const uniqueIndexes = [...new Set(indexes)];
  if (!uniqueIndexes.length) throw new Error("没有可生成的视频片段。");
  const requests = uniqueIndexes.map(index => buildScriptVideoRequest(result, index));
  const typeLabel = result.scriptPlan?.scriptSettings ? getVideoScriptTypeLabel(result.scriptPlan.scriptSettings) : "视频创作";
  return {
    clientBatchId: `script-batch-${result.id}`,
    productName: `${typeLabel}・${result.prompt.trim().slice(0, 36) || "脚本"}`,
    videos: requests.map(({ clientDraftId, title, prompt, settings, promptProfile }) => ({
      clientDraftId,
      title,
      prompt,
      settings,
      promptProfile,
    })),
    referenceImages: requests[0].referenceImages,
  };
}

export async function requestScriptVideo(result: WorkbenchResult, index: number): Promise<WorkbenchVideo> {
  const existing = result.scriptVideos?.[index];
  if (existing?.status === "submitted" || existing?.status === "completed") return existing;
  const blocked = getScriptVideoBlockReason(result, index);
  if (blocked) throw new Error(blocked);
  const retryExisting = existing?.status === "failed";
  const response = await fetch("/api/libtv/video", {
    method: retryExisting ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(retryExisting ? { id: existing.id } : buildScriptVideoRequest(result, index)),
  });
  const data = await response.json() as { record?: WorkbenchVideo; error?: string };
  if (!response.ok || !data.record?.id) throw new Error(data.error || "视频提交失败，请稍后重试。");
  return data.record;
}

export async function requestScriptVideoBatch(result: WorkbenchResult, indexes: number[]) {
  const uniqueIndexes = [...new Set(indexes)];
  const body = buildScriptVideoBatchRequest(result, uniqueIndexes);
  const response = await fetch("/api/libtv/video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json() as { records?: WorkbenchVideo[]; error?: string };
  if (!response.ok || !Array.isArray(data.records) || data.records.length !== body.videos.length) {
    throw new Error(data.error || "批量视频提交失败，请稍后重试。");
  }
  return data.records.map((video, position) => ({ index: uniqueIndexes[position], video }));
}

export function getWorkbenchPendingVideoIds(results: WorkbenchResult[]) {
  return [...new Set(results.flatMap(result => [result.video, ...(result.videos ?? []), ...Object.values(result.scriptVideos ?? {})].filter((video): video is WorkbenchVideo => video?.status === "submitted").map(video => video.id)))];
}

export function applyWorkbenchVideoUpdates(results: WorkbenchResult[], videos: WorkbenchVideo[]) {
  const byId = new Map(videos.map(video => [video.id, video]));
  let changed = false;
  const update = (old: WorkbenchVideo) => {
    const next = byId.get(old.id);
    if (!next || next.status === old.status && next.videoUrl === old.videoUrl && next.error === old.error && next.generationState === old.generationState && next.progressPercent === old.progressPercent) return old;
    changed = true;
    return { ...old, ...next, error: next.error };
  };
  const updated = results.map(result => {
    const video = result.video ? update(result.video) : undefined;
    const scriptVideos = result.scriptVideos ? Object.fromEntries(Object.entries(result.scriptVideos).map(([index, video]) => [index, update(video)])) : undefined;
    const batchVideos = result.videos?.map(update);
    return { ...result, ...(video ? { video } : {}), ...(scriptVideos ? { scriptVideos } : {}), ...(batchVideos ? { videos: batchVideos } : {}) };
  });
  return changed ? updated : results;
}

export function getPersistableWorkbenchResults(results: WorkbenchResult[]) {
  return results.filter((result, index) => getWorkbenchPendingVideoIds([result]).length > 0 || index >= results.length - 30).map(result => {
    if (!result.scriptSource) return result;
    return { ...result, scriptSource: { settings: result.scriptSource.settings, referenceImageCount: result.scriptSource.referenceImageCount } };
  });
}
