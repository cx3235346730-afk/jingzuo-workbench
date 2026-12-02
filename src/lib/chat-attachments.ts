import type { ChatAttachment } from "@/types/chat";

/**
 * Image files copied from the clipboard can receive a new name or timestamp on
 * every paste. Their data URL is the stable identity, so prefer it over file
 * metadata when preventing duplicate attachments.
 */
export function getAttachmentDedupeKey(
  attachment: Pick<ChatAttachment, "dataUrl" | "mimeType" | "name" | "sourceKey">,
) {
  if (attachment.dataUrl) return `data:${attachment.mimeType}:${attachment.dataUrl}`;
  if (attachment.sourceKey) return `source:${attachment.sourceKey}`;
  return `file:${attachment.name}:${attachment.mimeType}`;
}

export function mergeUniqueAttachments<T extends ChatAttachment>(current: T[], incoming: T[]) {
  const seenKeys = new Set(current.map(getAttachmentDedupeKey));
  const uniqueIncoming = incoming.filter((attachment) => {
    const key = getAttachmentDedupeKey(attachment);
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });

  return uniqueIncoming.length ? [...current, ...uniqueIncoming] : current;
}
