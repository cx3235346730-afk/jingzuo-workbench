import type { CanvasParam, CanvasReference, ModelSchema } from "./canvas-models";
import { tkPhases, type TkJob } from "./tk-video";
import type { CanvasJob } from "@/server/lib/canvas/libtv";

export const symphonyKey = "symphony:reference-video";
export const symphonyPrefix = "symphony-";
// Keep the original canvas key for the model selected in the merchant reference.
export const symphonyModels = [
  { modelKey: "symphony:seedance-2.5", modelName: "Dreamina Seedance 2.5", description: "10 积分/秒 · 约 9 分钟 · 30 秒视频 · 高端品牌品质" },
  { modelKey: symphonyKey, modelName: "Dreamina Seedance 2.0", description: "5 积分/秒 · 约 20 分钟 · 多场景 · 包含音频" },
  { modelKey: "symphony:seedance-2.0-fast", modelName: "Dreamina Seedance 2.0 Fast", description: "3 积分/秒 · 约 6 分钟 · 画质与速度兼顾 · 可规模化输出" },
  { modelKey: "symphony:seedance-2.0-mini", modelName: "Dreamina Seedance 2.0 Mini", description: "2 积分/秒 · 约 4 分钟 · 节省积分 · 生成速度快" },
  { modelKey: "symphony:video-1.5-pro", modelName: "Video 1.5 Pro", description: "1 积分/秒 · 约 14 分钟 · 镜头控制 · 包含音频" },
];

export function isSymphonyModel(key?: string | null) {
  return symphonyModels.some(model => model.modelKey === key);
}

export function symphonyDurationRange(modelKey: string) {
  if (modelKey === "symphony:video-1.5-pro") return { min: 5, max: 5 };
  return { min: 4, max: modelKey === "symphony:seedance-2.5" ? 30 : 15 };
}

export function symphonyPreferences(modelKey: string, params: Record<string, unknown>) {
  const { min, max } = symphonyDurationRange(modelKey);
  const { count = 1, duration = 5 } = params;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 3 ||
      typeof duration !== "number" || !Number.isInteger(duration) || duration < min || duration > max)
    throw new Error("Symphony 视频数量或时长超出当前模型范围。");
  return { count, duration, resolution: "720p" as const, ratio: "9:16" as const, audio: true as const };
}

export function symphonySchema(enabled: boolean, modelKey = symphonyKey, executionEnabled = enabled, desktopBatch = false): ModelSchema {
  return {
    properties: { modeType: { items: { image2video: [1, 10] } }, mixed2videoConfig: { imageMax: 10, videoMax: 0 },
      count: [1, 2, 3], duration: { displayName: "时长", default: 5, step: 1, ...symphonyDurationRange(modelKey) },
      ratio: { displayName: "宽高比", enum: ["9:16"], default: "9:16" },
    },
    config: { symphonyEnabled: enabled, executionEnabled, desktopBatch, settings: ["duration", "ratio"] },
  };
}

export function symphonyCanvasJob(job: Pick<TkJob, "id" | "phase" | "created_at" | "outputs" | "expected_ids" | "reason" | "desktop_lease" | "video_preferences">, executionEnabled = true): CanvasJob {
  const urls = job.expected_ids.filter(id => Object.hasOwn(job.outputs, id))
    .map(id => `/api/tk-videos/${job.id}?result=${encodeURIComponent(id)}`);
  const completed = job.phase === "completed";
  const failed = job.phase === "failed" || job.phase === "closed" || (completed && !urls.length);
  const count = job.video_preferences?.count ?? 1;
  let stageLabel: string = tkPhases[job.phase];
  if (job.phase === "queued" && !executionEnabled) stageLabel = "排队中 · 等待店铺执行机";
  else if (job.phase === "queued" && job.desktop_lease) stageLabel = "已预留执行位置";
  else if (job.phase === "generating" && count > 1) stageLabel = `Symphony 批量生成中 · ${count} 条`;
  return {
    id: symphonyPrefix + job.id, kind: "video", createdAt: Date.parse(job.created_at), fingerprint: job.id,
    status: job.phase === "closed" && job.reason === "提交人已撤回" ? "cancelled" : failed ? "error" : completed ? "completed" : "submitted",
    urls: completed ? urls : undefined, stageLabel,
    error: failed ? job.reason || (completed ? "成片文件缺失" : tkPhases[job.phase]) : job.phase === "manual" ? job.reason ?? undefined : undefined,
  };
}

export async function symphonySubmission(id: string, prompt: string, refs: CanvasReference[], modelKey: string, params: Record<string, CanvasParam> = {}) {
  const model = symphonyModels.find(item => item.modelKey === modelKey);
  if (!model) throw new Error("请选择有效的 Symphony 模型。");
  if (!refs.length || refs.length > 10) throw new Error("Symphony 需要 1–10 张参考图片。");
  if (prompt.trim().length > 12000) throw new Error("Symphony 制作要求最多 12000 字。");
  const form = new FormData();
  form.set("id", id.slice(symphonyPrefix.length));
  form.set("prompt", prompt);
  form.set("modelName", model.modelName);
  form.set("videoPreferences", JSON.stringify(symphonyPreferences(modelKey, params)));
  let total = 0;
  for (const ref of refs) {
    if (!/^image\/(png|jpeg|webp)$/i.test(ref.mimeType)) throw new Error("Symphony 仅支持 JPG、PNG 和 WebP 参考图片。");
    const response = await fetch(ref.source);
    if (!response.ok) throw new Error(`无法读取参考图片「${ref.name}」。`);
    const blob = await response.blob();
    if (!blob.size || blob.size > 10 * 1024 * 1024) throw new Error("单张参考图片须在 10 MB 以内。");
    total += blob.size;
    if (total >= 32 * 1024 * 1024) throw new Error("参考图片总大小须小于 32 MB。");
    form.append("file", blob, ref.name);
  }
  return form;
}
