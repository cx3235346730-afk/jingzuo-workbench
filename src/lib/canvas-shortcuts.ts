export type CanvasShortcut = "copy" | "paste" | "undo" | "redo" | "duplicate" | "select-all" | "group" | "fit" | "zoom-in" | "zoom-out";

/** Only command shortcuts are interpreted here; plain typing keeps native behavior. */
export function getCanvasShortcut(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "isComposing" | "defaultPrevented">): CanvasShortcut | null {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return null;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && !event.shiftKey) return "redo";
  if (event.shiftKey && key !== "+" && key !== "=") return null;
  return ({ c: "copy", v: "paste", d: "duplicate", a: "select-all", g: "group", "0": "fit", "+": "zoom-in", "=": "zoom-in", "-": "zoom-out", "_": "zoom-out" } as Record<string, CanvasShortcut>)[key] ?? null;
}
