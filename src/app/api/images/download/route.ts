import { NextResponse } from "next/server";
import {
  contentDispositionFilename,
  createZip,
  getContentType,
  getExtension,
  readImageUrl,
  sanitizeFilename,
  type ZipEntry,
} from "@/server/lib/download/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_DOWNLOAD_IMAGES = 20;

type DownloadRequest = {
  imageUrls?: string[];
  name?: string;
  single?: boolean;
};

export async function POST(request: Request) {
  const body = (await request.json()) as DownloadRequest;
  const imageUrls = [...new Set(body.imageUrls ?? [])].slice(0, MAX_DOWNLOAD_IMAGES);

  if (!imageUrls.length) {
    return NextResponse.json({ error: "缺少图片" }, { status: 400 });
  }

  const baseName = sanitizeFilename(body.name ?? "generated-images", "generated-images");

  if (body.single) {
    const url = imageUrls[0]!;
    const data = await readImageUrl(url);
    const extension = getExtension(url);
    if (!data) return NextResponse.json({ error: "图片读取失败" }, { status: 404 });

    return new NextResponse(data, {
      headers: { "Content-Type": getContentType(extension), "Content-Disposition": contentDispositionFilename(baseName, extension) },
    });
  }

  const entries = (
    await Promise.all(
      imageUrls.map(async (url, index) => {
        const data = await readImageUrl(url);
        if (!data) return null;
        return { name: `${baseName}-${String(index + 1).padStart(2, "0")}${getExtension(url)}`, data } satisfies ZipEntry;
      }),
    )
  ).filter((entry): entry is ZipEntry => Boolean(entry));

  if (!entries.length) {
    return NextResponse.json({ error: "图片读取失败" }, { status: 404 });
  }

  const zip = createZip(entries);
  return new NextResponse(zip, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": contentDispositionFilename(baseName, ".zip") },
  });
}
