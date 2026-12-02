import { NextResponse } from "next/server";
import { getH3ServiceStatus, H3HttpError, submitH3Job } from "@/server/lib/video/local-h3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  return NextResponse.json(await getH3ServiceStatus(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 200 * 1024 * 1024) throw new H3HttpError(413, "上传内容过大，请压缩参考素材。");
    const text = await request.text();
    if (Buffer.byteLength(text) > 200 * 1024 * 1024) throw new H3HttpError(413, "上传内容过大，请压缩参考素材。");
    const job = await submitH3Job(JSON.parse(text));
    return NextResponse.json({ job }, { status: 202 });
  } catch (error) {
    const status = error instanceof H3HttpError ? error.status : error instanceof SyntaxError ? 400 : 500;
    return NextResponse.json({ error: error instanceof SyntaxError ? "请求格式无效。" : error instanceof Error ? error.message : "H3 提交失败。" }, { status });
  }
}
