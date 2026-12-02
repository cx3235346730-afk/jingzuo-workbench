import { spawn } from "node:child_process";
import { execFile } from "node:child_process";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { makeUniqueVideoOutputTitle } from "@/lib/video/batch";
import { getExtension, readImageUrl, sanitizeFilename, type ZipEntry } from "@/server/lib/download/zip";

const execFileAsync = promisify(execFile);

export type VideoByteRange = { start: number; end: number; length: number; contentRange: string };

export function parseVideoByteRange(value: string | null, totalLength: number | null): VideoByteRange | null {
  if (!value || !totalLength || totalLength <= 0) return null;
  const match = value.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) return null;

  const requestedStart = match[1] ? Number.parseInt(match[1], 10) : null;
  const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : null;
  if (requestedStart !== null && (!Number.isSafeInteger(requestedStart) || requestedStart >= totalLength)) return null;
  if (requestedEnd !== null && !Number.isSafeInteger(requestedEnd)) return null;

  const start = requestedStart ?? Math.max(0, totalLength - Math.max(1, requestedEnd ?? 0));
  const end = Math.min(totalLength - 1, requestedStart === null ? totalLength - 1 : requestedEnd ?? totalLength - 1);
  if (end < start) return null;
  return { start, end, length: end - start + 1, contentRange: `bytes ${start}-${end}/${totalLength}` };
}

export function buildWindowsVideoCurlArguments(url: string, range: VideoByteRange | null) {
  return [
    "--ssl-no-revoke", "--fail", "--location", "--silent", "--show-error",
    "--retry", "2", "--retry-all-errors", "--connect-timeout", "20", "--max-time", "600",
    ...(range ? ["--range", `${range.start}-${range.end}`] : []),
    url,
  ];
}

function parseCurlHead(stdout: string) {
  const blocks = stdout.split(/\r?\n\r?\n/).map((block) => block.trim()).filter(Boolean);
  const finalBlock = [...blocks].reverse().find((block) => /^HTTP\/\S+\s+\d+/i.test(block));
  const headers = new Map<string, string>();
  for (const line of finalBlock?.split(/\r?\n/).slice(1) ?? []) {
    const separator = line.indexOf(":");
    if (separator <= 0) continue;
    headers.set(line.slice(0, separator).trim().toLowerCase(), line.slice(separator + 1).trim());
  }
  const length = Number.parseInt(headers.get("content-length") ?? "", 10);
  return {
    contentLength: Number.isSafeInteger(length) && length > 0 ? length : null,
    contentType: headers.get("content-type") ?? null,
  };
}

async function readWindowsVideoHead(url: string) {
  try {
    const { stdout } = await execFileAsync("curl.exe", [
      "--ssl-no-revoke", "--fail", "--location", "--silent", "--show-error", "--head",
      "--connect-timeout", "10", "--max-time", "30", url,
    ], { windowsHide: true, maxBuffer: 128 * 1024 });
    return parseCurlHead(stdout);
  } catch {
    return { contentLength: null, contentType: null };
  }
}

export type RemoteVideoDownload = {
  body: ReadableStream<Uint8Array>;
  status: number;
  contentLength: number | null;
  contentRange: string | null;
  contentType: string | null;
};

async function openWindowsRemoteVideoDownload(url: string, rangeHeader: string | null, signal: AbortSignal): Promise<RemoteVideoDownload> {
  const metadata = await readWindowsVideoHead(url);
  const range = parseVideoByteRange(rangeHeader, metadata.contentLength);
  const curl = spawn("curl.exe", buildWindowsVideoCurlArguments(url, range), {
    windowsHide: true,
    stdio: ["ignore", "pipe", "ignore"],
  });
  await new Promise<void>((resolve, reject) => {
    curl.once("spawn", resolve);
    curl.once("error", reject);
  });
  if (!curl.stdout) throw new Error("视频下载流无法启动。");

  const abortDownload = () => curl.kill();
  if (signal.aborted) abortDownload();
  else signal.addEventListener("abort", abortDownload, { once: true });
  curl.once("close", () => signal.removeEventListener("abort", abortDownload));

  return {
    body: Readable.toWeb(curl.stdout) as ReadableStream<Uint8Array>,
    status: range ? 206 : 200,
    contentLength: range?.length ?? metadata.contentLength,
    contentRange: range?.contentRange ?? null,
    contentType: metadata.contentType,
  };
}

async function openFetchRemoteVideoDownload(url: string, rangeHeader: string | null, signal: AbortSignal): Promise<RemoteVideoDownload> {
  const safeRange = /^bytes=\d*-\d*$/i.test(rangeHeader?.trim() ?? "") ? rangeHeader!.trim() : null;
  const response = await fetch(url, {
    cache: "no-store",
    headers: safeRange ? { Range: safeRange } : undefined,
    signal,
  });
  if ((!response.ok && response.status !== 206) || !response.body) throw new Error(`视频源返回 ${response.status}。`);
  const length = Number.parseInt(response.headers.get("content-length") ?? "", 10);
  return {
    body: response.body,
    status: response.status === 206 ? 206 : 200,
    contentLength: Number.isSafeInteger(length) && length > 0 ? length : null,
    contentRange: response.headers.get("content-range"),
    contentType: response.headers.get("content-type"),
  };
}

export function openRemoteVideoDownload(url: string, rangeHeader: string | null, signal: AbortSignal) {
  return process.platform === "win32"
    ? openWindowsRemoteVideoDownload(url, rangeHeader, signal)
    : openFetchRemoteVideoDownload(url, rangeHeader, signal);
}

function uniqueFilename(title: string, extension: string, usedTitles: Set<string>) {
  return `${makeUniqueVideoOutputTitle(sanitizeFilename(title, "商品短视频"), usedTitles)}${extension}`;
}

export type VideoDownloadSource = { name: string; url: string };

/** Client-provided fallback URLs are accepted only from LibTV's HTTPS CDN.
 * This lets a refreshed page download its already-rendered video even after
 * the short-lived server record was evicted, without turning the proxy into
 * an arbitrary SSRF endpoint. */
export function isAllowedVideoDownloadUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && (url.hostname === "liblib.art" || url.hostname.endsWith(".liblib.art"))
      && /\.(?:mp4|webm|mov)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

export function buildVideoDownloadSources(videos: Array<{ url: string; title: string }>) {
  const usedTitles = new Set<string>();
  return videos.map((video) => {
    const detectedExtension = getExtension(video.url);
    const extension = detectedExtension === ".png" ? ".mp4" : detectedExtension;
    return { name: uniqueFilename(video.title, extension, usedTitles), url: video.url } satisfies VideoDownloadSource;
  });
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

export async function buildVideoDownloadEntries(
  videos: Array<{ url: string; title: string }>,
  readUrl: typeof readImageUrl = readImageUrl,
) {
  const sources = buildVideoDownloadSources(videos);
  const results = await mapWithConcurrency(sources, 3, async (source) => {
    const data = await readUrl(source.url);
    if (!data) return null;
    return { name: source.name, data } satisfies ZipEntry;
  });
  return results.filter((entry): entry is ZipEntry => Boolean(entry));
}
