import type { MarketActor } from "./auth";
import type {
  CategoryAnalysisInput,
  KeywordAnalysisInput,
  ProductAnalysisInput,
  ProductSearchInput,
} from "./schemas";
import {
  extractReviewInsights,
  extractSeries,
  flattenMarketText,
  normalizeProductFacts,
  normalizeSearchProducts,
  type MarketSource,
} from "./normalizers";
import { callTool, listTools, type XprpcResult } from "@/lib/xprpc/client";
import type { SiteId } from "@/lib/visualflow/market-analysis";

function source(result: XprpcResult, tool: string): MarketSource {
  return {
    tool,
    requestId: result.requestId,
    cached: result.cached,
    queriedAt: new Date().toISOString(),
  };
}

function summary(value: unknown, maximum = 12_000) {
  return flattenMarketText(value).slice(0, maximum);
}

export async function getMarketHealth(actor: MarketActor, includeRate = false) {
  const tools = await listTools({ actorId: actor.id, bypassCache: includeRate });
  const usage = await callTool("myUsage", {}, { actorId: actor.id, bypassCache: includeRate });
  const rate = includeRate
    ? await callTool("rateInfo", { siteId: "MLM" }, { actorId: actor.id, bypassCache: true })
    : null;
  const toolList =
    tools.data && typeof tools.data === "object" && Array.isArray((tools.data as { tools?: unknown[] }).tools)
      ? (tools.data as { tools: Array<{ name?: string }> }).tools
      : [];
  return {
    healthy: true,
    configured: true,
    canRunConnectionTest: actor.isAdmin,
    toolCount: toolList.length,
    allowedTools: toolList.map((tool) => tool.name).filter(Boolean),
    usage: summary(usage.data, 3000),
    rate: rate ? summary(rate.data, 3000) : null,
    sources: [source(tools, "tools/list"), source(usage, "myUsage"), ...(rate ? [source(rate, "rateInfo")] : [])],
  };
}

const sortFieldMap = {
  sales7d: "sale7",
  sales30d: "sale30d",
  totalSales: "sold_quantity",
  price: "price",
  rating: "bsr",
  newest: "start_time",
} as const;

export async function searchMarketProducts(actor: MarketActor, input: ProductSearchInput) {
  const result = await callTool("itemSearch", {
    siteId: input.siteId,
    title: input.keyword,
    categoryId: input.categoryId,
    priceBegin: input.priceMin,
    priceEnd: input.priceMax,
    scoreStart: input.minimumRating,
    commentBegin: input.minimumReviews,
    sale30Start: input.minimumSales30d,
    soldTotalBegin: input.minimumTotalSales,
    itemStatus: input.activeOnly ? "active" : undefined,
    sortKey: sortFieldMap[input.sortField],
    sortOrder: "desc",
    pageNo: input.page,
    pageSize: input.pageSize,
  }, { actorId: actor.id });

  const products = normalizeSearchProducts(result.data, input.siteId as SiteId)
    .filter((item) => input.minimumSales7d === undefined || (item.sales7d ?? -1) >= input.minimumSales7d)
    .slice(0, input.pageSize);

  return {
    query: input,
    products,
    page: input.page,
    pageSize: input.pageSize,
    source: source(result, "itemSearch"),
  };
}

export async function analyzeMarketProduct(actor: MarketActor, input: ProductAnalysisInput) {
  const [info, history, keywords, ...reviewPages] = await Promise.all([
    callTool("itemInfo", { siteId: input.siteId, itemId: input.itemId }, { actorId: actor.id }),
    callTool("itemHistory", { itemId: input.itemId }, { actorId: actor.id }),
    callTool("keywordReverse", { siteId: input.siteId, itemId: input.itemId }, { actorId: actor.id }),
    callTool("reviewSearch", { itemId: input.itemId, page: 1 }, { actorId: actor.id }),
    callTool("reviewSearch", { itemId: input.itemId, page: 2 }, { actorId: actor.id }),
    callTool("reviewSearch", { itemId: input.itemId, page: 3 }, { actorId: actor.id }),
  ]);
  return {
    item: normalizeProductFacts(info.data),
    trends: {
      sales: extractSeries(history.data),
      price: extractSeries(history.data),
      inventory: extractSeries(history.data),
    },
    trafficKeywords: summary(keywords.data, 10_000),
    reviews: extractReviewInsights(reviewPages.map((page) => page.data)),
    sources: [
      source(info, "itemInfo"),
      source(history, "itemHistory"),
      source(keywords, "keywordReverse"),
      ...reviewPages.map((page, index) => source(page, `reviewSearch:p${index + 1}`)),
    ],
  };
}

export async function analyzeMarketCategory(actor: MarketActor, input: CategoryAnalysisInput) {
  const argumentsInput = { siteId: input.siteId, categoryId: input.categoryId };
  const [statistics, soldHistory, prices, newItems, brands, topItems] = await Promise.all([
    callTool("trendStatistical", argumentsInput, { actorId: actor.id }),
    callTool("trendSoldHis", argumentsInput, { actorId: actor.id }),
    callTool("trendPrice", argumentsInput, { actorId: actor.id }),
    callTool("trendNewItems", argumentsInput, { actorId: actor.id }),
    callTool("trendBrandTopBrand", argumentsInput, { actorId: actor.id }),
    callTool("trendBrandTopItem", argumentsInput, { actorId: actor.id }),
  ]);
  return {
    categoryId: input.categoryId,
    timeRange: input.timeRange,
    statistics: summary(statistics.data),
    salesTrend: extractSeries(soldHistory.data),
    priceBands: extractSeries(prices.data),
    newItems: summary(newItems.data),
    topBrands: summary(brands.data),
    topItems: summary(topItems.data),
    sources: [
      source(statistics, "trendStatistical"),
      source(soldHistory, "trendSoldHis"),
      source(prices, "trendPrice"),
      source(newItems, "trendNewItems"),
      source(brands, "trendBrandTopBrand"),
      source(topItems, "trendBrandTopItem"),
    ],
  };
}

export async function analyzeMarketKeyword(actor: MarketActor, input: KeywordAnalysisInput) {
  const periodResult = input.mode === "month"
    ? await callTool("keywordMonthSearch", {
        siteId: input.siteId,
        runMonth: input.month,
        searchText: input.keyword,
        pageNo: 1,
        pageSize: 50,
      }, { actorId: actor.id })
    : await callTool("keywordDateSearch", {
        siteId: input.siteId,
        runDate: input.date,
        searchText: input.keyword,
        pageNo: 1,
        pageSize: 50,
      }, { actorId: actor.id });

  let itemId = input.itemId;
  let searchResult: XprpcResult | null = null;
  if (!itemId) {
    searchResult = await callTool("itemSearch", {
      siteId: input.siteId,
      title: input.keyword,
      pageNo: 1,
      pageSize: 1,
      sortKey: "sale30d",
      sortOrder: "desc",
    }, { actorId: actor.id });
    itemId = normalizeSearchProducts(searchResult.data, input.siteId as SiteId)[0]?.itemId;
  }
  const reverse = itemId
    ? await callTool("keywordReverse", { siteId: input.siteId, itemId }, { actorId: actor.id })
    : null;
  return {
    keyword: input.keyword,
    period: input.mode === "month" ? input.month : input.date,
    demand: summary(periodResult.data),
    reverseKeywords: reverse ? summary(reverse.data) : "",
    referenceItemId: itemId ?? null,
    sources: [
      source(periodResult, input.mode === "month" ? "keywordMonthSearch" : "keywordDateSearch"),
      ...(searchResult ? [source(searchResult, "itemSearch")] : []),
      ...(reverse ? [source(reverse, "keywordReverse")] : []),
    ],
  };
}
