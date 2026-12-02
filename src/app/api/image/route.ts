import { NextResponse } from "next/server";
import { generateImagesForRoute, getMaxImageRequestBytes, type ImageRequest } from "@/server/lib/image/generate";
import { storyStream } from "@/server/lib/product-story";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > getMaxImageRequestBytes()) {
    return NextResponse.json({ error: "参考图片总大小过大，请减少图片数量或压缩后重试。" }, { status: 413 });
  }

  const body = (await request.json()) as ImageRequest;
  if (body.keepAlive) return storyStream(async () => {
    const outcome = await generateImagesForRoute(body);
    return outcome.ok ? outcome.result : { error: outcome.error };
  });
  const outcome = await generateImagesForRoute(body);

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  // Both response modes preserve the per-image, allowlisted generation diagnostics.
  return NextResponse.json(outcome.result);
}
