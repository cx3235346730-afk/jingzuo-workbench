import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { RecentVideo, VideoPage, VideoSort } from "@/lib/chuhaijiang/recent-videos";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { callGateway } from "./gateway";
import { shopAccount } from "./shop-roster";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function count(value: unknown) {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function text(...items: unknown[]) {
  return items.find((item): item is string => typeof item === "string" && item.trim().length > 0)?.trim();
}
function publishedSeconds(value: unknown) {
  const n = count(value);
  if (n !== null) return n > 1e12 ? Math.floor(n / 1000) : n;
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}
const platforms: Record<string,string> = { "tiktok-shop-pc":"TikTok Shop", tiktok:"TikTok", instagram:"Instagram", youtube:"YouTube", facebook:"Facebook" };
function profileFromUsername(value: unknown) {
  const handle = text(value)?.replace(/^@/, "");
  return handle && /^[\p{L}\p{N}._]+$/u.test(handle) && !/^(?:undefined|null|\.+)$/i.test(handle)
    ? "https://www.tiktok.com/@" + encodeURIComponent(handle)
    : null;
}

function profileFromPost(link: string | undefined) {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (!["https:", "http:"].includes(url.protocol) || !/(^|\.)tiktok\.com$/i.test(url.hostname)) return null;
    const handle = /^\/@([^/]+)(?:\/|$)/.exec(url.pathname)?.[1];
    return handle ? profileFromUsername(decodeURIComponent(handle)) : null;
  } catch { return null; }
}
function videoRow(value: unknown): RecentVideo {
  const row = record(value);
  const account = record(row.account ?? row.platform_account);
  const metrics = record(row.metrics ?? row.statistics);
  const shop = record(row.shop_metrics ?? row.commerce_metrics ?? row.shoppable_data);
  const platform = text(row.platform,account.platform) ?? "";
  const url = text(row.platform_url, row.share_url, row.video_url);
  const cover = text(row.cover_url);
  const seconds = publishedSeconds(row.published_at ?? row.display_time ?? row.publish_time);
  const title = text(row.title,row.video_title,row.description) ?? "未命名视频";
  const name = text(row.account_display_name,row.account_remark,row.display_name,row.account_name,account.display_name,row.username,account.username) ?? "未提供账号昵称";
  return {
    key:String(row.publication_id ?? row.id ?? [row.platform_account_id ?? name,row.platform_video_id ?? title,seconds].join("/")),
    cover:cover && /^https:\/\//i.test(cover) ? cover : null,
    accountId:count(row.platform_account_id ?? account.id),
    profileUrl:["tiktok","tiktok-shop-pc"].includes(platform) ? profileFromUsername(row.username ?? account.username) ?? profileFromPost(url) : null,
    title, account:name, platform:platforms[platform] ?? platform, published:seconds,
    views:count(row.views ?? metrics.views ?? row.view_count),
    orders:count(row.orders ?? metrics.orders ?? shop.orders ?? row.order_count),
    url:url && /^https?:\/\//i.test(url) ? url : null,
  };
}

export function videoPage(reply: unknown, page: number, pageSize: number): VideoPage {
  const outer = record(record(reply).data);
  if ((record(outer.base_resp).code ?? 0) !== 0) throw new VisualFlowError("MCP_TOOL_FAILED","出海匠暂时无法读取发布记录，请稍后刷新。",502);
  const data = record(outer.data ?? outer);
  const rows = data.posts ?? data.records ?? data.publications ?? data.items ?? data.list ?? data.videos;
  const total = count(data.total ?? outer.total);
  if (!Array.isArray(rows) || total === null) throw new VisualFlowError("MCP_TOOL_FAILED","出海匠发布记录的格式暂时无法识别，请刷新重试。",502);
  return {videos:rows.map(videoRow),total,hasNext:page*pageSize<total && rows.length>0};
}

export async function recentVideos(client: Client, days:number, page:number, sort:VideoSort, until:number) {
  const end = Math.min(Math.floor(Date.now()/1000),until);
  const pageSize = 25;
  const result = await callGateway(client,"social_publish",{action:"records",params:{
    start_time:end-days*86400,end_time:end,scope:"published",status:"published",content_type:"video",
    sort_by:sort,sort_order:"desc",page,page_size:pageSize,
  }});
  const output = videoPage(result,page,pageSize);
  const missing = output.videos.filter(video => !video.profileUrl && video.accountId !== null && ["TikTok", "TikTok Shop"].includes(video.platform));
  if (missing.length) {
    const ids = [...new Set(missing.map(video => video.accountId))];
    try {
      const directory = await callGateway(client,"social_accounts",{action:"list",params:{
        platform_account_ids:ids, platforms:["tiktok","tiktok-shop-pc"], page:1, page_size:ids.length,
      }});
      const accounts = directory?.data?.accounts;
      if (Array.isArray(accounts)) {
        const profiles = new Map(accounts.map(value => {
          const account = record(value);
          return [count(account.id), profileFromUsername(account.username)] as const;
        }));
        for (const video of missing) video.profileUrl = profiles.get(video.accountId) ?? null;
      }
    } catch {
      // Account lookup is optional: the video's metrics remain available.
    }
  }
  for (const video of output.videos) {
    if (!video.profileUrl) continue;
    const match = shopAccount(decodeURIComponent(new URL(video.profileUrl).pathname.slice(1)));
    if (match) video.account = match.label;
  }
  return output;
}
