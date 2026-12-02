import type { VideoRecord } from "./records";

export function getVideoRetryBlockReason(record: VideoRecord) {
  if (record.videoUrl || record.status === "completed") return "视频已经生成完成，无需重试。";
  if (record.status === "submitted") return "视频仍在生成中，请等待当前任务完成。";
  if (record.status === "cancelled") return "已取消的任务节点已删除，请从方案重新提交。";
  if (record.status !== "failed") return "该视频任务当前无法重试。";
  return null;
}

export function prepareVideoRecordRetry(record: VideoRecord, submittedAt = Date.now()): VideoRecord {
  return {
    ...record,
    status: "submitted",
    error: undefined,
    attempts: (record.attempts ?? 1) + 1,
    lastSubmittedAt: submittedAt,
    generationState: "queued",
    generationStartedAt: undefined,
    taskId: undefined,
    progressPercent: undefined,
  };
}
