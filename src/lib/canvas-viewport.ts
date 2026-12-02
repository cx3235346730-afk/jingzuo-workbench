export type SavedCanvasViewport = { x: number; y: number; zoom: number };

/** Fit the node's content using its on-screen bounds at the current canvas zoom. */
export function getCanvasNodeFocusZoom(surface: { width: number; height: number }, viewport: { width: number; height: number }, currentZoom: number): number | undefined {
  if (![surface.width, surface.height, viewport.width, viewport.height, currentZoom].every(value => Number.isFinite(value) && value > 0)) return undefined;
  const width = surface.width / currentZoom;
  const height = surface.height / currentZoom;
  return Math.max(0.2, Math.min(2, viewport.width * 0.92 / width, viewport.height * 0.92 / height));
}

/** Older or damaged local snapshots must not move the canvas outside usable bounds. */
export function normalizeCanvasViewport(value: unknown): SavedCanvasViewport | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as Partial<SavedCanvasViewport>;
  if (typeof candidate.x !== "number" || !Number.isFinite(candidate.x)
    || typeof candidate.y !== "number" || !Number.isFinite(candidate.y)
    || typeof candidate.zoom !== "number" || !Number.isFinite(candidate.zoom)
    || candidate.zoom < 0.2 || candidate.zoom > 2) return undefined;
  return { x: candidate.x, y: candidate.y, zoom: candidate.zoom };
}
