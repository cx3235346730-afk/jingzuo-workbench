export type CanvasComposerSize = { width: number; height?: number };
export type CanvasComposerBounds = { minWidth: number; maxWidth: number; minHeight: number; maxHeight: number };

const clamp = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));

export function normalizeCanvasComposerSize(size?: CanvasComposerSize): CanvasComposerSize | undefined {
  if (!size || !Number.isFinite(size.width)) return undefined;
  return { width: clamp(size.width, 360, 960), height: size.height !== undefined && Number.isFinite(size.height) ? clamp(size.height, 196, 800) : undefined };
}

export function getCanvasComposerBounds(rect: { left: number; top: number; width: number; height: number }, viewport: { width: number; height: number }, promptHeight: number): CanvasComposerBounds {
  const center = rect.left + rect.width / 2;
  const minWidth = Math.min(360, Math.max(1, viewport.width - 24));
  const minHeight = Math.max(196, rect.height - promptHeight + 80);
  // NodeToolbar is center-anchored: neither edge should grow outside the viewport.
  return { minWidth, maxWidth: Math.max(minWidth, Math.min(960, 2 * Math.min(center - 12, viewport.width - center - 12))), minHeight, maxHeight: Math.max(minHeight, Math.min(800, viewport.height - Math.max(12, rect.top) - 12)) };
}

export function resizeCanvasComposer(start: { width: number; height: number }, delta: { x: number; y: number }, bounds: CanvasComposerBounds): CanvasComposerSize {
  // A centered toolbar moves its right edge by half its width change. Match the grip to the pointer.
  return { width: clamp(start.width + delta.x * 2, bounds.minWidth, bounds.maxWidth), height: clamp(start.height + delta.y, bounds.minHeight, bounds.maxHeight) };
}
