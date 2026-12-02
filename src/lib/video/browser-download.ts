export type BrowserDownloadKind = "video" | "archive" | "media" | "text";

type DownloadFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function isExpectedContentType(contentType: string, kind: BrowserDownloadKind) {
  const normalized = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (kind === "video") return normalized.startsWith("video/") || normalized === "application/octet-stream";
  if (kind === "media") return /^(image|video|audio)\//.test(normalized) || normalized === "application/zip" || normalized === "application/octet-stream";
  if (kind === "text") return normalized === "text/plain";
  return normalized === "application/zip" || normalized === "application/octet-stream";
}

async function readDownloadError(response: Response) {
  const data = await response.clone().json().catch(() => null) as { error?: unknown } | null;
  if (typeof data?.error === "string" && data.error.trim()) return data.error.trim();
  return response.status >= 500 ? "下载服务暂时不可用，请稍后重试。" : "下载请求未能完成，请重新尝试。";
}

export function getResponseDownloadFilename(response: Response, fallback: string) {
  const disposition = response.headers.get("content-disposition") ?? "";
  const utf8Name = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (utf8Name) {
    try {
      return decodeURIComponent(utf8Name.replace(/^"|"$/g, ""));
    } catch {
      // Fall through to the ASCII filename or the caller's safe fallback.
    }
  }
  return disposition.match(/filename="([^"]+)"/i)?.[1]?.trim() || fallback;
}

export async function fetchDownloadBlob(
  input: RequestInfo | URL,
  init: RequestInit,
  kind: BrowserDownloadKind,
  fetcher: DownloadFetch = fetch,
) {
  const response = await fetcher(input, { ...init, cache: "no-store" });
  if (!response.ok) throw new Error(await readDownloadError(response));

  const contentType = response.headers.get("content-type") ?? "";
  if (!isExpectedContentType(contentType, kind)) {
    throw new Error(await readDownloadError(response));
  }

  const blob = await response.blob();
  if (blob.size === 0) throw new Error("下载文件为空，请重新尝试。");
  return { blob, response };
}

export function saveBlobAsDownload(blob: Blob, filename: string) {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking immediately can race Chromium while it is handing a large blob
  // to the download manager. Keep it alive briefly, then release the memory.
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 10_000);
}
