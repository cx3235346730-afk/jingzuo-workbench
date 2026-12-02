import { z } from "zod";
import { apiErrorResponse, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { normalizeMercadoLibreProductImageUrl } from "@/lib/workflow/product-gallery";
import { createStoredZip } from "@/server/lib/archive/zip";

export const runtime = "nodejs";

const MAX_IMAGES = 60;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 200 * 1024 * 1024;

const requestSchema = z.object({
  itemId: z.string().trim().max(48).optional().default(""),
  images: z.array(z.string().url("图片地址无效").max(2048)).min(1).max(MAX_IMAGES),
});

const contentTypeExtensions: Record<string, string> = {
  "image/avif": "avif",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function imageExtension(response: Response, url: string) {
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (contentTypeExtensions[contentType]) return contentTypeExtensions[contentType];
  const pathExtension = new URL(url).pathname.match(/\.(avif|jpe?g|png|webp)$/i)?.[1]?.toLowerCase();
  return pathExtension === "jpeg" ? "jpg" : pathExtension || "jpg";
}

async function fetchImage(url: string) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
        headers: {
          Accept: "image/avif,image/webp,image/png,image/jpeg,image/*",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
        },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const declaredSize = Number(response.headers.get("content-length") ?? 0);
      if (declaredSize > MAX_IMAGE_BYTES) {
        throw new VisualFlowError("UPLOAD_INVALID", "商品图片文件过大，无法打包下载", 413, false);
      }
      const data = new Uint8Array(await response.arrayBuffer());
      if (data.byteLength === 0 || data.byteLength > MAX_IMAGE_BYTES) {
        throw new VisualFlowError("UPLOAD_INVALID", "商品图片内容异常，无法打包下载", 422, false);
      }
      return { data, extension: imageExtension(response, url) };
    } catch (error) {
      lastError = error;
      if (error instanceof VisualFlowError || attempt === 1) break;
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw lastError;
}

async function mapConcurrent<T, R>(
  values: T[],
  concurrency: number,
  mapper: (value: T, index: number) => Promise<R>,
) {
  const results = new Array<R>(values.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(values[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, () => worker()),
  );
  return results;
}

export async function POST(request: Request) {
  try {
    guardRequest(request, "workflow:gallery-download", 8);
    const body = await parseJson(request, requestSchema);
    const normalizedImages = body.images.map(normalizeMercadoLibreProductImageUrl);
    if (normalizedImages.some((url) => !url)) {
      throw new VisualFlowError(
        "VALIDATION_ERROR",
        "只能下载当前商品链接抓取到的美客多展示图",
        400,
        false,
      );
    }
    const images = [...new Set(normalizedImages)];
    const files = await mapConcurrent(images, 4, fetchImage);
    const totalBytes = files.reduce((total, file) => total + file.data.byteLength, 0);
    if (totalBytes > MAX_ARCHIVE_BYTES) {
      throw new VisualFlowError("UPLOAD_INVALID", "商品图片总体积过大，无法打包下载", 413, false);
    }

    const digits = Math.max(2, String(files.length).length);
    const archive = createStoredZip(
      files.map((file, index) => ({
        name: `${String(index + 1).padStart(digits, "0")}.${file.extension}`,
        data: file.data,
      })),
    );
    const safeItemId = body.itemId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 48) || "product";
    const filename = `MercadoLibre-${safeItemId}-${files.length}-images.zip`;

    return new Response(new Uint8Array(archive), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(archive.byteLength),
        "Content-Type": "application/zip",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof VisualFlowError) return apiErrorResponse(error);
    if (error instanceof DOMException && error.name === "AbortError") {
      return apiErrorResponse(
        new VisualFlowError("UPSTREAM_TIMEOUT", "下载商品图片超时，请重新尝试", 504, true),
      );
    }
    return apiErrorResponse(
      new VisualFlowError("UPSTREAM_UNAVAILABLE", "部分商品图片下载失败，请重新尝试", 502, true),
    );
  }
}
