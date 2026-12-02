export type CanvasPoint = { x: number; y: number };
export type CanvasSelectionRect = CanvasPoint & { width: number; height: number };
export type CanvasAffineTransform = { a: number; b: number; c: number; d: number; e: number; f: number };

/** A conservative screen-space check before sampling a curve. */
export function canvasBoundsMayIntersectSelection(bounds: CanvasSelectionRect, matrix: CanvasAffineTransform, rect: CanvasSelectionRect, tolerance = 3) {
  const x0 = bounds.x * matrix.a + bounds.y * matrix.c + matrix.e;
  const y0 = bounds.x * matrix.b + bounds.y * matrix.d + matrix.f;
  const x1 = x0 + bounds.width * matrix.a;
  const y1 = y0 + bounds.width * matrix.b;
  const x2 = x0 + bounds.height * matrix.c;
  const y2 = y0 + bounds.height * matrix.d;
  const x3 = x1 + bounds.height * matrix.c;
  const y3 = y1 + bounds.height * matrix.d;
  if (![x0, y0, x1, y1, x2, y2, x3, y3].every(Number.isFinite)) return true;
  return Math.max(x0, x1, x2, x3) >= Math.min(rect.x, rect.x + rect.width) - tolerance
    && Math.min(x0, x1, x2, x3) <= Math.max(rect.x, rect.x + rect.width) + tolerance
    && Math.max(y0, y1, y2, y3) >= Math.min(rect.y, rect.y + rect.height) - tolerance
    && Math.min(y0, y1, y2, y3) <= Math.max(rect.y, rect.y + rect.height) + tolerance;
}

/** Test the curve itself, not its bounding box (which may contain empty space). */
export function canvasLineIntersectsSelection(points: readonly CanvasPoint[], rect: CanvasSelectionRect, tolerance = 3, matrix?: CanvasAffineTransform) {
  const left = Math.min(rect.x, rect.x + rect.width) - tolerance;
  const right = Math.max(rect.x, rect.x + rect.width) + tolerance;
  const top = Math.min(rect.y, rect.y + rect.height) - tolerance;
  const bottom = Math.max(rect.y, rect.y + rect.height) + tolerance;
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[index + 1] ?? a;
    const ax = matrix ? a.x * matrix.a + a.y * matrix.c + matrix.e : a.x;
    const ay = matrix ? a.x * matrix.b + a.y * matrix.d + matrix.f : a.y;
    const bx = matrix ? b.x * matrix.a + b.y * matrix.c + matrix.e : b.x;
    const by = matrix ? b.x * matrix.b + b.y * matrix.d + matrix.f : b.y;
    const dx = bx - ax;
    const dy = by - ay;
    let entry = 0;
    let exit = 1;
    if (dx === 0) {
      if (ax < left || ax > right) continue;
    } else {
      const first = (left - ax) / dx;
      const second = (right - ax) / dx;
      entry = Math.max(entry, Math.min(first, second));
      exit = Math.min(exit, Math.max(first, second));
    }
    if (dy === 0) {
      if (ay < top || ay > bottom) continue;
    } else {
      const first = (top - ay) / dy;
      const second = (bottom - ay) / dy;
      entry = Math.max(entry, Math.min(first, second));
      exit = Math.min(exit, Math.max(first, second));
    }
    if (entry <= exit) return true;
  }
  return false;
}
