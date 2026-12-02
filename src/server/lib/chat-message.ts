import path from "node:path";
import { readFile } from "node:fs/promises";
import { publicDir } from "./paths";
import type { ChatContentPart, ChatWireMessage } from "./providers/types";

export function getMessageText(message: ChatWireMessage) {
  if (typeof message.content === "string") return message.content;
  return message.content.map((part) => part.text).filter(Boolean).join("\n");
}

export function hasMessageContent(message: ChatWireMessage) {
  if (typeof message.content === "string") return Boolean(message.content.trim());
  return message.content.some((part) => {
    if (part.type === "text") return Boolean(part.text?.trim());
    if (part.type === "image_url") return Boolean(part.image_url?.url);
    return false;
  });
}

export function textOnlyContent(content: ChatWireMessage["content"]) {
  if (typeof content === "string") return content;
  return content.map((part) => part.text).filter(Boolean).join("\n");
}

/** Trims to the most recent N messages while always keeping the system prompt. */
export function limitMessages(messages: ChatWireMessage[], maxContextMessages: number) {
  if (messages.length <= maxContextMessages) return messages;
  const systemMessage = messages.find((message) => message.role === "system");
  const recent = messages.filter((message) => message !== systemMessage).slice(-(maxContextMessages - (systemMessage ? 1 : 0)));
  return systemMessage ? [systemMessage, ...recent] : recent;
}

function localImageMimeType(filename: string) {
  const normalized = filename.toLowerCase().split("?")[0]!;
  if (normalized.endsWith(".jpg") || normalized.endsWith(".jpeg")) return "image/jpeg";
  if (normalized.endsWith(".webp")) return "image/webp";
  if (normalized.endsWith(".gif")) return "image/gif";
  if (normalized.endsWith(".avif")) return "image/avif";
  return "image/png";
}

/**
 * Rewrites local `/workspace-assets/...`, `/generated-images/...` (or any
 * in-public image URL) references into base64 data URLs so upstream providers
 * that only accept data URLs / remote URLs still see the image. Anything that
 * would escape `publicDir` via traversal is left untouched (and thus ignored).
 */
export async function hydrateLocalImageUrls(messages: ChatWireMessage[]): Promise<ChatWireMessage[]> {
  return Promise.all(
    messages.map(async (message): Promise<ChatWireMessage> => {
      if (typeof message.content === "string") return message;

      const content = await Promise.all(
        message.content.map(async (part): Promise<ChatContentPart> => {
          const url = part.image_url?.url;
          if (part.type !== "image_url" || !url?.startsWith("/")) return part;

          const relativePath = decodeURIComponent(url.split("?")[0]!).replace(/^\/+/, "");
          const absolutePath = path.resolve(publicDir, relativePath);
          if (!absolutePath.startsWith(`${publicDir}${path.sep}`)) return part;

          const buffer = await readFile(absolutePath).catch(() => null);
          if (!buffer) return part;

          return {
            ...part,
            image_url: {
              ...part.image_url,
              url: `data:${localImageMimeType(url)};base64,${buffer.toString("base64")}`,
            },
          };
        }),
      );

      return { ...message, content };
    }),
  );
}
