export const canvasModelMarksStorageKey = "jingzuo-canvas-marked-models-v1";

export function parseCanvasModelMarks(saved: string | null): string[] {
  try {
    const values: unknown = JSON.parse(saved ?? "[]");
    return Array.isArray(values) ? [...new Set(values.filter((value): value is string => typeof value === "string" && value.trim().length > 0))] : [];
  } catch { return []; }
}

/** Show shared favorites first and keep local models last. */
export function prioritizeCanvasModels<T extends { modelKey: string }>(models: readonly T[], markedKeys: readonly string[], isLocal: (key: string) => boolean = () => false): T[] {
  const marked = new Set(markedKeys);
  const cloud = models.filter(model => !isLocal(model.modelKey));
  return [...cloud.filter(model => marked.has(model.modelKey)), ...cloud.filter(model => !marked.has(model.modelKey)), ...models.filter(model => isLocal(model.modelKey))];
}

export function toggleCanvasModelMarkKey(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter(value => value !== key) : [...keys, key];
}

let snapshot = "[]";
let loaded = false;
let persistenceBlocked = false;
let syncQueue: Promise<void> = Promise.resolve();
let pollTimer: number | undefined;
const migratedKey = "jingzuo-canvas-model-marks-shared-v1";
const favoritesUrl = "/api/canvas/model-favorites";
const listeners = new Set<() => void>();
export const getServerCanvasModelMarks = () => "[]";
export const getCanvasModelMarksPersistenceBlocked = () => persistenceBlocked;
export const getServerCanvasModelMarksPersistenceBlocked = () => false;

export function getCanvasModelMarks() {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    try { snapshot = JSON.stringify(parseCanvasModelMarks(window.localStorage.getItem(canvasModelMarksStorageKey))); } catch { persistenceBlocked = true; }
  }
  return snapshot;
}

function notify() {
  listeners.forEach(listener => listener());
}

async function requestMarks(body?: unknown): Promise<string[]> {
  const response = await fetch(favoritesUrl, body === undefined ? { cache: "no-store" } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
  });
  if (!response.ok) throw new Error("共享收藏暂时不可用");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !Array.isArray((result as { marks?: unknown }).marks) || !(result as { marks: unknown[] }).marks.every(key => typeof key === "string")) throw new Error("共享收藏数据无效");
  return parseCanvasModelMarks(JSON.stringify((result as { marks: string[] }).marks));
}

function commitMarks(marks: string[]) {
  snapshot = JSON.stringify(marks);
  persistenceBlocked = false;
  // A local cache helps render immediately and migrate older browsers. The
  // shared server is authoritative after a successful sync.
  try { window.localStorage.setItem(canvasModelMarksStorageKey, snapshot); } catch { /* Server persistence still works. */ }
  notify();
}

async function readSharedMarks() {
  let migrated = false;
  let legacy: string[] = [];
  try {
    migrated = window.localStorage.getItem(migratedKey) === "1";
    if (!migrated) legacy = parseCanvasModelMarks(window.localStorage.getItem(canvasModelMarksStorageKey));
  } catch { /* A browser without storage can still use the shared server. */ }
  const marks = !migrated && legacy.length
    ? await requestMarks({ action: "migrate", keys: legacy.slice(0, 500) })
    : await requestMarks();
  try { window.localStorage.setItem(migratedKey, "1"); } catch { /* Do not block shared favorites. */ }
  commitMarks(marks);
}

function enqueue(task: () => Promise<void>): Promise<void> {
  const result = syncQueue.then(task);
  syncQueue = result.catch(() => undefined);
  return result.catch(() => { persistenceBlocked = true; notify(); });
}

export function refreshCanvasModelMarks() {
  return enqueue(readSharedMarks);
}

function onStorage(event: StorageEvent) {
  if (event.key === canvasModelMarksStorageKey || event.key === migratedKey || event.key === null) void refreshCanvasModelMarks();
}

function onFocus() { void refreshCanvasModelMarks(); }

export function subscribeCanvasModelMarks(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    pollTimer = window.setInterval(onFocus, 15_000);
    void refreshCanvasModelMarks();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      if (pollTimer !== undefined) window.clearInterval(pollTimer);
      pollTimer = undefined;
    }
  };
}

export function toggleCanvasModelMark(key: string) {
  const marked = !parseCanvasModelMarks(getCanvasModelMarks()).includes(key);
  return enqueue(async () => {
    await readSharedMarks();
    commitMarks(await requestMarks({ action: "set", key, marked }));
  });
}
