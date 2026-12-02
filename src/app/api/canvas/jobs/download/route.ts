import { cookies } from "next/headers";
import { canvasGeminiCookie, hasCanvasGeminiAccess } from "@/server/lib/canvas/gemini-access";
import { downloadCanvasJob } from "@/server/lib/canvas/libtv";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 600;
export async function GET(request: Request) {
  try {
    const file = await downloadCanvasJob(new URL(request.url).searchParams.get("id") ?? "", hasCanvasGeminiAccess((await cookies()).get(canvasGeminiCookie)?.value));
    return new Response(new Uint8Array(file.bytes), { headers: { "Content-Type": file.mimeType, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "此设备无权读取个人 Gemini 任务。") return Response.json({ error: message }, { status: 403 });
    const safeMessages = ["生成尚未完成，暂时无法下载。", "本地视频尚未生成完成。", "无法确认 LibTV 账号状态，请检查登录后重试。"];
    return Response.json({ error: safeMessages.includes(message) ? message : "下载失败，请检查 LibTV 登录状态或网络连接后重试。" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
