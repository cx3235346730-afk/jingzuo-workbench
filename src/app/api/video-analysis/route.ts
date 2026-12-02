import { NextResponse } from "next/server";
import { MAX_REQUEST_BYTES } from "@/server/lib/providers";
import type { ChatWireMessage } from "@/server/lib/providers/types";
import { createVideoAnalysisTask, getVideoAnalysisTask } from "@/server/lib/video/analysis-tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type VideoAnalysisRequest = {
  messages?: ChatWireMessage[];
  startIndex?: number;
  append?: boolean;
  analysisMode?: "replicate";
  replicateFrameTimes?: number[];
};

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: "分析素材过大，请减少图片数量或压缩后重试。" }, { status: 413 });
    }
    const body = await request.json() as VideoAnalysisRequest;
    if (!Array.isArray(body.messages) || !body.messages.length) {
      return NextResponse.json({ error: "缺少视频分析内容。" }, { status: 400 });
    }
    return NextResponse.json({
      task: await createVideoAnalysisTask({
        messages: body.messages,
        startIndex: body.startIndex,
        append: body.append,
        analysisMode: body.analysisMode,
        replicateFrameTimes: body.replicateFrameTimes,
      }),
    }, { status: 202 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "创建视频分析任务失败。" }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) return NextResponse.json({ error: "缺少视频分析任务编号。" }, { status: 400 });
  const task = await getVideoAnalysisTask(id);
  if (!task) return NextResponse.json({ error: "没有找到该视频分析任务。" }, { status: 404 });
  return NextResponse.json({ task }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
