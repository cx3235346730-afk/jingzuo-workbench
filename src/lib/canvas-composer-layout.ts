export function usesCompactCanvasComposer(data: { kind: string; mimeType?: string; imageEffect?: { kind: string } }) {
  return data.kind !== "group" && data.kind !== "video-clip" && (!data.imageEffect || data.imageEffect.kind === "detail") && (data.kind !== "media" || Boolean(data.mimeType?.startsWith("image/")));
}

/** Frame a scalable preview above a screen-sized editor, without scaling the editor to fit. */
export function getCanvasComposerFocus(node: { x: number; y: number; width: number; height: number }, viewport: { width: number; height: number }, editorHeight = 200) {
  const gap = 12;
  const zoom = Math.max(.2, Math.min(1, (viewport.width - 64) / node.width, (viewport.height - 180 - editorHeight - gap) / node.height));
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 + (editorHeight + gap) / (2 * zoom) + 32 / zoom, zoom };
}

type ScreenRect = { left: number; top: number; right: number; bottom: number; width: number; height: number };

/** Shift the canvas just enough to keep the selected node's unscaled editor usable. */
export function getCanvasComposerAdjustment(editor: ScreenRect, viewport: ScreenRect, bottomTools: ScreenRect[]) {
  const padding = 12;
  const minX = viewport.left + padding;
  const maxX = viewport.right - padding;
  const x = editor.width > maxX - minX ? minX - editor.left : editor.left < minX ? minX - editor.left : editor.right > maxX ? maxX - editor.right : 0;
  const left = editor.left + x;
  const right = editor.right + x;
  let maxY = viewport.bottom - padding;
  for (const tool of bottomTools) {
    if (tool.top >= viewport.top + viewport.height * .6 && tool.left < right && tool.right > left && tool.bottom > editor.top) maxY = Math.min(maxY, tool.top - 8);
  }
  const minY = viewport.top + 76;
  const y = editor.bottom > maxY ? Math.max(maxY - editor.bottom, minY - editor.top) : editor.top < minY ? minY - editor.top : 0;
  return { x, y };
}
