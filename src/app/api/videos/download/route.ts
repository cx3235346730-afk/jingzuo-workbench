import { NextResponse } from "next/server";
import { cleanVideoOutputTitle } from "@/lib/video/batch";
import { contentDispositionFilename, createZipStream, getContentType, getExtension, readImageUrl, sanitizeFilename } from "@/server/lib/download/zip";
import {
  buildVideoDownloadEntries,
  buildVideoDownloadSources,
  isAllowedVideoDownloadUrl,
  openRemoteVideoDownload,
} from "@/server/lib/video/download";
import { readVideoRecords } from "@/server/lib/video/records";
import { readRecoveredVideoDownloads, selectRecoveredVideoDownload } from "@/server/lib/video/recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;

const MAX_DOWNLOAD_VIDEOS = 100;

type DownloadRequestItem = { id: string; title: string; videoUrl: string };

function parseDownloadRequest(value: unknown) {
  if (!value || typeof value !== "object") return { name: "商品短视频", items: [] as DownloadRequestItem[] };
  const body = value as { ids?: unknown; items?: unknown; name?: unknown };
  const rawItems = Array.isArray(body.items)
    ? body.items.map((item) => {
        if (!item || typeof item !== "object") return null;
        const record = item as { id?: unknown; title?: unknown; videoUrl?: unknown };
        return typeof record.id === "string" && record.id.trim()
          ? {
              id: record.id.trim(),
              title: typeof record.title === "string" ? record.title.trim() : "",
              videoUrl: typeof record.videoUrl === "string" ? record.videoUrl.trim() : "",
            }
          : null;
      })
    : Array.isArray(body.ids)
      ? body.ids.map((id) => typeof id === "string" && id.trim() ? { id: id.trim(), title: "", videoUrl: "" } : null)
      : [];
  const items = [...new Map(rawItems.filter((item): item is DownloadRequestItem => Boolean(item)).map((item) => [item.id, item])).values()];
  return {
    name: typeof body.name === "string" && body.name.trim() ? body.name.trim() : "商品短视频",
    items,
  };
}

export async function GET(request: Request) {
  try {
    const requestUrl = new URL(request.url);
    const requestedId = requestUrl.searchParams.get("id")?.trim() ?? "";
    if (!requestedId) return NextResponse.json({ error: "缺少要下载的视频编号。" }, { status: 400 });

    const requestedName = requestUrl.searchParams.get("name")?.trim() ?? "";
    const requestedVideoUrl = requestUrl.searchParams.get("url")?.trim() ?? "";
    const storedRecord = (await readVideoRecords()).find((item) => String(item.id) === requestedId);
    const recoveredRecord = selectRecoveredVideoDownload(
      await readRecoveredVideoDownloads(),
      requestedId,
      requestedName,
    );
    const record = storedRecord?.status === "completed" && storedRecord.videoUrl
      ? storedRecord
      : recoveredRecord
        ?? (isAllowedVideoDownloadUrl(requestedVideoUrl)
          ? { title: requestedName || "商品短视频", videoUrl: requestedVideoUrl, status: "completed" as const }
          : undefined);
    if (!record?.videoUrl || record.status !== "completed") {
      return NextResponse.json({ error: "该视频尚未生成完成，暂时无法下载。" }, { status: 409 });
    }

    const detectedExtension = getExtension(record.videoUrl);
    const extension = detectedExtension === ".png" ? ".mp4" : detectedExtension;
    const fallbackName = cleanVideoOutputTitle(record.title);
    const downloadName = sanitizeFilename(requestedName || fallbackName, fallbackName);

    if (/^https?:\/\//i.test(record.videoUrl)) {
      const streamed = await openRemoteVideoDownload(record.videoUrl, request.headers.get("range"), request.signal);
      const headers = new Headers({
        "Content-Type": extension === ".mp4" ? "video/mp4" : streamed.contentType || getContentType(extension),
        "Content-Disposition": contentDispositionFilename(downloadName, extension),
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
      });
      if (streamed.contentLength) headers.set("Content-Length", String(streamed.contentLength));
      if (streamed.contentRange) headers.set("Content-Range", streamed.contentRange);
      return new NextResponse(streamed.body, { status: streamed.status, headers });
    }

    const [entry] = await buildVideoDownloadEntries([{ url: record.videoUrl, title: record.title }]);
    if (!entry) return NextResponse.json({ error: "视频源暂时无法读取，请稍后重试下载。" }, { status: 502 });
    return new NextResponse(entry.data, {
      headers: {
        "Content-Type": getContentType(extension),
        "Content-Length": String(entry.data.byteLength),
        "Content-Disposition": contentDispositionFilename(downloadName, extension),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "视频下载失败，请稍后重试。" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = parseDownloadRequest(await request.json());
    if (!body.items.length) return NextResponse.json({ error: "请先选择要下载的视频。" }, { status: 400 });
    if (body.items.length > MAX_DOWNLOAD_VIDEOS) {
      return NextResponse.json({ error: `单次最多打包 ${MAX_DOWNLOAD_VIDEOS} 个视频，请分批选择。` }, { status: 413 });
    }

    const [storedRecords, recoveredRecords] = await Promise.all([readVideoRecords(), readRecoveredVideoDownloads()]);
    const recordsById = new Map(storedRecords.map((record) => [String(record.id), record]));
    const unresolvedTitles: string[] = [];
    const videos = body.items.flatMap((item) => {
      const storedRecord = recordsById.get(item.id);
      const record = storedRecord?.status === "completed" && storedRecord.videoUrl
        ? storedRecord
        : selectRecoveredVideoDownload(recoveredRecords, item.id, item.title)
          ?? (isAllowedVideoDownloadUrl(item.videoUrl)
            ? { title: item.title || "商品短视频", videoUrl: item.videoUrl, status: "completed" as const }
            : undefined);
      if (!record?.videoUrl) {
        unresolvedTitles.push(item.title || item.id);
        return [];
      }
      return [{ url: record.videoUrl, title: item.title || record.title }];
    });

    if (unresolvedTitles.length) {
      return NextResponse.json({
        error: `有 ${unresolvedTitles.length} 个视频记录已失效，请保留当前页面并重新生成或分批重试。`,
      }, { status: 409 });
    }

    const sources = buildVideoDownloadSources(videos);
    const archiveName = sanitizeFilename(body.name, "商品短视频");
    const stream = createZipStream(sources.map((source) => ({
      name: source.name,
      load: (signal) => readImageUrl(source.url, { signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]) }),
    })), request.signal);
    return new Response(stream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": contentDispositionFilename(archiveName, ".zip"),
        "Cache-Control": "no-store",
        "X-Archive-Entry-Count": String(sources.length),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "视频打包下载失败，请稍后重试。" }, { status: 500 });
  }
}
