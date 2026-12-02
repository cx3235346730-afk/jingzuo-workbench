type Point = { x: number; y: number };
type CanvasRect = Point & { width: number; height: number };

export const CANVAS_GRID_COLUMNS = 4;
const CANVAS_GRID_GAP = 64;

/** Place a whole batch together: collision avoidance must never scatter individual files. */
export function getCanvasGridPositions(count: number, origin: Point, occupied: CanvasRect[] = [], size = { width: 320, height: 216 }): Point[] {
  if (count <= 0) return [];
  const columns = Math.min(CANVAS_GRID_COLUMNS, count);
  const rows = Math.ceil(count / CANVAS_GRID_COLUMNS);
  const footprint = { width: columns * size.width + (columns - 1) * CANVAS_GRID_GAP, height: rows * size.height + (rows - 1) * CANVAS_GRID_GAP };
  const start = findCanvasInsertionPosition({ x: origin.x + 160, y: origin.y + 100 }, occupied, footprint);
  return Array.from({ length: count }, (_, index) => ({
    x: start.x + (index % CANVAS_GRID_COLUMNS) * (size.width + CANVAS_GRID_GAP),
    y: start.y + Math.floor(index / CANVAS_GRID_COLUMNS) * (size.height + CANVAS_GRID_GAP),
  }));
}

type GridNode = { id: string; position: Point; data: { kind: string }; measured?: { width?: number; height?: number }; width?: number; height?: number };

function nodeSize(node: GridNode) {
  const width = node.measured?.width ?? node.width ?? 320;
  const height = node.measured?.height ?? node.height ?? 216;
  return { width: Number.isFinite(width) && width > 0 ? width : 320, height: Number.isFinite(height) && height > 0 ? height : 216 };
}

type NodeSize = ReturnType<typeof nodeSize>;

function measureGrid(sizes: NodeSize[], columns: number) {
  const widths = Array<number>(columns).fill(0);
  const heights = Array<number>(Math.ceil(sizes.length / columns)).fill(0);
  sizes.forEach(({ width, height }, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    widths[column] = Math.max(widths[column], width);
    heights[row] = Math.max(heights[row], height);
  });
  const extent = (tracks: number[]) => tracks.reduce((sum, track) => sum + track + CANVAS_GRID_GAP, -CANVAS_GRID_GAP);
  return { widths, heights, width: extent(widths), height: extent(heights) };
}

function squareGridPositions(sizes: NodeSize[], origin: Point, occupied: CanvasRect[]) {
  const minWidth = Math.min(...sizes.map(size => size.width));
  const maxHeight = Math.max(...sizes.map(size => size.height));
  let best = measureGrid(sizes, 1);
  const aspect = ({ width, height }: NodeSize) => Math.max(width / height, height / width);
  for (let columns = 2; columns <= sizes.length; columns++) {
    // Once even the narrowest possible grid is too wide, no later column count can win.
    const rows = Math.ceil(sizes.length / columns);
    const narrowest = columns * (minWidth + CANVAS_GRID_GAP) - CANVAS_GRID_GAP;
    const tallest = rows * (maxHeight + CANVAS_GRID_GAP) - CANVAS_GRID_GAP;
    if (narrowest / tallest > aspect(best)) break;
    const grid = measureGrid(sizes, columns);
    if (aspect(grid) < aspect(best) || (aspect(grid) === aspect(best) && grid.width * grid.height <= best.width * best.height)) best = grid;
  }

  const start = findCanvasInsertionPosition({ x: origin.x + 160, y: origin.y + 100 }, occupied, best);
  const offsets = (tracks: number[], start: number) => {
    let cursor = start;
    return tracks.map(track => {
      const position = cursor;
      cursor += track + CANVAS_GRID_GAP;
      return position;
    });
  };
  const xs = offsets(best.widths, start.x);
  const ys = offsets(best.heights, start.y);
  return sizes.map((_, index) => ({ x: xs[index % xs.length], y: ys[Math.floor(index / xs.length)] }));
}

function arrangeGrid(nodes: GridNode[], occupied: CanvasRect[], layout: "square" | "four-columns") {
  const ordered = nodes.toSorted((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  const sizes = ordered.map(nodeSize);
  const origin = { x: Math.min(...ordered.map(node => node.position.x)), y: ordered[0].position.y };
  const positions = layout === "square" ? squareGridPositions(sizes, origin, occupied)
    : getCanvasGridPositions(ordered.length, origin, occupied, { width: Math.max(...sizes.map(size => size.width)), height: Math.max(...sizes.map(size => size.height)) });
  return ordered.map((node, index) => ({ id: node.id, position: positions[index] }));
}

/** Only return positional edits; node contents, selection, edges and unrelated nodes stay intact. */
export function arrangeCanvasSelection(nodes: GridNode[], selectedIds: readonly string[]) {
  const ids = new Set(selectedIds);
  const selected = nodes.filter(node => ids.has(node.id));
  // A group is a background container, not a file. Select its members to arrange them.
  if (selected.length < 2 || selected.some(node => node.data.kind === "group")) return [];
  const occupied = nodes.filter(node => !ids.has(node.id) && node.data.kind !== "group").map(node => ({ ...node.position, ...nodeSize(node) }));
  return arrangeGrid(selected, occupied, "square");
}

/** Arrange whole connected workflows left to right, without changing content or edges. */
export function arrangeCanvasWorkflow(nodes: GridNode[], edges: Array<{ source: string; target: string }>) {
  if (nodes.length < 2 || nodes.some(node => node.data.kind === "group")) return [];
  const byId = new Map(nodes.map(node => [node.id, node]));
  const links = edges.filter(edge => edge.source !== edge.target && byId.has(edge.source) && byId.has(edge.target));
  if (!links.length) return arrangeGrid(nodes, [], "four-columns");
  const neighbors = new Map(nodes.map(node => [node.id, new Set<string>()]));
  for (const edge of links) { neighbors.get(edge.source)!.add(edge.target); neighbors.get(edge.target)!.add(edge.source); }
  const order = (a: GridNode, b: GridNode) => a.position.y - b.position.y || a.position.x - b.position.x || a.id.localeCompare(b.id);
  const remaining = new Set(nodes.map(node => node.id));
  const components: GridNode[][] = [];
  for (const first of nodes.toSorted(order)) {
    if (!remaining.delete(first.id)) continue;
    const pending = [first.id]; const component: GridNode[] = [];
    while (pending.length) {
      const id = pending.pop()!;
      component.push(byId.get(id)!);
      for (const next of neighbors.get(id)!) if (remaining.delete(next)) pending.push(next);
    }
    components.push(component.toSorted(order));
  }
  const horizontalGap = 120; const verticalGap = 100;
  const layouts = components.map(component => {
    const ids = new Set(component.map(node => node.id));
    const incoming = new Map(component.map(node => [node.id, 0]));
    const outgoing = new Map(component.map(node => [node.id, new Set<string>()]));
    for (const edge of links) {
      if (!ids.has(edge.source) || !ids.has(edge.target) || outgoing.get(edge.source)!.has(edge.target)) continue;
      outgoing.get(edge.source)!.add(edge.target); incoming.set(edge.target, incoming.get(edge.target)! + 1);
    }
    const layer = new Map(component.map(node => [node.id, 0]));
    const queue = component.filter(node => incoming.get(node.id) === 0).toSorted(order);
    let visited = 0;
    while (queue.length) {
      const current = queue.shift()!; visited++;
      for (const next of outgoing.get(current.id)!) {
        layer.set(next, Math.max(layer.get(next)!, layer.get(current.id)! + 1));
        incoming.set(next, incoming.get(next)! - 1);
        if (incoming.get(next) === 0) queue.push(byId.get(next)!);
      }
      queue.sort(order);
    }
    // Older imported canvases may contain a cycle. Keep every node visible.
    if (visited !== component.length) {
      const sizes = component.map(nodeSize);
      const cell = { width: Math.max(...sizes.map(size => size.width)), height: Math.max(...sizes.map(size => size.height)) };
      const positions = getCanvasGridPositions(component.length, { x: 0, y: 0 }, [], cell);
      return { positions: component.map((node, index) => ({ id: node.id, position: positions[index]! })), width: Math.max(...positions.map(position => position.x + cell.width)), height: Math.max(...positions.map(position => position.y + cell.height)) };
    }
    const columns: GridNode[][] = [];
    for (const node of component) (columns[layer.get(node.id)!] ??= []).push(node);
    const heights = columns.map(column => column.reduce((sum, node) => sum + nodeSize(node).height, 0) + Math.max(0, column.length - 1) * verticalGap);
    const height = Math.max(...heights); let x = 0;
    const positions: Array<{ id: string; position: Point }> = [];
    columns.forEach((column, index) => {
      let y = (height - heights[index]!) / 2;
      for (const node of column.toSorted(order)) { positions.push({ id: node.id, position: { x, y } }); y += nodeSize(node).height + verticalGap; }
      x += Math.max(...column.map(node => nodeSize(node).width)) + horizontalGap;
    });
    return { positions, width: x - horizontalGap, height };
  });
  const columns = components.every(component => component.length === 1) ? CANVAS_GRID_COLUMNS : 2;
  const origin = { x: Math.min(...nodes.map(node => node.position.x)), y: Math.min(...nodes.map(node => node.position.y)) };
  const updates: Array<{ id: string; position: Point }> = []; let y = origin.y;
  for (let start = 0; start < layouts.length; start += columns) {
    const row = layouts.slice(start, start + columns); let x = origin.x;
    for (const layout of row) {
      updates.push(...layout.positions.map(item => ({ id: item.id, position: { x: x + item.position.x, y: y + item.position.y } })));
      x += layout.width + horizontalGap;
    }
    y += Math.max(...row.map(item => item.height)) + verticalGap;
  }
  return updates;
}

/** Find an insertion spot without moving or rewriting existing nodes. */
export function findCanvasInsertionPosition(center: Point, occupied: CanvasRect[], size = { width: 320, height: 230 }): Point {
  const origin = { x: center.x - 160, y: center.y - 100 };
  const isFree = (point: Point) => occupied.every(rect => point.x + size.width + 30 < rect.x || point.x > rect.x + rect.width + 30 || point.y + size.height + 30 < rect.y || point.y > rect.y + rect.height + 30);
  if (isFree(origin)) return origin;
  for (let ring = 1; ring <= occupied.length + 1; ring += 1) {
    for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const point = { x: origin.x + x * Math.max(400, size.width + 80) * ring, y: origin.y + y * Math.max(320, size.height + 60) * ring };
      if (isFree(point)) return point;
    }
  }
  return { x: Math.max(origin.x, ...occupied.map(rect => rect.x + rect.width)) + 31, y: origin.y };
}
