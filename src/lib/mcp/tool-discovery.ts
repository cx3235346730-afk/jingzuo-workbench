import type { MCPClient } from "@ai-sdk/mcp";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { toolDefinitionSchema, type ToolDefinition } from "@/lib/visualflow/schemas";

export type ToolCapability =
  | "category_search"
  | "product_search"
  | "product_detail"
  | "sales_history"
  | "keyword_analysis"
  | "reviews"
  | "market_stats"
  | "price_distribution"
  | "new_items"
  | "popular_products"
  | "popular_brands"
  | "account_usage";

const capabilityTerms: Record<ToolCapability, string[]> = {
  category_search: ["category", "categoria", "类目", "分类"],
  product_search: ["product search", "item search", "search item", "buscar producto", "商品搜索", "产品搜索"],
  product_detail: ["product detail", "item detail", "detalle", "商品详情", "产品详情"],
  sales_history: ["sales history", "historical sales", "ventas", "销量", "销售历史", "趋势"],
  keyword_analysis: ["keyword", "palabra clave", "关键词", "流量词", "search term"],
  reviews: ["review", "comment", "opinion", "评价", "评论", "reseña"],
  market_stats: ["market stat", "market overview", "mercado", "市场统计", "市场概况"],
  price_distribution: ["price distribution", "price range", "precio", "价格分布", "价格带"],
  new_items: ["new item", "new product", "新品", "nuevo"],
  popular_products: ["popular product", "hot product", "热门商品", "best seller"],
  popular_brands: ["popular brand", "brand ranking", "热门品牌", "marca"],
  account_usage: ["account", "usage", "quota", "用量", "账户"],
};

function normalize(value: string) {
  return value.toLowerCase().replace(/[_-]+/g, " ");
}

export async function discoverMcpTools(client: MCPClient): Promise<ToolDefinition[]> {
  const config = getVisualFlowConfig();
  const result = await client.listTools({
    options: { timeout: config.mcpRequestTimeoutMs, maxTotalTimeout: config.mcpRequestTimeoutMs },
  });

  return result.tools.map((tool) => toolDefinitionSchema.parse({
    name: tool.name,
    description: tool.description ?? "",
    inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {},
  }));
}

export function scoreToolCapability(tool: ToolDefinition, capability: ToolCapability) {
  const searchable = normalize(`${tool.name} ${tool.description} ${JSON.stringify(tool.inputSchema)}`);
  return capabilityTerms[capability].reduce((score, term) => score + (searchable.includes(normalize(term)) ? (tool.name.toLowerCase().includes(term.toLowerCase()) ? 4 : 1) : 0), 0);
}

export function matchToolCapability(tools: ToolDefinition[], capability: ToolCapability) {
  return tools
    .map((tool) => ({ tool, score: scoreToolCapability(tool, capability) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)[0]?.tool ?? null;
}

export function mapAvailableCapabilities(tools: ToolDefinition[]) {
  return (Object.keys(capabilityTerms) as ToolCapability[]).map((capability) => ({
    capability,
    tool: matchToolCapability(tools, capability),
  }));
}

