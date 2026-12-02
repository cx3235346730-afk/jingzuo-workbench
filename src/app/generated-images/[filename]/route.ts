import {
  generatedImageExists,
  getGeneratedImageContentType,
  readGeneratedImageAsset,
} from "@/server/lib/image/generated-asset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const assetHeaders = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "X-Content-Type-Options": "nosniff",
};

type GeneratedImageContext = {
  params: Promise<{ filename: string }>;
};

export async function GET(_request: Request, { params }: GeneratedImageContext) {
  const { filename } = await params;
  const asset = await readGeneratedImageAsset(filename);
  if (!asset) return new Response("Not found", { status: 404 });

  return new Response(asset.buffer, {
    headers: {
      ...assetHeaders,
      "Content-Type": asset.contentType,
      "Content-Length": String(asset.buffer.byteLength),
    },
  });
}

export async function HEAD(_request: Request, { params }: GeneratedImageContext) {
  const { filename } = await params;
  if (!(await generatedImageExists(filename))) return new Response(null, { status: 404 });

  return new Response(null, {
    headers: {
      ...assetHeaders,
      "Content-Type": getGeneratedImageContentType(filename),
    },
  });
}
