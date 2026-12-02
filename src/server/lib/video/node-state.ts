export type VideoNodeState = { nodeKey?: string; videoUrl?: string; taskId?: string; taskStatus?: number; progressPercent?: number; error?: string };

/** The official CLI returns generated video URLs as an array; older nodes may
 * contain a single string. Only inspect this output field, never parameters. */
function getGeneratedVideoUrl(value: unknown): string | undefined {
  const candidates = Array.isArray(value) ? value : [value];
  return candidates.find((candidate): candidate is string => (
    typeof candidate === "string" && /^https?:\/\//i.test(candidate.trim())
  ))?.trim();
}

/** Read the generated asset, never mistake an input/reference video for a result. */
export function getVideoNodeState(value: unknown): VideoNodeState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const node = value as Record<string, unknown>;
  const data = node.data && typeof node.data === "object" ? node.data as Record<string, unknown> : {};
  const task = data.taskInfo && typeof data.taskInfo === "object" ? data.taskInfo as Record<string, unknown> : {};
  const taskId = typeof task.taskId === "string" ? task.taskId : typeof node.taskId === "string" ? node.taskId : undefined;
  const rawStatus = task.status ?? node.status;
  const taskStatus = rawStatus === undefined ? undefined : Number(rawStatus);
  const progress = Number(task.progressPercent);
  const failedReason = task.failedReason;
  const videoUrl = taskStatus === 3 ? undefined : getGeneratedVideoUrl(data.url);
  return {
    ...(typeof node.nodeKey === "string" ? { nodeKey: node.nodeKey } : {}),
    ...(videoUrl ? { videoUrl } : {}),
    ...(taskId ? { taskId } : {}),
    ...(taskStatus !== undefined && Number.isFinite(taskStatus) ? { taskStatus } : {}),
    ...(task.progressPercent !== undefined && Number.isFinite(progress) ? { progressPercent: Math.max(0, Math.min(100, progress)) } : {}),
    ...(taskStatus === 3 ? { error: typeof failedReason === "string" && failedReason.trim() ? failedReason.trim() : "上游视频生成失败，请重试这条视频。" } : {}),
  };
}
