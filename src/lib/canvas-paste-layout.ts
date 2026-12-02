import { findCanvasInsertionPosition } from "./canvas-layout";

type Point = { x: number; y: number };
export type CanvasPasteBounds = Point & { width: number; height: number };
const GAP = 32;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function contains(view: CanvasPasteBounds, rect: CanvasPasteBounds) {
  return rect.x >= view.x && rect.y >= view.y && rect.x + rect.width <= view.x + view.width && rect.y + rect.height <= view.y + view.height;
}

function isFree(point: Point, occupied: CanvasPasteBounds[], size: { width: number; height: number }) {
  return occupied.every(rect => point.x + size.width <= rect.x - GAP + .001 || point.x >= rect.x + rect.width + GAP - .001 || point.y + size.height <= rect.y - GAP + .001 || point.y >= rect.y + rect.height + GAP - .001);
}

function includePaste(view: CanvasPasteBounds, position: Point, size: { width: number; height: number }) {
  const x = Math.min(view.x, position.x - GAP);
  const y = Math.min(view.y, position.y - GAP);
  return { x, y, width: Math.max(view.x + view.width, position.x + size.width + GAP) - x, height: Math.max(view.y + view.height, position.y + size.height + GAP) - y };
}

/** Sweep obstacle boundaries to find the nearest complete empty slot inside the view. */
function findVisibleSlot(view: CanvasPasteBounds, occupied: CanvasPasteBounds[], size: { width: number; height: number }, anchor: Point) {
  if (size.width > view.width || size.height > view.height) return null;
  const right = view.x + view.width;
  const bottom = view.y + view.height;
  const nearby = occupied.filter(rect => rect.x < right + GAP && rect.x + rect.width > view.x - GAP && rect.y < bottom + GAP && rect.y + rect.height > view.y - GAP);
  const rows = new Set([clamp(anchor.y, view.y, bottom - size.height), view.y, bottom - size.height]);
  for (const rect of nearby) {
    for (const y of [rect.y - size.height - GAP, rect.y + rect.height + GAP]) {
      if (y >= view.y && y + size.height <= bottom) rows.add(y);
    }
  }
  let best: Point | null = null;
  let bestDistance = Infinity;
  for (const y of rows) {
    const blocked = nearby.filter(rect => y < rect.y + rect.height + GAP && y + size.height > rect.y - GAP).sort((a, b) => a.x - b.x);
    let left = view.x;
    const consider = (end: number) => {
      if (end - left < size.width) return;
      const x = clamp(anchor.x, left, end - size.width);
      const distance = (x - anchor.x) ** 2 + (y - anchor.y) ** 2;
      if (distance < bestDistance) { best = { x, y }; bestDistance = distance; }
    };
    for (const rect of blocked) {
      consider(Math.min(right, rect.x - GAP));
      left = Math.max(left, rect.x + rect.width + GAP);
      if (left + size.width > right) break;
    }
    consider(right);
  }
  return best;
}

/** Keep normal pastes in the current view; only widen that same scene if it is full. */
export function findCanvasPastePlacement(view: CanvasPasteBounds, occupied: CanvasPasteBounds[], size: { width: number; height: number }, origin?: Point, previous?: CanvasPasteBounds) {
  if (previous) {
    // Continue next to the last paste instead of returning to the viewport center.
    const adjacent = [
      { x: previous.x + previous.width + GAP, y: previous.y },
      { x: previous.x, y: previous.y + previous.height + GAP },
      { x: previous.x - size.width - GAP, y: previous.y },
      { x: previous.x, y: previous.y - size.height - GAP },
    ].filter(point => isFree(point, occupied, size));
    const visible = adjacent.find(point => contains(view, { ...point, ...size }));
    if (visible) return { position: visible, viewport: undefined };
    // When all visible neighbors are occupied, keep adjacency and widen locally.
    if (adjacent.length) {
      const position = adjacent[0];
      return { position, viewport: includePaste(view, position, size) };
    }
    origin = { x: previous.x + previous.width + GAP, y: previous.y };
  }
  const center = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  const anchor = origin ?? { x: center.x - size.width / 2, y: center.y - size.height / 2 };
  let bounds = view;
  for (let attempt = 0; attempt < 24; attempt++) {
    const position = findVisibleSlot(bounds, occupied, size, anchor);
    if (position) return { position, viewport: attempt ? bounds : undefined };
    const scale = Math.max(1.2, (size.width + GAP * 2) / bounds.width, (size.height + GAP * 2) / bounds.height);
    const width = bounds.width * scale;
    const height = bounds.height * scale;
    bounds = { x: center.x - width / 2, y: center.y - height / 2, width, height };
  }
  const position = findCanvasInsertionPosition({ x: anchor.x + 160, y: anchor.y + 100 }, occupied, size);
  return { position, viewport: includePaste(view, position, size) };
}
