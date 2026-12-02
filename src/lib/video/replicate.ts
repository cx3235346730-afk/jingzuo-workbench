export const replicateVideoFrameCount = 12;
export const maxReplicateVideoBytes = 250 * 1024 * 1024;
export const maxReplicateProductImages = 6;

const acceptedVideoMimeTypes = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);

const acceptedVideoExtensions = new Set(["mp4", "webm", "mov", "m4v"]);

type VideoFileLike = {
  name: string;
  size: number;
  type: string;
};

export function getReplicateVideoValidationError(file: VideoFileLike) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!acceptedVideoMimeTypes.has(file.type.toLowerCase()) && !acceptedVideoExtensions.has(extension)) {
    return "参考视频仅支持 MP4、WebM、MOV 或 M4V 格式。";
  }
  if (file.size <= 0) return "参考视频为空，请重新选择有效文件。";
  if (file.size > maxReplicateVideoBytes) return "参考视频不能超过 250MB，请压缩后重试。";
  return null;
}

export function getReplicateVideoFrameTimes(durationSeconds: number, frameCount = replicateVideoFrameCount) {
  const duration = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 1;
  const count = Math.max(1, Math.min(replicateVideoFrameCount, Math.floor(frameCount) || 1));
  const end = Math.max(0, duration - Math.min(0.08, duration / 10));

  return Array.from({ length: count }, (_, index) => {
    const ratio = count === 1 ? 0.5 : 0.04 + (index / (count - 1)) * 0.92;
    return Number(Math.min(end, Math.max(0, duration * ratio)).toFixed(3));
  }).filter((time, index, times) => index === 0 || time !== times[index - 1]);
}

export function formatReplicateFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function formatReplicateDuration(durationSeconds: number | undefined) {
  if (!durationSeconds || !Number.isFinite(durationSeconds)) return "";
  if (durationSeconds < 60) return `${Math.max(1, Math.round(durationSeconds))} 秒`;
  const minutes = Math.floor(durationSeconds / 60);
  const seconds = Math.round(durationSeconds % 60);
  return `${minutes} 分 ${seconds.toString().padStart(2, "0")} 秒`;
}

type ExistingReplicateDraft = { title: string; content: string };

/** Replicate batches may vary execution, but the reference video's causal
 * event chain must remain identical. This prevents "more variety" from turning
 * into ten unrelated AI-written stories. */
export function buildReplicateDraftDifferenceConstraint(
  existingDrafts: ExistingReplicateDraft[],
  startIndex: number,
) {
  const firstVersion = startIndex + 1;
  const lastVersion = startIndex + 10;
  const priorExecutions = existingDrafts.length
    ? existingDrafts.slice(-30).map((draft) => `${draft.title}｜${draft.content.replace(/\s+/g, " ").trim().slice(0, 120)}`).join("\n")
    : "";

  return [
    "【复刻方案差异边界】",
    `本批输出版本 ${firstVersion}–${lastVersion}。所有版本必须共用第一阶段锁定的同一条剧情事件链、同一因果关系、同一转折位置和同一结局功能。`,
    "10 份方案的差异只能来自：替换后的产品交互细节、相似场景的美术陈设、人物年龄/气质/造型、摄影机位、光线、表演力度、字幕措辞和声音设计。",
    "禁止为了差异化增加新的开场事件、人物目标、矛盾、解决办法、反转、产品功效或结局；禁止套用通用带货故事。",
    priorExecutions ? "续写批次要避开以下已经使用过的执行表面，但剧情骨架仍然不能改变：" : "同一批 10 个版本要有明显不同的执行表面，但不能产生 10 个不同故事。",
    priorExecutions,
  ].filter(Boolean).join("\n");
}

export function buildReplicateDurationConstraint(targetSeconds: number) {
  const safeSeconds = Math.max(1, Math.floor(Number(targetSeconds) || 1));
  const label = `${safeSeconds} 秒`;
  return [
    `【复刻模式最高优先级时长约束】目标时长是 ${label}。`,
    "不要使用开头钩子/信任桥梁/价值锚点/事实证明/行动号召等固定 AIDA 分段，也不要为填满时长增加新剧情。",
    `按照第一阶段锁定事件链在原片中的时间比例，把同一组事件等比映射到 0.0–${safeSeconds}.0 秒；原片事件的顺序、因果、转折与结局功能不能改变。`,
    `每个版本都要明确写“目标时长：${label}”；时间轴必须从 0.0 秒连续覆盖到 ${safeSeconds}.0 秒，无重叠、无空档。`,
    "目标时长较短时，只能压缩动作停顿、镜头停留和台词字数；不能删除关键事件，也不能用新的事件替代。",
  ].join("\n");
}
