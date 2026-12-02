import type { CreativeRecord } from "@/server/lib/creative/records";
import type { VideoRecord } from "@/server/lib/video/records";

export type StudioRecord = Omit<CreativeRecord, "status"> & {
  status?: "completed" | "submitted" | "failed" | "cancelled";
  videoUrl?: string;
  posterUrl?: string;
};

export function isStudioVideoSource(source: string) {
  return /^data:video\//i.test(source) || /\.(?:mp4|webm|mov|m4v)(?:[?#]|$)/i.test(source);
}

export function getStudioRecordCover(record: StudioRecord) {
  const video = record.category.includes("视频");
  const completed = !record.status || record.status === "completed";
  const videoSource = video && completed
    ? record.videoUrl || (isStudioVideoSource(record.source) ? record.source : "")
    : "";
  const imageSource = record.posterUrl || (video
    ? !isStudioVideoSource(record.source) && !/^data:(?!image\/)/i.test(record.source) && record.source !== record.videoUrl ? record.source : ""
    : record.source);
  const message = !video ? "封面暂时无法加载"
    : record.status === "submitted" ? "视频生成中"
      : record.status === "failed" ? "视频生成失败"
        : record.status === "cancelled" ? "任务已取消"
          : "视频暂时无法加载";
  return { video, videoSource, imageSource, message };
}

/** Seek just past the opening frame; do not start playback or regenerate media. */
export function getStudioVideoCoverTime(duration: number) {
  return Number.isFinite(duration) && duration > 0 ? Math.min(0.5, duration / 2) : 0;
}

/** Keep private provider fields out of the library and prefer authoritative video status. */
export function mergeStudioRecords(images: CreativeRecord[], videos: VideoRecord[]): StudioRecord[] {
  const records = new Map<string, StudioRecord>(images.map(record => [String(record.id), record]));
  for (const video of videos) {
    const previous = records.get(String(video.id));
    const posterUrl = video.posterUrl || (previous?.source && !isStudioVideoSource(previous.source) ? previous.source : undefined);
    const model = video.model?.trim() || video.libtvSettings?.model?.trim() || (previous?.category.includes("视频") ? previous.model?.trim() : undefined);
    records.set(String(video.id), {
      id: video.id, title: video.title, category: "视频", source: video.source,
      prompt: video.prompt, status: video.status, createdAt: video.createdAt,
      ...(video.videoUrl ? { videoUrl: video.videoUrl } : {}),
      ...(posterUrl ? { posterUrl } : {}),
      ...(video.ratio ? { ratio: video.ratio } : {}),
      ...(video.duration ? { duration: video.duration } : {}),
      ...(model ? { model } : {}),
    });
  }
  return [...records.values()].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}
