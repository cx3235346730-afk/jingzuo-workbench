import { execFile } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { generatedImagesDir, publicDir } from "../paths";

const execFileAsync = promisify(execFile);

export type ZipEntry = { name: string; data: Buffer<ArrayBuffer> };
export type LazyZipEntry = { name: string; load: (signal: AbortSignal) => Promise<Buffer<ArrayBuffer> | null> };

export function sanitizeFilename(value: string, fallback: string) {
  return (value || fallback).replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/\s+/g, " ").trim().slice(0, 80) || fallback;
}

export function asciiFilename(value: string) {
  return (
    value
      .replace(/[^\x20-\x7E]/g, "-")
      .replace(/[<>:"/\\|?*]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "generated-images"
  );
}

export function contentDispositionFilename(value: string, extension = ".zip") {
  const suffix = extension.startsWith(".") ? extension : `.${extension}`;
  const ascii = asciiFilename(value);
  const encoded = encodeURIComponent(value).replace(/['()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}${suffix}"; filename*=UTF-8''${encoded}${suffix}`;
}

export function getExtension(url: string) {
  const cleanPath = url.split("?")[0]!.split("#")[0]!;
  const ext = path.extname(cleanPath).toLowerCase();
  return ext && ext.length <= 6 ? ext : ".png";
}

export function getContentType(extension: string) {
  if (extension === ".mp4") return "video/mp4";
  if (extension === ".webm") return "video/webm";
  if (extension === ".mov") return "video/quicktime";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  if (extension === ".gif") return "image/gif";
  return "image/png";
}

async function fetchRemoteFileWithCurl(url: string, signal?: AbortSignal): Promise<Buffer<ArrayBuffer> | null> {
  const temporaryFile = path.join(os.tmpdir(), `qyh-download-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  try {
    // Windows Schannel can fail when the certificate revocation service is
    // offline. curl's --ssl-no-revoke keeps TLS verification but skips only
    // that unavailable revocation lookup.
    await execFileAsync("curl.exe", [
      "--ssl-no-revoke", "--fail", "--location", "--silent", "--show-error",
      "--retry", "2", "--retry-all-errors", "--connect-timeout", "20", "--max-time", "180",
      "--output", temporaryFile, url,
    ], { windowsHide: true, maxBuffer: 1024 * 1024, signal });
    return (await readFile(temporaryFile)) as Buffer<ArrayBuffer>;
  } catch {
    signal?.throwIfAborted();
    return null;
  } finally {
    await rm(temporaryFile, { force: true }).catch(() => undefined);
  }
}

async function fetchRemoteFile(url: string, attempts = 3, signal?: AbortSignal): Promise<Buffer<ArrayBuffer> | null> {
  // On this portable Windows environment Node's TLS connection to the LibTV
  // CDN can spend ~15 seconds failing before the curl fallback succeeds. Use
  // the known-good native path first so archive downloads start immediately.
  if (process.platform === "win32") {
    const curlResult = await fetchRemoteFileWithCurl(url, signal);
    if (curlResult) return curlResult;
  }

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { cache: "no-store", signal });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      if (response.status < 500 && response.status !== 429) return null;
    } catch {
      signal?.throwIfAborted();
      // LibTV's CDN occasionally resets a TLS connection; retry below.
    }
    if (attempt < attempts - 1) await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
  }

  return null;
}

/**
 * Reads an image URL into a buffer regardless of origin:
 *  - `/generated-images/...` and other in-public paths are read from disk and
 *    confined to `publicDir` (traversal-safe);
 *  - `http(s)://` URLs are proxied through the server so cross-origin images
 *    can still be zipped/downloaded by the browser.
 */
export async function readImageUrl(url: string, options?: { signal?: AbortSignal }): Promise<Buffer<ArrayBuffer> | null> {
  options?.signal?.throwIfAborted();
  if (url.startsWith("/generated-images/")) {
    const filename = path.basename(url);
    const fullPath = path.join(generatedImagesDir, filename);
    if (!fullPath.startsWith(generatedImagesDir)) return null;
    return (await readFile(fullPath)) as Buffer<ArrayBuffer>;
  }

  if (url.startsWith("/") && !url.startsWith("//")) {
    const pathname = decodeURIComponent(url.split("?")[0]!.split("#")[0]!);
    const fullPath = path.join(publicDir, pathname);
    if (!fullPath.startsWith(publicDir)) return null;
    return (await readFile(fullPath)) as Buffer<ArrayBuffer>;
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return fetchRemoteFile(url, 3, options?.signal);
  }

  return null;
}

function makeCrcTable() {
  return Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return value >>> 0;
  });
}

const crcTable = makeCrcTable();

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function uint16(value: number) {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value);
  return buffer;
}

function uint32(value: number) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0);
  return buffer;
}

/** Minimal store-only ZIP builder (no compression needed for already-compressed
 *  PNG/JPEG payloads). Avoids a native zip dependency. */
export function createZip(entries: ZipEntry[]) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = Buffer.concat([
      uint32(0x04034b50), uint16(20), uint16(0x0800), uint16(0), uint16(0), uint16(0),
      uint32(crc), uint32(size), uint32(size), uint16(name.length), uint16(0), name,
    ]);

    const centralHeader = Buffer.concat([
      uint32(0x02014b50), uint16(20), uint16(20), uint16(0x0800), uint16(0), uint16(0), uint16(0),
      uint32(crc), uint32(size), uint32(size), uint16(name.length), uint16(0), uint16(0), uint16(0),
      uint16(0), uint32(0), uint32(offset), name,
    ]);

    localParts.push(localHeader, entry.data);
    centralParts.push(centralHeader);
    offset += localHeader.length + entry.data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.concat([
    uint32(0x06054b50), uint16(0), uint16(0), uint16(entries.length), uint16(entries.length),
    uint32(centralDirectory.length), uint32(offset), uint16(0),
  ]);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

/** Streams a store-only ZIP one entry at a time. Video archives can contain
 * hundreds of megabytes, so retaining every MP4 plus a second full ZIP buffer
 * made the old endpoint slow and memory hungry. Each pull now holds only one
 * source file while the browser is already receiving the archive. */
export function createZipStream(entries: LazyZipEntry[], signal?: AbortSignal) {
  const centralParts: Buffer[] = [];
  const cancellation = new AbortController();
  const abort = () => cancellation.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const cleanup = () => signal?.removeEventListener("abort", abort);
  let index = 0;
  let offset = 0;
  let finished = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (finished) return;

      if (index < entries.length) {
        const entry = entries[index]!;
        let data: Buffer<ArrayBuffer> | null;
        try { data = await entry.load(cancellation.signal); }
        catch (error) {
          if (finished) return;
          finished = true;
          cleanup();
          controller.error(error);
          return;
        }
        if (finished) return;
        if (!data) {
          finished = true;
          cleanup();
          controller.error(new Error(`无法读取视频源：${entry.name}`));
          return;
        }

        const name = Buffer.from(entry.name, "utf8");
        const crc = crc32(data);
        const size = data.length;
        const localHeader = Buffer.concat([
          uint32(0x04034b50), uint16(20), uint16(0x0800), uint16(0), uint16(0), uint16(0),
          uint32(crc), uint32(size), uint32(size), uint16(name.length), uint16(0), name,
        ]);
        const centralHeader = Buffer.concat([
          uint32(0x02014b50), uint16(20), uint16(20), uint16(0x0800), uint16(0), uint16(0), uint16(0),
          uint32(crc), uint32(size), uint32(size), uint16(name.length), uint16(0), uint16(0), uint16(0),
          uint16(0), uint32(0), uint32(offset), name,
        ]);

        centralParts.push(centralHeader);
        offset += localHeader.length + data.length;
        index += 1;
        controller.enqueue(localHeader);
        controller.enqueue(data);
        return;
      }

      const centralDirectory = Buffer.concat(centralParts);
      const end = Buffer.concat([
        uint32(0x06054b50), uint16(0), uint16(0), uint16(entries.length), uint16(entries.length),
        uint32(centralDirectory.length), uint32(offset), uint16(0),
      ]);
      finished = true;
      cleanup();
      if (centralDirectory.length) controller.enqueue(centralDirectory);
      controller.enqueue(end);
      controller.close();
    },
    cancel() {
      finished = true;
      cancellation.abort();
      cleanup();
    },
  });
}
