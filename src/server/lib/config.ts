/**
 * Server-side configuration read exclusively from environment variables.
 *
 * No value here is ever shipped to the browser — Next.js only includes
 * identifiers prefixed with `NEXT_PUBLIC_` in the client bundle, and we never
 * use that prefix for secrets. The API keys live in `.env.local` and are read
 * at request time via `process.env`.
 */

import { DEFAULT_GPT_MODEL } from "../../lib/ai/model-defaults";

export type AiProvider = "openai" | "anthropic";

export type ChatApiStyle = "responses" | "chat" | "chat-completions";
export type ImageApiStyle = "responses" | "images";
export type ImageReasoningEffort = "low" | "medium" | "high";

export type ServerConfig = {
  provider: AiProvider;
  chatModel: string;
  chatMaxOutputTokens: number;
  chatUpstreamTimeoutMs: number;
  openaiApiKey: string | null;
  openaiBaseUrl: string;
  openaiApiStyle: ChatApiStyle;
  imageModel: string;
  imageApiStyle: ImageApiStyle;
  imageOrchestrationModel: string;
  imageReasoningEffort: ImageReasoningEffort;
  imageFallbackModel: string;
  imageQuality: string;
  imageSize: string | undefined;
  imageUpstreamTimeoutMs: number;
  imageConcurrency: number;
  anthropicAuthToken: string | null;
  anthropicBaseUrl: string;
};

export const DEFAULT_CHAT_MODEL = DEFAULT_GPT_MODEL;
export const DEFAULT_MAX_OUTPUT_TOKENS = 1800;
export const DEFAULT_UPSTREAM_TIMEOUT_MS = 360_000;
export const DEFAULT_IMAGE_UPSTREAM_TIMEOUT_MS = 720_000;
export const DEFAULT_IMAGE_CONCURRENCY = 3;
export const DEFAULT_IMAGE_QUALITY = "high";

function normalizeImageApiStyle(value: string | undefined): ImageApiStyle {
  return value?.trim().toLowerCase() === "images" ? "images" : "responses";
}

function normalizeImageReasoningEffort(value: string | undefined): ImageReasoningEffort {
  const normalized = value?.trim().toLowerCase();
  return normalized === "low" || normalized === "medium" ? normalized : "high";
}

function normalizeBaseUrl(value: string | undefined, fallback: string) {
  return (value ?? fallback).replace(/\/+$/, "");
}

export function readServerConfig(): ServerConfig {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase() as AiProvider;

  const configuredImageFallback = (process.env.IMAGE_FALLBACK_MODEL ?? process.env.IMAGE_MODEL_FALLBACK ?? "").trim();
  const chatModel = process.env.AI_MODEL ?? DEFAULT_CHAT_MODEL;
  const imageModel = process.env.IMAGE_MODEL ?? "gpt-image-2";

  return {
    provider: provider === "anthropic" ? "anthropic" : "openai",
    chatModel,
    chatMaxOutputTokens: Number(process.env.AI_MAX_OUTPUT_TOKENS ?? DEFAULT_MAX_OUTPUT_TOKENS),
    chatUpstreamTimeoutMs: Math.max(
      120_000,
      Number.parseInt(process.env.AI_UPSTREAM_TIMEOUT_MS ?? String(DEFAULT_UPSTREAM_TIMEOUT_MS), 10) || DEFAULT_UPSTREAM_TIMEOUT_MS,
    ),
    openaiApiKey: process.env.OPENAI_API_KEY ?? null,
    openaiBaseUrl: normalizeBaseUrl(process.env.OPENAI_BASE_URL, "https://api.openai.com/v1"),
    openaiApiStyle: ((process.env.OPENAI_API_STYLE ?? "responses").toLowerCase() as ChatApiStyle),
    imageModel,
    imageApiStyle: normalizeImageApiStyle(process.env.IMAGE_API_STYLE),
    imageOrchestrationModel: process.env.IMAGE_ORCHESTRATION_MODEL?.trim() || chatModel,
    imageReasoningEffort: normalizeImageReasoningEffort(process.env.IMAGE_REASONING_EFFORT),
    imageFallbackModel: configuredImageFallback && configuredImageFallback !== imageModel ? configuredImageFallback : "",
    imageQuality: process.env.IMAGE_QUALITY ?? DEFAULT_IMAGE_QUALITY,
    imageSize: process.env.IMAGE_SIZE,
    imageUpstreamTimeoutMs: Math.max(180_000, Number.parseInt(process.env.IMAGE_UPSTREAM_TIMEOUT_MS ?? String(DEFAULT_IMAGE_UPSTREAM_TIMEOUT_MS), 10) || DEFAULT_IMAGE_UPSTREAM_TIMEOUT_MS),
    imageConcurrency: Number.parseInt(process.env.IMAGE_FALLBACK_CONCURRENCY ?? String(DEFAULT_IMAGE_CONCURRENCY), 10) || DEFAULT_IMAGE_CONCURRENCY,
    anthropicAuthToken: process.env.ANTHROPIC_AUTH_TOKEN ?? null,
    anthropicBaseUrl: normalizeBaseUrl(process.env.ANTHROPIC_BASE_URL, "https://api.anthropic.com"),
  };
}

/**
 * Best-effort startup sanity check. Returns the list of configuration problems
 * (empty when healthy). Logged once on first use by the chat/image routes so a
 * missing key surfaces as an actionable Chinese error instead of an opaque 500.
 */
export function validateServerConfig(config: ServerConfig): string[] {
  const problems: string[] = [];

  if (config.provider === "anthropic") {
    if (!config.anthropicAuthToken) problems.push("缺少 ANTHROPIC_AUTH_TOKEN");
  } else if (!config.openaiApiKey) {
    problems.push("缺少 OPENAI_API_KEY");
  }

  if (!Number.isFinite(config.chatMaxOutputTokens) || config.chatMaxOutputTokens <= 0) {
    problems.push("AI_MAX_OUTPUT_TOKENS 必须是正整数");
  }

  return problems;
}

let validated = false;

export function ensureConfigValidOnce(config: ServerConfig) {
  if (validated) return;
  validated = true;
  const problems = validateServerConfig(config);
  if (problems.length) {
    console.warn(`[server] 配置校验告警：${problems.join("；")}`);
  }
}
