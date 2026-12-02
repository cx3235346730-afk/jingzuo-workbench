type PendingVideo = { id: string | number; category: string; status?: string };

/** Only query existing submitted videos; reading a library never starts or retries a job. */
export function pendingStudioVideoIds(records: PendingVideo[]) {
  return [...new Set(records.filter(record => record.status === "submitted" && record.category.includes("视频")).map(record => String(record.id)))].sort();
}

export async function refreshPendingStudioVideos(ids: string[], signal?: AbortSignal, fetcher: typeof fetch = fetch) {
  for (let start = 0; start < ids.length; start += 20) {
    signal?.throwIfAborted();
    const response = await fetcher(`/api/libtv/video?ids=${encodeURIComponent(ids.slice(start, start + 20).join(","))}`, { cache: "no-store", signal });
    if (!response.ok) throw new Error("视频状态暂时无法更新，已保留现有作品。");
  }
}
