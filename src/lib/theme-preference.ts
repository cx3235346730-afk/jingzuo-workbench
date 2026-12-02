export type ThemeMode = "light" | "dark";

export const themeStorageKey = "qyh-theme-preference";
export const defaultThemeMode: ThemeMode = "dark";

// Run while parsing <head>, before the page can paint or hydrate.
export const initialThemeScript = `(() => {
  let stored = null;
  try { stored = localStorage.getItem("${themeStorageKey}"); } catch {}
  const dark = stored !== "light";
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  root.classList.add("js-ready");
})();`;

const listeners = new Set<() => void>();

export function getServerThemeMode(): ThemeMode {
  return defaultThemeMode;
}

export function getThemeMode(): ThemeMode {
  if (typeof document === "undefined") return getServerThemeMode();
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyThemeMode(mode: ThemeMode) {
  const dark = mode === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = mode;
}

function notifyListeners() {
  listeners.forEach(listener => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== themeStorageKey && event.key !== null) return;
  applyThemeMode(event.newValue === "light" ? "light" : defaultThemeMode);
  notifyListeners();
}

export function subscribeTheme(listener: () => void) {
  if (listeners.size === 0) {
    applyThemeMode(getThemeMode());
    window.addEventListener("storage", onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function setThemeMode(mode: ThemeMode) {
  // The document is the shared snapshot, including when storage is blocked.
  applyThemeMode(mode);
  try { window.localStorage.setItem(themeStorageKey, mode); } catch {}
  notifyListeners();
}
