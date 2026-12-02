import { NextResponse } from "next/server";
import { getCanvasModelFavoritesStore } from "@/server/lib/canvas/model-favorites";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const validKey = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200 && value.trim() === value;

export async function GET() {
  try { return NextResponse.json({ marks: getCanvasModelFavoritesStore().list() }, { headers }); }
  catch { return NextResponse.json({ error: "无法读取共享模型收藏。" }, { status: 500, headers }); }
}

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 100_000) return NextResponse.json({ error: "收藏数据过大。" }, { status: 413, headers });
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "收藏数据无效。" }, { status: 400, headers });
    const input = body as Record<string, unknown>;
    const store = getCanvasModelFavoritesStore();
    if (input.action === "set" && validKey(input.key) && typeof input.marked === "boolean") {
      return NextResponse.json({ marks: store.set(input.key, input.marked) }, { headers });
    }
    if (input.action === "migrate" && Array.isArray(input.keys) && input.keys.length <= 500 && input.keys.every(validKey)) {
      return NextResponse.json({ marks: store.migrate(input.keys) }, { headers });
    }
    return NextResponse.json({ error: "收藏数据无效。" }, { status: 400, headers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof SyntaxError ? "收藏数据格式无效。" : "保存共享模型收藏失败。" }, { status: error instanceof SyntaxError ? 400 : 500, headers });
  }
}
