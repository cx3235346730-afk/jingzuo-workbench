/**
 * Pure chat-session helpers: id/title generation, sorting (pinned-first),
 * default-session seeding. Extracted so sidebar sorting and title inference are
 * unit-testable and reusable across components.
 */

import type { ChatComposerDraft, ChatMessage, ChatSession, ChatSearchResult } from "@/types/chat";
import type { ImageSizePreset } from "@/types/persona";

export function createChatId() {
  return `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createEmptyComposerDraft(): ChatComposerDraft {
  return { input: "", attachments: [], activeTool: null, imageSizePreset: "2k" as ImageSizePreset };
}

export function createEmptyChatSession(personaId: string | null = null, sessionId = createChatId()): ChatSession {
  return { id: sessionId, title: "新的对话", messages: [], updatedAt: Date.now(), personaId };
}

/** Pinned sessions float to the top (most-recently-pinned first); everything
 *  else sorts by last activity. This is the single source of truth for sidebar
 *  ordering and is what the server-side pin-merge keeps consistent. */
export function sortChatSessions(items: ChatSession[]) {
  return [...items].sort((left, right) => {
    const leftPinnedAt = typeof left.pinnedAt === "number" ? left.pinnedAt : 0;
    const rightPinnedAt = typeof right.pinnedAt === "number" ? right.pinnedAt : 0;

    if (leftPinnedAt !== rightPinnedAt) {
      if (!leftPinnedAt) return 1;
      if (!rightPinnedAt) return -1;
      return rightPinnedAt - leftPinnedAt;
    }

    return right.updatedAt - left.updatedAt;
  });
}

export function getChatTitle(messages: ChatMessage[], fallback = "新的对话") {
  const firstUser = messages.find((message) => message.role === "user");
  const firstUserMessage = firstUser?.text.trim();
  if (!firstUserMessage) {
    if (firstUser?.referenceImages?.some((attachment) => attachment.type === "image" && attachment.dataUrl)) return "图片分析";
    if (firstUser?.referenceImages?.length) return "附件分析";
    return fallback;
  }
  return firstUserMessage.length > 18 ? `${firstUserMessage.slice(0, 18)}...` : firstUserMessage;
}

function getMessageSnippet(message: ChatMessage) {
  const text = (message.text || message.imagePrompt || "").trim();
  if (!text) {
    if (message.imageUrls?.length || message.imageUrl) return "生成图片";
    if (message.referenceImages?.length) return "上传了参考图片";
    return "空消息";
  }
  return text.length > 120 ? `${text.slice(0, 120)}...` : text;
}

export function getChatSearchResults(sessions: ChatSession[], query: string): ChatSearchResult[] {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return sessions.slice(0, 12).map((session): ChatSearchResult => {
      const firstUsefulMessage = session.messages.find((message) => message.role === "user") ?? session.messages[0];
      return {
        id: `${session.id}-recent`,
        sessionId: session.id,
        sessionTitle: session.title,
        label: "最近对话",
        snippet: firstUsefulMessage ? getMessageSnippet(firstUsefulMessage) : "新的对话",
        updatedAt: session.updatedAt,
      };
    });
  }

  return sessions
    .flatMap((session) => {
      const results: ChatSearchResult[] = [];

      if (session.title.toLowerCase().includes(normalized)) {
        const firstUsefulMessage = session.messages.find((message) => message.role === "user") ?? session.messages[0];
        results.push({
          id: `${session.id}-title`,
          sessionId: session.id,
          sessionTitle: session.title,
          label: "标题匹配",
          snippet: firstUsefulMessage ? getMessageSnippet(firstUsefulMessage) : session.title,
          updatedAt: session.updatedAt,
        });
      }

      session.messages.forEach((message, index) => {
        const searchable = [message.text, message.imagePrompt ?? "", message.imageContextPrompt ?? ""].join("\n").toLowerCase();
        if (!searchable.includes(normalized)) return;

        results.push({
          id: `${session.id}-${index}`,
          sessionId: session.id,
          sessionTitle: session.title,
          label: message.role === "user" ? "用户消息" : "助手回复",
          snippet: getMessageSnippet(message),
          updatedAt: session.updatedAt,
        });
      });

      return results;
    })
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .slice(0, 50);
}
