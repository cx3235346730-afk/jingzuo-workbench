import { isOfficeWebsiteHost } from "@/lib/chuhaijiang/office";

export function connectorApiPath() {
  return typeof window !== "undefined" && isOfficeWebsiteHost(window.location.host)
    ? "/api/office-chuhaijiang" : "/api/chuhaijiang";
}

export async function api<T>(body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(connectorApiPath(), { method: body ? "POST" : "GET", cache: "no-store", signal, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message ?? "请求失败，请稍后重试。");
  return payload as T;
}
