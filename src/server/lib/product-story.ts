import { z } from "zod";
import { guardRequest } from "@/lib/visualflow/http";
import { redactSensitiveText } from "@/lib/visualflow/security";
import { dispatchChat } from "./providers/index";
import type { ChatWireMessage } from "./providers/types";

// Send legal JSON whitespace immediately and periodically while long multi-model jobs run.
// This keeps browser/proxy headers and idle timeouts from discarding a completed report.
export function storyStream(operation: (signal: AbortSignal) => Promise<unknown>) {
  const abort = new AbortController();
  const encoder = new TextEncoder();
  let closed = false;
  let heartbeat: ReturnType<typeof setInterval>;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(" \n"));
      heartbeat = setInterval(() => { if (!closed) controller.enqueue(encoder.encode(" \n")); }, 10_000);
      void operation(abort.signal).then(result => {
        if (!closed) controller.enqueue(encoder.encode(JSON.stringify(result)));
      }).catch(async error => {
        if (!closed) controller.enqueue(encoder.encode(JSON.stringify(await storyError(error).json())));
      }).finally(() => { clearInterval(heartbeat); if (!closed) { closed = true; controller.close(); } });
    },
    cancel() { closed = true; clearInterval(heartbeat); abort.abort(); },
  });
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

export async function readStoryRequest<T>(request: Request, schema: z.ZodType<T>) {
  guardRequest(request, "product-story", 20);
  // Limit actual streamed bytes, not just a client-controlled Content-Length.
  const reader = request.body?.getReader();
  if (!reader) throw new Error("请求内容为空");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64 * 1024 * 1024) { await reader.cancel(); throw new Error("参考图总大小超过 64 MB，请减少图片或压缩后重试。"); }
    chunks.push(value);
  }
  return schema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
}

export function storyImageParts(images: string[]) {
  return images.flatMap((url, index) => [
    { type: "text" as const, text: `参考图 ${index + 1}` },
    { type: "image_url" as const, image_url: { url, detail: "high" as const } },
  ]);
}

export async function storyJson<T>(messages: ChatWireMessage[], schema: z.ZodType<T>, signal: AbortSignal, tokens: number) {
  const result = await dispatchChat(messages, signal, 300_000, "high", tokens);
  const raw = result.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  try {
    return { value: schema.parse(JSON.parse(raw.slice(start, end + 1))), model: result.model };
  } catch {
    throw new Error("模型的详细报告未完整返回或格式不正确，请重试；本次未使用通用模板替代真实分析。");
  }
}

export function storyError(error: unknown) {
  const validation = error instanceof z.ZodError;
  const message = validation ? error.issues[0]?.message : error instanceof Error ? error.message : "服务暂不可用，请重试";
  const readable = /504|Gateway Time-out/i.test(message || "") ? "API网关等待模型超时。请稍后重试，或在本机网关中检查长请求超时配置；本次未伪造分析结果。" : message;
  return Response.json({ error: redactSensitiveText(readable || "输入不完整") }, { status: validation || error instanceof SyntaxError ? 400 : 502 });
}
