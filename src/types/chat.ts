/**
 * Chat domain types shared between the AI-chat workspace, its sub-components
 * and the workspace sync layer. Kept framework-agnostic so they can be imported
 * from both client components and pure lib helpers.
 */

import type { ImageSizePreset } from "./persona";

export type ChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  sourceKey?: string;
  type: "image" | "file";
  dataUrl?: string;
};

export type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  animate?: boolean;
  imageUrl?: string;
  imageUrls?: string[];
  imagePrompt?: string;
  imageContextPrompt?: string;
  imageSizePreset?: ImageSizePreset;
  referenceImages?: ChatAttachment[];
};

export type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  personaId: string | null;
  pinnedAt?: number | null;
};

export type ChatComposerDraft = {
  input: string;
  attachments: ChatAttachment[];
  activeTool: "image" | null;
  imageSizePreset: ImageSizePreset;
};

/** Per-session in-flight request state, surfaced in the sidebar so switching
 *  chats never loses visibility of a running background task. */
export type SessionRequestState = {
  requestId: number;
  phase: "thinking" | "image";
  pendingImagePrompt: string;
};

export type SessionRequestHandle = {
  requestId: number;
  controller: AbortController;
};

export type ImageRoutingDecision = {
  shouldGenerate: boolean;
  usePreviousImagePlan: boolean;
  usePreviousGeneratedImage: boolean;
  reusePreviousImagePrompt: boolean;
  personaImagePrompt: string;
};

export type AssistantTurnAction = "text" | "generate_image" | "edit_image";

export type AssistantTurnPayload = {
  action: AssistantTurnAction;
  reply: string;
  imagePrompt: string;
  usePreviousAssistantPlan: boolean;
  usePreviousGeneratedImage: boolean;
};

export type AssistantTurnResult = AssistantTurnPayload & {
  routingDecision: ImageRoutingDecision;
};

export type GeneratedImageHistoryItem = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  prompt?: string;
  imageUrls: string[];
};

export type ChatSearchResult = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  label: string;
  snippet: string;
  updatedAt: number;
};
