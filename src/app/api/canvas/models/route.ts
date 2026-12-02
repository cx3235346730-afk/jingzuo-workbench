import { isSymphonyModel, symphonyModels, symphonySchema } from "@/lib/canvas-symphony";
import { enabled as executionEnabled, queueEnabled as symphonyEnabled } from "@/server/lib/tk-video/service";
import { isCanvasGeminiModel, geminiCanvasOptions, geminiCanvasSchema, supportsCanvasGemini } from "@/lib/canvas-gemini";
import { canvasGeminiCookie, hasCanvasGeminiAccess } from "@/server/lib/canvas/gemini-access";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { generatorKinds, type GeneratorKind } from "@/lib/canvas-models";
import { canvasModels, canvasModelSchema, canvasShortcuts } from "@/server/lib/canvas/libtv";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    if (query.has("shortcuts")) return NextResponse.json({ shortcuts: await canvasShortcuts() });
    const kind = query.get("kind") as GeneratorKind;
    if (!generatorKinds.includes(kind)) return NextResponse.json({ error: "节点类型无效。" }, { status: 400 });
    const key = query.get("model");
    const refresh = query.get("refresh") === "1";
    const music = kind === "audio" && query.get("mode") === "text2music";
    const personal = supportsCanvasGemini(kind) && hasCanvasGeminiAccess((await cookies()).get(canvasGeminiCookie)?.value);
    if (isCanvasGeminiModel(key)) return personal ? NextResponse.json({schema: geminiCanvasSchema}, {headers: {"Cache-Control":"no-store"}}) : NextResponse.json({error:"此设备未连接个人 Gemini。"}, {status:403});
    const result = key
      ? { schema: kind === "video" && isSymphonyModel(key) ? symphonySchema(symphonyEnabled(), key, executionEnabled(), process.env.TK_DESKTOP_BATCH === "true") : await canvasModelSchema(kind, key, refresh, music) }
      : { models: [...await canvasModels(music ? "text" : kind, refresh), ...(kind === "video" ? symphonyModels : []), ...(personal ? geminiCanvasOptions(kind) : [])] };
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "无法读取模型参数。" }, { status: 503 }); }
}
