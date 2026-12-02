import type { ChatApiStyle } from "../config";

export type ChatContentPart = {
  type: "text" | "image_url";
  text?: string;
  image_url?: { url?: string; detail?: "low" | "high" | "auto" | "original" };
};

export type ChatWireMessage = {
  role: "system" | "user" | "assistant";
  content: string | ChatContentPart[];
};

export type ChatResult = {
  text: string;
  model: string;
  provider: string;
  apiStyle?: ChatApiStyle;
};

export type ChatRequest = {
  messages: ChatWireMessage[];
  /** Hard limit on messages sent upstream (keeps context small + cheap). */
  maxContextMessages: number;
  signal?: AbortSignal;
  /** Long structured research jobs may need more time than ordinary chat. */
  upstreamTimeoutMs?: number;
  reasoningEffort?: "low" | "medium" | "high";
  maxOutputTokens?: number;
};
