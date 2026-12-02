/** Stable dependency order for a selected subgraph. Input sources outside the group stay external. */
export function canvasExecutionOrder(ids: string[], edges: Array<{ source: string; target: string }>) {
  const selected = new Set(ids); const visited = new Set<string>(); const visiting = new Set<string>(); const order: string[] = [];
  function visit(id: string) {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error("节点存在循环连接，无法执行流程。");
    visiting.add(id);
    edges.filter(edge => edge.target === id && selected.has(edge.source)).forEach(edge => visit(edge.source));
    visiting.delete(id); visited.add(id); order.push(id);
  }
  ids.forEach(visit); return order;
}
