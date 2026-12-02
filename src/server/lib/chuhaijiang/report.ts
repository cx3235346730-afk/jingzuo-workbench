import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { z } from "zod";
import { callGateway } from "./gateway";
import { shopAccount } from "./shop-roster";
import { dayWindow, type ChannelAccount, type Metric, type ReportZone } from "@/lib/chuhaijiang/daily-report";
import { VisualFlowError } from "@/lib/visualflow/api-error";

const accountsSchema = z.object({ total: z.number(), accounts:z.array(z.object({
  id:z.number().int().positive(), display_name:z.string().nullish(), username:z.string().nullish(), region:z.string().nullish(),
})) });
function businessData(result: { data?: { base_resp?: { code?: number }; data?: unknown } }) {
  if (!result?.data || (result.data.base_resp?.code ?? 0) !== 0)
    throw new VisualFlowError("MCP_TOOL_FAILED", "出海匠未能读取数据，请检查账号授权后重试。", 502);
  return result.data;
}
export async function reportAccounts(client: Client, keyword: string, page: number) {
  const reply = await callGateway(client, "social_accounts", { action:"list", params:{ platforms:["tiktok-shop-pc"], keyword, page, page_size:50 } });
  const data = accountsSchema.parse(businessData(reply));
  const accounts: ChannelAccount[] = data.accounts.map(row => ({ id:row.id, name:shopAccount(row.username)?.label || row.display_name || row.username || "未命名账号", username:row.username || "", region:row.region || "" }));
  return { accounts, more:page * 50 < data.total };
}

const analyticsSchema = z.object({ accounts: z.array(z.object({
  platform_account_id:z.coerce.number(), total_views:z.number().nonnegative().nullish(), shop_history_pending:z.boolean().optional(),
})) });
const ordersSchema = z.object({
  orders:z.array(z.object({order_id:z.union([z.string().min(1),z.number().int().safe()]), account_id:z.coerce.number().optional()})),
  total:z.number().int().nonnegative(), empty_confirmed:z.boolean().optional(),
  coverage:z.object({all_complete:z.boolean()}).optional(),
});
export async function dailyReport(client: Client, id: number, date: string, zone: ReportZone) {
  const window = dayWindow(date, zone);
  async function views(): Promise<Metric> {
    const res = await callGateway(client,"social_analytics",{action:"account_trend",params:{
      ...window, end_time:window.end_time - 1, platform_account_ids:[id], page:1, page_size:1,
    }});
    const row = analyticsSchema.parse(businessData(res)).accounts.find(a => a.platform_account_id === id);
    if (!row || row.total_views == null || (row.shop_history_pending && !row.total_views)) return {value:null,note:"播放数据尚未同步"};
    return {value:row.total_views, note:row.shop_history_pending ? "播放数据仍在同步" : "所选日期内的播放次数"};
  }
  async function orders(): Promise<Metric> {
    const ids = new Set<string>();
    let rowsRead = 0;
    let complete = true;
    for (let page = 1; page <= 10; page++) {
      const reply = await callGateway(client,"social_commerce",{action:"orders",params:{
        ...window, timezone:zone, account_ids:[id], page, page_size:100,
      }});
      const data = ordersSchema.parse(businessData(reply).data);
      complete = complete && data.coverage?.all_complete === true;
      for (const row of data.orders) {
        if (row.account_id == null || row.account_id === id) ids.add(String(row.order_id));
      }
      rowsRead += data.orders.length;
      if (rowsRead >= data.total) {
        if (ids.size === 0) return data.empty_confirmed === true ? {value:0,note:"该日已采集，未查到订单"} : {value:null,note:"订单数据尚未采集完整"};
        return {value:ids.size,note:complete ? "按订单号去重" : "目前已采集，订单仍在同步"};
      }
      if (!data.orders.length) break;
      if (page === 1) await callGateway(client,"account_info",{});
    }
    return {value:ids.size || null,note:"仅统计已读取的明细，订单数可能增加"};
  }
  async function metric(read: () => Promise<Metric>, title: string): Promise<Metric> {
    try { return await read(); } catch (error) {
      return {value:null,note:error instanceof VisualFlowError ? error.message : title + "暂时无法读取"};
    }
  }
  const [viewMetric, orderMetric] = await Promise.all([metric(views,"播放数据"), metric(orders,"订单数据")]);
  return {views:viewMetric, orders:orderMetric};
}
