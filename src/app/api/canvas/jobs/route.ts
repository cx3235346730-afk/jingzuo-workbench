import { symphonyCanvasJob, symphonyPrefix } from "@/lib/canvas-symphony";
import type { TkJob } from "@/lib/tk-video";
import { db, enabled, fields, guarded, idSchema, invalid, member, owned } from "@/server/lib/tk-video/service";
import { isCanvasGeminiModel } from "@/lib/canvas-gemini";
import { canvasGeminiCookie, hasCanvasGeminiAccess } from "@/server/lib/canvas/gemini-access";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cancelCanvasVideoJob, getCanvasJob, startCanvasJob, type CanvasRunInput } from "@/server/lib/canvas/libtv";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;
export async function POST(request: Request) {
  try {
    // Nine 10MiB images plus one 50MiB video need ~187MiB after base64 encoding.
    if (Number(request.headers.get("content-length")) > 200 * 1024 * 1024) throw new Error("单次提交素材不能超过 200 MB。");
    const body = await request.json() as CanvasRunInput;
    if (isCanvasGeminiModel(body.modelKey) && !hasCanvasGeminiAccess((await cookies()).get(canvasGeminiCookie)?.value)) {
      return NextResponse.json({ error: "请在工作台主机上使用个人 Gemini。" }, { status: 403 });
    }
    const job = await startCanvasJob(body);
    return NextResponse.json({ job }, { status: 202 });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "无法提交节点任务。" }, { status: 400 }); }
}
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (id.startsWith(symphonyPrefix)) return guarded(async () => {
    const job = await owned(id.slice(symphonyPrefix.length), await member());
    return Response.json({ job: symphonyCanvasJob(job, enabled()) });
  });
  try {
    const job = await getCanvasJob(id);
    if (job.provider === "gemini" && !hasCanvasGeminiAccess((await cookies()).get(canvasGeminiCookie)?.value)) return NextResponse.json({ error: "此设备无权读取个人 Gemini 任务。" }, { status: 403 });
    return NextResponse.json({ job }, { headers: { "Cache-Control": "no-store" } });
  }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "无法查询节点任务。" }, { status: 404 }); }
}
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (id.startsWith(symphonyPrefix)) return guarded(async () => {
    const owner = await member();
    const key = idSchema.parse(id.slice(symphonyPrefix.length));
    const {data,error} = await db().from("tk_video_jobs")
      .update({phase:"closed",reason:"提交人已撤回",updated_at:new Date().toISOString()})
      .eq("id",key).eq("owner_id",owner).eq("phase","queued").select(fields).maybeSingle<TkJob>();
    if (error) invalid("无法撤回排队任务",503);
    const job = data ?? await owned(key,owner);
    if (job.phase !== "closed" || job.reason !== "提交人已撤回") invalid("仅可撤回尚未被执行机领取的任务",409);
    return Response.json({ job:symphonyCanvasJob(job) });
  });
  try { return NextResponse.json({ job: await cancelCanvasVideoJob(new URL(request.url).searchParams.get("id") ?? "") }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "无法取消视频任务。" }, { status: 409 }); }
}
