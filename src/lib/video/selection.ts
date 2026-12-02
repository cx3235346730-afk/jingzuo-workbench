import type { WorkbenchResult } from "../workbench-creation";
import { getStudioRecordCover, type StudioRecord } from "../studio/library";
import { fetchDownloadBlob, getResponseDownloadFilename, saveBlobAsDownload } from "./browser-download";

export type DownloadableVideo = { id: string; title: string; videoUrl: string };
export type SelectionRect = { left: number; top: number; right: number; bottom: number };

export function uniqueDownloadableVideos(videos: DownloadableVideo[]) {
  return [...new Map(videos.filter(video => video.id && video.videoUrl).map(video => [video.id, video])).values()];
}

export function getWorkbenchDownloadableVideos(result: WorkbenchResult): DownloadableVideo[] {
  const videos = [result.video, ...(result.videos ?? []), ...Object.values(result.scriptVideos ?? {})];
  return uniqueDownloadableVideos(videos.flatMap(video => video?.status === "completed" && video.videoUrl
    ? [{ id: video.id, title: video.title || "商品视频", videoUrl: video.videoUrl }] : []));
}

export function getStudioDownloadableVideos(records: StudioRecord[]): DownloadableVideo[] {
  return uniqueDownloadableVideos(records.flatMap(record => {
    const cover = getStudioRecordCover(record);
    return cover.videoSource ? [{ id: String(record.id), title: record.title, videoUrl: cover.videoSource }] : [];
  }));
}

export function getVideoIdsInRectangle(rect: SelectionRect, targets: { rect: SelectionRect; ids: string[] }[]) {
  return [...new Set(targets.flatMap(target =>
    rect.left < target.rect.right && rect.right > target.rect.left && rect.top < target.rect.bottom && rect.bottom > target.rect.top
      ? target.ids : []))];
}

export async function requestSelectedVideoArchive(videos: DownloadableVideo[], fetcher: typeof fetch = fetch, signal?: AbortSignal) {
  const items = uniqueDownloadableVideos(videos);
  if (!items.length) throw new Error("请先选择已完成的视频。");
  if (items.length > 100) throw new Error("单次最多打包 100 个视频，请分批选择。");
  const { blob, response } = await fetchDownloadBlob("/api/videos/download", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ name: "境作视频", items }),
  }, "archive", fetcher);
  return { blob, filename: getResponseDownloadFilename(response, "境作视频.zip") };
}

/** Fetch and save one file at a time; a failed source must not discard the rest. */
export async function downloadSelectedVideosIndividually(videos: DownloadableVideo[], {
  fetcher = fetch,
  save = saveBlobAsDownload,
  onProgress,
}: {
  fetcher?: typeof fetch;
  save?: (blob: Blob, filename: string) => void;
  onProgress?: (current: number, total: number) => void;
} = {}) {
  const items = uniqueDownloadableVideos(videos);
  if (!items.length) throw new Error("请先选择已完成的视频。");
  const completed: string[] = [];
  const failed: { id: string; title: string; message: string }[] = [];
  const filenames = new Set<string>();
  for (const [index, video] of items.entries()) {
    onProgress?.(index + 1, items.length);
    try {
      const query = new URLSearchParams({ id: video.id, url: video.videoUrl, name: video.title });
      const { blob, response } = await fetchDownloadBlob(`/api/videos/download?${query}`, {}, "video", fetcher);
      const original = getResponseDownloadFilename(response, `${video.title || "视频"}.mp4`);
      const extension = original.match(/\.[^.]+$/)?.[0] || "";
      const stem = extension ? original.slice(0, -extension.length) : original;
      let filename = original;
      let suffix = 2;
      while (filenames.has(filename.toLowerCase())) filename = `${stem} (${suffix++})${extension}`;
      save(blob, filename);
      filenames.add(filename.toLowerCase());
      completed.push(video.id);
    } catch (failure) {
      failed.push({ id: video.id, title: video.title, message: failure instanceof Error ? failure.message : "下载失败，请稍后重试。" });
    }
  }
  return { completed, failed };
}
