import type { SelectionRect } from "./selection";

export type VideoSelectionTargetBounds = { rect: SelectionRect; ids: string[] };

/** A card subscribes only to its own ids, not to every pointer/selection change. */
export function createVideoSelectionStore() {
  let selected: ReadonlySet<string> = new Set();
  const listeners = new Set<() => void>();
  const listenersById = new Map<string, Set<() => void>>();
  return {
    getSnapshot: () => selected,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    subscribeIds(ids: string[], listener: () => void) {
      const uniqueIds = [...new Set(ids)];
      for (const id of uniqueIds) {
        const callbacks = listenersById.get(id) ?? new Set();
        callbacks.add(listener);
        listenersById.set(id, callbacks);
      }
      return () => {
        for (const id of uniqueIds) {
          const callbacks = listenersById.get(id);
          callbacks?.delete(listener);
          if (!callbacks?.size) listenersById.delete(id);
        }
      };
    },
    setSelected(value: ReadonlySet<string> | ((current: ReadonlySet<string>) => ReadonlySet<string>)) {
      const next = typeof value === "function" ? value(selected) : value;
      const changed = new Set<string>();
      for (const id of selected) if (!next.has(id)) changed.add(id);
      for (const id of next) if (!selected.has(id)) changed.add(id);
      if (!changed.size) return false;
      selected = new Set(next);
      const callbacks = new Set(listeners);
      for (const id of changed) for (const listener of listenersById.get(id) ?? []) callbacks.add(listener);
      for (const listener of callbacks) listener();
      return true;
    },
  };
}

/** Bounds use document coordinates, so ordinary page scrolling needs no reflow. */
export function createVideoSelectionGeometryCache(measure: () => VideoSelectionTargetBounds[]) {
  let cached: VideoSelectionTargetBounds[] | undefined;
  return {
    get: () => cached ??= measure(),
    invalidate: () => { cached = undefined; },
  };
}
