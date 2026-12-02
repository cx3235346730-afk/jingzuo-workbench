import { NextResponse } from "next/server";
import { MAX_REQUEST_BYTES, dispatchConfiguredChat } from "@/server/lib/providers";
import { ChatHttpError } from "@/server/lib/providers/openai";
import { resolveGptCanvasModel } from "@/server/lib/canvas/gpt-model-catalog";
import { readServerConfig } from "@/server/lib/config";
import type { ChatWireMessage } from "@/server/lib/providers/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatRequest = { messages?: ChatWireMessage[]; canvasModelKey?: string };

export async function POST(request: Request) {
  try {
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: "对话附件过大，请减少图片数量或压缩后重试。" }, { status: 413 });
    }

    const body = (await request.json()) as ChatRequest;
    const config = readServerConfig();
    if (body.canvasModelKey !== undefined) {
      try { config.chatModel = await resolveGptCanvasModel("text", body.canvasModelKey); }
      catch { throw new ChatHttpError(400, "所选文本模型当前不可用，请重新选择模型。"); }
      config.provider = "openai";
    }
    const result = await dispatchConfiguredChat(config, { messages: body.messages ?? [] });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ChatHttpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
