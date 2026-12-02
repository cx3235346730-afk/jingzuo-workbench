import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { platformNames, targetSchema, type DirectoryTarget, type PublishDirectory } from "@/lib/chuhaijiang/batch-publish";
import { callGateway } from "./gateway";
import { normalizeTikTokUsername, shopAccount, storeCounts } from "./shop-roster";

const inactive = new Set(["expired", "disconnected", "unauthorized", "disabled", "inactive", "revoked", "invalid", "token_expired"]);
type AccountRow = { id: number; username?: string; display_name?: string; platform: string; status?: string };

export async function publishDirectory(client: Client): Promise<PublishDirectory> {
  const targets: DirectoryTarget[] = [];
  const seen = new Set<number>();
  const pageSize = 50;
  for (let page = 1; ; page++) {
    const response = await callGateway(client, "social_accounts", { action: "list", params: { platforms: Object.keys(platformNames), page, page_size: pageSize } });
    const outer = response?.data ?? response;
    const data = outer?.data ?? outer;
    if (!Array.isArray(data?.accounts) || outer?.base_resp?.code || data.base_resp?.code) {
      throw new VisualFlowError("MCP_TOOL_FAILED", "账号列表读取失败，请刷新账号重试。", 502);
    }
    const before = seen.size;
    for (const row of data.accounts as AccountRow[]) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (inactive.has(String(row.status ?? "").toLowerCase())) continue;
      const tiktok = row.platform === "tiktok" || row.platform === "tiktok-shop-pc";
      const username = tiktok ? normalizeTikTokUsername(row.username) : "";
      const match = shopAccount(username);
      const result = targetSchema.safeParse({ id: row.id, platform: row.platform,
        name: match?.label || username || row.display_name || row.username || String(row.id) });
      if (result.success) targets.push({ ...result.data, username: username || undefined, store: match?.store, group: match?.group });
    }
    if (data.total != null ? seen.size >= data.total : data.accounts.length < pageSize) break;
    if (seen.size === before) throw new VisualFlowError("MCP_TOOL_FAILED", "账号列表未读完整，请刷新账号重试。", 502);
  }
  return { stores: storeCounts, targets };
}
