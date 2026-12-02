export const LOCAL_H3_ID = "local-minimax-h3";
export const LOCAL_H3_LABEL = "MiniMax H3 · 本地";
export const LOCAL_H3_REF_ID = "local-minimax-h3-reference";
export const LOCAL_H3_REF_LABEL = "MiniMax H3 多参考 · 本地";
export const isLocalH3 = (id?: string) => id === LOCAL_H3_ID || id === LOCAL_H3_REF_ID;

export type CloudCatalog = { authorized: boolean; reason: string };

/** Only retry the account-status GET. A verified login decision is final for this check. */
export async function checkVideoCloudAccess(): Promise<CloudCatalog> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch("/api/libtv/models", { cache: "no-store" });
      if (response.ok) {
        const status = await response.json();
        if (typeof status?.authorized === "boolean") {
          const reason = typeof status.reason === "string" && status.reason ? status.reason : "未授权 LibTV";
          return { authorized: status.authorized, reason: status.authorized ? "" : reason };
        }
      } else if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
        return { authorized: false, reason: `网站账户核验接口返回 HTTP ${response.status}` };
      }
    } catch { /* The website may be reconnecting or restarting. */ }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
  }
  return { authorized: false, reason: "暂时无法连接网站的 LibTV 账户核验接口" };
}

export function modelBlockReason(id: string, local: { ready: boolean; message: string; referenceReady?: boolean; referenceMessage?: string } | null, cloud: CloudCatalog | null): string {
  if (id === LOCAL_H3_REF_ID) return local?.referenceReady ? "" : local?.referenceMessage || "正在检查本地多参考服务";
  if (id === LOCAL_H3_ID) return local?.ready ? "" : local?.message || "正在检查本地服务";
  if (cloud?.authorized) return "";
  return cloud?.reason || "正在检查 LibTV 授权";
}
