import { fetchJsonWithRetry, readResponseBody } from "../fetch-client";
import { getChatUpstreamErrorMessage } from "../errors";
import { textOnlyContent } from "../chat-message";
import type { ServerConfig, ChatApiStyle } from "../config";
import type { ChatRequest, ChatResult, ChatWireMessage } from "./types";

type OpenAIContentPart = { text?: string; type?: string };
type OpenAIOutputItem = { content?: OpenAIContentPart[] };
type OpenAIResponse = { output_text?: string; output?: OpenAIOutputItem[] };
type OpenAIStreamError = { code?: string; message?: string };
type OpenAIStreamEvent = { type?: string; delta?: string; response?: OpenAIResponse & { incomplete_details?: { reason?: string }; error?: OpenAIStreamError }; error?: OpenAIStreamError; code?: string; message?: string };
type OpenAIChatCompletionResponse = { choices?: Array<{ message?: { content?: string } }> };
type OpenAIResponsesInputPart =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail?: "low" | "high" | "auto" | "original" };

export function buildOpenAIResponsesInput(messages: ChatWireMessage[]) {
  return messages.map((message) => {
    if (typeof message.content === "string") {
      return { role: message.role, content: message.content };
    }

    const content = message.content.flatMap<OpenAIResponsesInputPart>((part) => {
      if (part.type === "text" && part.text?.trim()) {
        return [{ type: "input_text", text: part.text }];
      }
      const imageUrl = part.type === "image_url" ? part.image_url?.url?.trim() : "";
      return imageUrl ? [{ type: "input_image", image_url: imageUrl, ...(part.image_url?.detail ? { detail: part.image_url.detail } : {}) }] : [];
    });
    return { role: message.role, content };
  });
}

function getOpenAIText(data: OpenAIResponse) {
  if (data.output_text) return data.output_text;
  return (
    data.output
      ?.flatMap((item) => item.content ?? [])
      .map((part) => part.text)
      .filter(Boolean)
      .join("\n")
      .trim() ?? ""
  );
}

export function parseOpenAIResponseStream(raw: string): OpenAIResponse {
  let completed: OpenAIResponse | undefined;
  let deltas = "";
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const value = line.slice(5).trim();
    if (!value || value === "[DONE]") continue;
    let event: OpenAIStreamEvent;
    try { event = JSON.parse(value); } catch { continue; }
    if (event.type === "error" || event.type === "response.failed" || event.type === "response.incomplete") {
      // Interpret known causes, never expose raw gateway messages or partial user content.
      const reason = event.response?.incomplete_details?.reason;
      const error = event.error ?? event.response?.error ?? event;
      const cause = `${error.code || ""} ${error.message || ""}`;
      const message = reason === "max_output_tokens" ? "模型回复达到输出上限，详细方案未完整返回；请减少本次图片数量后重新分析。"
        : reason === "content_filter" ? "模型输出被上游内容检查中止，尚未得到完整结果。"
        : /unexpected\s+EOF|stream[_ ]read|premature\s+close/i.test(cause) ? "API网关读取上游流时意外断开，尚未得到完整结果；可稍后重试。"
        : /rate[_ -]?limit|too many requests/i.test(cause) ? "上游服务达到速率限制，请稍后重试。"
        : /timed?\s*out|timeout/i.test(cause) ? "上游模型响应超时，尚未得到完整结果；请稍后重试。"
        : "模型流式回复未完整完成，请重试。";
      throw new ChatHttpError(502, message);
    }
    if (event.type === "response.output_text.delta") deltas += event.delta || "";
    if (event.type === "response.completed") completed = event.response;
  }
  // A truncated stream must never become a successful partial analysis.
  if (!completed) throw new ChatHttpError(502, "模型连接中断，尚未收到完整分析，请重试。");
  return getOpenAIText(completed) ? completed : { output_text: deltas };
}

function getOpenAIChatText(data: OpenAIChatCompletionResponse) {
  return data.choices?.[0]?.message?.content?.trim() ?? "";
}

export async function callOpenAIChat(config: ServerConfig, request: ChatRequest): Promise<ChatResult> {
  if (!config.openaiApiKey) {
    throw new Error("缺少 OPENAI_API_KEY");
  }

  const apiStyle: ChatApiStyle = config.openaiApiStyle === "chat" || config.openaiApiStyle === "chat-completions" ? "chat-completions" : "responses";

  if (apiStyle === "chat-completions") {
    const { response, responseBody } = await fetchJsonWithRetry(
      `${config.openaiBaseUrl}/chat/completions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.openaiApiKey}` },
        body: JSON.stringify({
          model: config.chatModel,
          max_tokens: request.maxOutputTokens ?? config.chatMaxOutputTokens,
          ...(request.reasoningEffort ? { reasoning_effort: request.reasoningEffort } : {}),
          messages: request.messages.map((message) => ({
            role: message.role,
            content: message.content,
          }) satisfies { role: ChatWireMessage["role"]; content: ChatWireMessage["content"] }),
        }),
        signal: request.signal,
      },
      { timeoutMs: request.upstreamTimeoutMs ?? config.chatUpstreamTimeoutMs },
    );

    if (!response.ok) {
      throw new ChatHttpError(response.status, getChatUpstreamErrorMessage(response.status, responseBody, "模型请求失败"));
    }

    const data = responseBody.data as OpenAIChatCompletionResponse;
    const text = getOpenAIChatText(data);
    if (!text) throw new ChatHttpError(502, "模型没有返回可用内容，请重试。");
    return { text, model: config.chatModel, provider: "openai", apiStyle };
  }

  const { response, responseBody } = await fetchJsonWithRetry(
    `${config.openaiBaseUrl}/responses`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.openaiApiKey}` },
      body: JSON.stringify({
        model: config.chatModel,
        max_output_tokens: request.maxOutputTokens ?? config.chatMaxOutputTokens,
        ...(request.reasoningEffort ? { reasoning: { effort: request.reasoningEffort } } : {}),
        input: buildOpenAIResponsesInput(request.messages),
        stream: true,
        store: false,
      }),
      signal: request.signal,
    },
    { timeoutMs: request.upstreamTimeoutMs ?? config.chatUpstreamTimeoutMs },
  );

  if (!response.ok) {
    throw new ChatHttpError(response.status, getChatUpstreamErrorMessage(response.status, responseBody, "模型请求失败"));
  }

  const data = (responseBody.data ?? parseOpenAIResponseStream(responseBody.raw)) as OpenAIResponse;
  const text = getOpenAIText(data);
  if (!text) throw new ChatHttpError(502, "模型没有返回可用内容，请重试。");
  return { text, model: config.chatModel, provider: "openai", apiStyle };
}

type AnthropicResponse = { content?: Array<{ text?: string; type?: string }> };

export async function callAnthropicChat(config: ServerConfig, request: ChatRequest): Promise<ChatResult> {
  const apiKey = config.anthropicAuthToken;
  if (!apiKey) throw new ChatHttpError(500, "缺少 ANTHROPIC_AUTH_TOKEN");

  const response = await fetch(`${config.anthropicBaseUrl}/v1/messages`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(request.upstreamTimeoutMs ?? config.chatUpstreamTimeoutMs),
    headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: config.chatModel,
      max_tokens: request.maxOutputTokens ?? config.chatMaxOutputTokens,
      messages: request.messages
        .filter((message) => message.role !== "system")
        .map((message) => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: textOnlyContent(message.content),
        })),
    }),
  });

  const responseBody = await readResponseBody(response);
  if (!response.ok) {
    const emptyGatewayError =
      response.status >= 500 && !responseBody.raw
        ? `本地 sub2api 网关返回 ${response.status} 且没有错误内容。请先打开 ${config.anthropicBaseUrl.replace(/\/antigravity$/, "")} 完成初始化，并在后台配置可用上游账号/API Key。`
        : getChatUpstreamErrorMessage(response.status, responseBody, "模型请求失败");
    throw new ChatHttpError(response.status, emptyGatewayError);
  }

  const data = responseBody.data as AnthropicResponse;
  const text = data.content?.map((part) => part.text).filter(Boolean).join("\n").trim() ?? "";
  if (!text) throw new ChatHttpError(502, "模型没有返回可用内容，请重试。");
  return { text, model: config.chatModel, provider: "anthropic" };
}

/** An error that already carries a user-facing Chinese message + HTTP status. */
export class ChatHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ChatHttpError";
    this.status = status;
  }
}
