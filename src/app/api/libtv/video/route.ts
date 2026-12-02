import { NextResponse } from "next/server";
import { getPublicVideoErrorMessage } from "@/lib/video/public-error";
import { stripVideoProviderLinks } from "@/lib/video/public-record";
import { cancelVideoBatchSetup, cancelVideoGeneration, generateVideo, generateVideoBatch, refreshSubmittedVideos, refreshSubmittedVideoStatuses, retryVideoGeneration, VideoHttpError, type GenerateVideoBatchRequest, type GenerateVideoRequest } from "@/server/lib/video/generate";

export const runtime = "nodejs";
export const maxDuration = 600;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ids = new URL(request.url).searchParams.get("ids")
    ?.split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 20) ?? [];
  const records = ids.length
    ? await refreshSubmittedVideoStatuses(ids)
    : await refreshSubmittedVideos();
  return NextResponse.json(stripVideoProviderLinks({ records }), { headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as GenerateVideoRequest & GenerateVideoBatchRequest;
    const result = Array.isArray(body.videos) ? await generateVideoBatch(body) : await generateVideo(body);
    return NextResponse.json(stripVideoProviderLinks(result));
  } catch (error) {
    if (error instanceof VideoHttpError) {
      return NextResponse.json({ error: getPublicVideoErrorMessage(error, "视频生成失败，请稍后重试。") }, { status: error.status });
    }
    return NextResponse.json({ error: getPublicVideoErrorMessage(error, "视频生成失败，请稍后重试。") }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json() as { id?: string };
    const id = body.id?.trim();
    if (!id) return NextResponse.json({ error: "缺少要重试的视频任务。" }, { status: 400 });
    return NextResponse.json(stripVideoProviderLinks(await retryVideoGeneration(id)));
  } catch (error) {
    if (error instanceof VideoHttpError) return NextResponse.json({ error: getPublicVideoErrorMessage(error, "重新生成视频失败。") }, { status: error.status });
    return NextResponse.json({ error: getPublicVideoErrorMessage(error, "重新生成视频失败。") }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const searchParams = new URL(request.url).searchParams;
    const batchId = searchParams.get("batchId")?.trim();
    if (batchId) {
      if (!cancelVideoBatchSetup(batchId)) return NextResponse.json({ error: "该批次已经提交完成或不存在。" }, { status: 404 });
      return NextResponse.json({ cancelled: true });
    }
    const ids = searchParams.get("ids")
      ?.split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 10) ?? [];
    if (!ids.length) return NextResponse.json({ error: "缺少要取消的视频任务。" }, { status: 400 });
    const settledResults = await Promise.allSettled(ids.map(cancelVideoGeneration));
    const results = settledResults.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    const errors = settledResults.flatMap((result, index) => result.status === "rejected"
      ? [{
          id: ids[index],
          message: getPublicVideoErrorMessage(result.reason, "取消视频生成失败。"),
          status: result.reason instanceof VideoHttpError ? result.reason.status : 500,
        }]
      : []);
    if (!results.length && errors.length) {
      return NextResponse.json({ error: errors[0].message, errors }, { status: errors[0].status });
    }
    return NextResponse.json(stripVideoProviderLinks({ records: results.map((result) => result.record), results, errors }));
  } catch (error) {
    if (error instanceof VideoHttpError) return NextResponse.json({ error: getPublicVideoErrorMessage(error, "取消视频生成失败。") }, { status: error.status });
    return NextResponse.json({ error: getPublicVideoErrorMessage(error, "取消视频生成失败。") }, { status: 500 });
  }
}
