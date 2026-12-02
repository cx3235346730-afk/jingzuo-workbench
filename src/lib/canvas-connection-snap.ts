type Point = { x: number; y: number };
type Bounds = { left: number; top: number; right: number; bottom: number };

/** A drop targets the card under the pointer, without attracting nearby pointers. */
export function findCanvasConnectionTarget<T extends { id: string; bounds: Bounds }>(point: Point, candidates: readonly T[], hoveredNodeId?: string): T | undefined {
  const containsPoint = ({ bounds }: T) => point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom;
  if (hoveredNodeId) return candidates.find(candidate => candidate.id === hoveredNodeId && containsPoint(candidate));
  return candidates.find(containsPoint);
}
