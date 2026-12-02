export const toolGroups = [
  { label: "市场调研", tools: { search: "商品与达人搜索", rankings: "市场榜单", get_detail: "查看详情", get_related: "关联商品、达人与评论", get_product_trend: "商品销量趋势", amazon: "Amazon 商品与评论" } },
  { label: "内容制作", tools: { ai_generate: "生成带货内容", check_task: "查看生成进度", video_editor: "视频剪辑", canvas: "创作画布", canvas_tasks: "画布任务", assets: "素材库", upload_file: "上传素材" } },
  { label: "账号与店铺", tools: { social_accounts: "社媒账号", social_analytics: "运营分析", social_comments: "评论管理", social_messages: "消息与私信", social_publish: "内容发布", social_commerce: "达人订单与佣金", social_seller: "卖家店铺", social_tools: "话题与音乐" } },
] satisfies { label: string; tools: Record<string, string> }[];

export const toolNames = new Map<string, string>(toolGroups.flatMap(group => Object.entries(group.tools)));
const queryTools = new Set(["search", "rankings", "get_detail", "get_related", "get_product_trend", "amazon", "check_task", "canvas_tasks", "social_seller", "social_analytics", "social_commerce"]);
const readActions = new Set(["list", "detail", "overview", "load", "capabilities", "context", "preview", "records", "platform_videos", "channels", "messages", "shops_overview", "renders", "composition_status", "music_search", "hashtag"]);

export function needsReview(tool: string, args: Record<string, unknown>) {
  return !queryTools.has(tool) && !readActions.has(String(args.action));
}

export type ToolSchema = {
  type?: string | string[]; title?: string; description?: string; default?: unknown; const?: unknown; enum?: unknown[];
  properties?: Record<string, ToolSchema>; required?: string[]; items?: ToolSchema;
  oneOf?: ToolSchema[]; anyOf?: ToolSchema[]; allOf?: ToolSchema[];
  minimum?: number; maximum?: number; minLength?: number; maxLength?: number;
};
