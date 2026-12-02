import { readServerConfig, ensureConfigValidOnce, type ServerConfig } from "../config";
import { hasMessageContent, hydrateLocalImageUrls, limitMessages } from "../chat-message";
import { describeRequestError } from "../errors";
import { ChatHttpError, callAnthropicChat, callOpenAIChat } from "./openai";
import type { ChatRequest, ChatResult } from "./types";

export const MAX_REQUEST_BYTES = 24 * 1024 * 1024;

export async function dispatchChat(
  rawMessages: ChatRequest["messages"],
  signal?: AbortSignal,
  upstreamTimeoutMs?: number,
  reasoningEffort?: ChatRequest["reasoningEffort"],
  maxOutputTokens?: number,
): Promise<ChatResult> {
  return dispatchConfiguredChat(readServerConfig(), { messages: rawMessages, signal, upstreamTimeoutMs, reasoningEffort, maxOutputTokens });
}

export async function dispatchConfiguredChat(config: ServerConfig, options: Omit<ChatRequest, "maxContextMessages">): Promise<ChatResult> {
  ensureConfigValidOnce(config);

  const messages = await hydrateLocalImageUrls(limitMessages(options.messages.filter(hasMessageContent), 40));
  if (!messages.length) {
    throw new ChatHttpError(400, "缺少对话内容");
  }

  try {
    const request: ChatRequest = { ...options, messages, maxContextMessages: 40 };
    return config.provider === "anthropic" ? await callAnthropicChat(config, request) : await callOpenAIChat(config, request);
  } catch (error) {
    if (error instanceof ChatHttpError) throw error;
    throw new ChatHttpError(
      500,
      describeRequestError(error, { timeoutMessage: "模型响应超时，请稍后重试。", genericMessage: "未知错误" }),
    );
  }
}
