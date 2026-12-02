export function getVideoGenerationLabel(video: { status: "submitted" | "completed" | "failed" | "cancelled"; generationState?: "queued" | "submitting" | "running"; progressPercent?: number }) {
  if (video.status !== "submitted") return { completed: "已完成", failed: "生成失败", cancelled: "已取消" }[video.status];
  if (video.generationState === "queued") return "等待提交";
  if (video.generationState === "submitting") return "正在提交";
  return video.progressPercent !== undefined ? `正在生成 · ${video.progressPercent}%` : "正在生成";
}
