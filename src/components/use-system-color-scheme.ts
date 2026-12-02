"use client";

import { useCallback, useSyncExternalStore } from "react";
import { getServerThemeMode, getThemeMode, setThemeMode, subscribeTheme } from "@/lib/theme-preference";

export type { ThemeMode } from "@/lib/theme-preference";

/**
 * 主题 hook:默认深色，同时保留用户明确保存的主题。
 *
 * - `mode`:当前选择的模式(light/dark)
 * - `darkMode`:当前是否为深色模式
 * - `setMode`:切换模式,持久化并立即生效
 * - `cycleMode`:在深/浅之间快速切换(供开关按钮使用)
 *
 * 所有组件订阅同一份主题；服务端和首次 hydration 都使用默认主题快照，
 * 再同步到 head 脚本提前设置的实际主题，避免 React 保留错误的 className。
 * 需要兼容旧调用点(只取布尔)的,用 `useSystemDarkMode`。
 */
export function useTheme() {
  const mode = useSyncExternalStore(subscribeTheme, getThemeMode, getServerThemeMode);
  const darkMode = mode === "dark";
  const cycleMode = useCallback(() => {
    setThemeMode(getThemeMode() === "dark" ? "light" : "dark");
  }, []);

  return { darkMode, mode, setMode: setThemeMode, cycleMode };
}

/**
 * 向后兼容版:只返回布尔 darkMode。
 * 旧调用点 `const darkMode = useSystemDarkMode()` 无需改动。
 */
export function useSystemDarkMode(): boolean {
  return useTheme().darkMode;
}
