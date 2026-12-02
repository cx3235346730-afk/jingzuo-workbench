/**
 * Translates opaque upstream gateway errors into actionable Chinese messages.
 *
 * The local sub2api gateway frequently surfaces English runtime strings
 * ("temporarily unavailable", "no available account", image-generation tool
 * errors, ...). Users should never see those — every branch here maps them to a
 * short Chinese explanation that tells them exactly what to fix.
 */

type ParsedBody = { raw: string; data: Record<string, unknown> | null };

export const CHAT_MESSAGES = {
  timeout: "模型响应超时，请稍后重试。",
  noContent: "模型没有返回可用内容，请重试。",
  generic: "模型请求失败",
  missingOpenAIKey: "缺少 OPENAI_API_KEY",
  missingAnthropicKey: "缺少 ANTHROPIC_AUTH_TOKEN",
} as const;

export const IMAGE_MESSAGES = {
  missingPrompt: "缺少图片描述",
  missingKey: "缺少 OPENAI_API_KEY",
  failed: "图片生成失败",
  invalidReference: "参考图片格式无效，请重新上传图片。",
  unparseable: "图片生成接口返回了无法解析的内容",
  gatewayNotReady: "图片生成网关尚未就绪（上游返回 404），请重新启动 sub2api 并确认初始化已完成。",
  emptyResponse: "图片生成接口没有返回图片",
  unknown: "未知错误",
  groupDisabled: "当前 API Key 所属分组未开启图片生成权限，请在 sub2api 后台开启图片生成。",
  upstreamUnavailable: "图片生成服务暂时不可用，请检查 sub2api 当前分组的图片账号调度、模型支持、余额或上游服务状态。",
  noCompatibleAccount: "当前分组没有可用的图片生成账号。请在 Sub2API 账号管理中重新授权至少一个支持图片生成的 OpenAI 账号。",
} as const;

export function getRawError(data: { error?: unknown; message?: unknown }) {
  const error = data.error as string | { message?: string } | undefined;
  const message = typeof error === "string" ? error : error?.message;
  return message || (typeof data.message === "string" ? data.message : "");
}

export function isTemporarilyUnavailable(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("temporarily unavailable") ||
    normalized.includes("upstream service") ||
    normalized.includes("upstream request failed") ||
    normalized.includes("no available account")
  );
}

/** Detects the (non-existent) tool_choice=image_generation error so we can
 *  fall back to a model that actually supports the images API. */
export function isImageGenerationToolChoiceError(message: string) {
  const normalized = message.toLowerCase();
  return normalized.includes("tool choice") && normalized.includes("image_generation") && normalized.includes("tools");
}

export function getErrorMessage(body: ParsedBody, fallback: string) {
  const data = body.data ?? {};
  const error = data.error;
  const message = data.message;

  if (typeof error === "string") return error;
  if (typeof message === "string") return message;
  if (typeof error === "object" && error && "message" in error && typeof (error as { message?: unknown }).message === "string") {
    return (error as { message: string }).message;
  }
  if (body.raw) return body.raw.slice(0, 500);

  return fallback;
}

export function getChatUpstreamErrorMessage(status: number, body: ParsedBody, fallback: string) {
  if (status === 429) return "当前模型账号已达到临时额度上限，请稍后重试。";
  if (status === 401 || status === 403) return "模型网关鉴权失败，请检查 API Key 或账号状态。";
  const upstreamMessage = getErrorMessage(body, fallback);
  // Some gateways return HTTP 500 (not 401) with an English key/validation
  // error. Surface it as a clear Chinese "API Key 失效" message instead.
  if (looksLikeAuthKeyError(upstreamMessage)) return "API Key 失效或未通过网关鉴权，请检查 .env.local 中的 OPENAI_API_KEY 与上游账号授权状态。";
  return upstreamMessage;
}

export function getImageErrorMessage(message: string, fallback: string) {
  if (message.includes("Image generation is not enabled for this group")) return IMAGE_MESSAGES.groupDisabled;

  const normalized = message.toLowerCase();
  if (normalized.includes("no available compatible account") || normalized.includes("no available accounts")) {
    return IMAGE_MESSAGES.noCompatibleAccount;
  }

  if (isTemporarilyUnavailable(message)) return IMAGE_MESSAGES.upstreamUnavailable;
  if (looksLikeAuthKeyError(message)) return "API Key 失效或未通过网关鉴权，请检查 .env.local 中的 OPENAI_API_KEY 与上游账号授权状态。";

  return message || fallback;
}

/** Detects English upstream phrasing that actually means "bad/invalid API key"
 *  so we can replace it with an actionable Chinese message. */
export function looksLikeAuthKeyError(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("failed to validate api key") ||
    normalized.includes("invalid api key") ||
    normalized.includes("invalid_api_key") ||
    normalized.includes("authentication") && normalized.includes("invalid") ||
    normalized.includes("unauthorized") ||
    normalized.includes("incorrect api key provided")
  );
}

export function describeRequestError(error: unknown, { timeoutMessage, genericMessage }: { timeoutMessage: string; genericMessage: string }) {
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return timeoutMessage;
  return error instanceof Error ? error.message : genericMessage;
}
