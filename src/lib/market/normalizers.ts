import type { Competitor, SiteId } from "@/lib/visualflow/market-analysis";
import { parseCompetitors } from "@/lib/visualflow/market-analysis";

export type MarketSource = {
  tool: string;
  requestId: string | null;
  cached: boolean;
  queriedAt: string;
};

export function flattenMarketText(value: unknown) {
  const texts: string[] = [];
  const seen = new Set<unknown>();
  const walk = (node: unknown) => {
    if (node == null || texts.length > 500) return;
    if (typeof node === "object") {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (typeof node === "string") {
      const text = node.trim();
      if (text) texts.push(text);
      return;
    }
    if (typeof node === "number" || typeof node === "boolean") {
      texts.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 200).forEach(walk);
      return;
    }
    if (typeof node === "object") Object.values(node as Record<string, unknown>).forEach(walk);
  };
  walk(value);
  return texts.join("\n").slice(0, 100_000);
}

export function marketField(value: unknown, labels: string[]) {
  const text = flattenMarketText(value);
  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matched = text.match(new RegExp(`${escaped}\\s*[：:]\\s*([^\\n]+)`, "i"))?.[1]?.trim();
    if (matched) return matched;
  }
  return "";
}

function numeric(value: string) {
  const token = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/)?.[0];
  const parsed = token ? Number(token) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeProductFacts(itemInfo: unknown) {
  const value = (labels: string[]) => marketField(itemInfo, labels);
  return {
    itemId: value(["商品ID", "商品 ID", "itemId"]),
    title: value(["商品名称", "标题", "title"]),
    status: value(["商品状态", "status"]),
    price: value(["商品售价", "价格", "price"]),
    sales7d: numeric(value(["7天销量", "近 7 天销量"])),
    sales30d: numeric(value(["30天销量", "近 30 天销量"])),
    totalSales: numeric(value(["总销量", "累计销量"])),
    rating: numeric(value(["评分", "rating"])),
    reviewCount: numeric(value(["评价数", "评论数", "reviewCount"])),
    inventory: numeric(value(["库存", "available_quantity"])),
    category: value(["类目路径", "类目", "category"]),
    seller: value(["店铺名称", "卖家", "seller"]),
    images: extractUrls(itemInfo).filter((url) => /\.(?:png|jpe?g|webp|avif)(?:$|\?)/i.test(url)),
  };
}

function recordsFrom(value: unknown) {
  const records: Record<string, unknown>[] = [];
  const seen = new Set<unknown>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object" || seen.has(node) || records.length >= 500) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.slice(0, 500).forEach(walk);
      return;
    }
    const record = node as Record<string, unknown>;
    records.push(record);
    Object.values(record).forEach(walk);
  };
  walk(value);
  return records;
}

export function extractSeries(value: unknown) {
  const dateKeys = ["date", "day", "month", "time", "runDate", "statDate", "日期", "月份"];
  const valueKeys = ["value", "sales", "sold", "quantity", "count", "price", "amount", "销量", "价格", "库存"];
  const points: Array<{ label: string; value: number }> = [];
  for (const record of recordsFrom(value)) {
    const dateEntry = Object.entries(record).find(([key]) => dateKeys.includes(key));
    const valueEntry = Object.entries(record).find(
      ([key, child]) => valueKeys.includes(key) && Number.isFinite(Number(child)),
    );
    if (!dateEntry || !valueEntry) continue;
    points.push({ label: String(dateEntry[1]).slice(0, 20), value: Number(valueEntry[1]) });
  }
  return points.slice(0, 120);
}

export function extractUrls(value: unknown) {
  const urls = new Set<string>();
  const text = flattenMarketText(value);
  for (const match of text.match(/https?:\/\/[^\s"'<>]+/g) ?? []) {
    try {
      urls.add(new URL(match.replace(/[),.;]+$/, "")).toString());
    } catch {
      // Ignore malformed upstream URLs.
    }
  }
  return [...urls].slice(0, 50);
}

export function normalizeSearchProducts(value: unknown, siteId: SiteId) {
  return parseCompetitors(value, siteId).map((item: Competitor) => ({
    itemId: item.id,
    title: item.title,
    originalTitle: item.originalTitle ?? "",
    url: item.url,
    price: item.price,
    sales7d: item.sales7d,
    sales30d: item.sales30d,
    totalSales: item.salesTotal,
    status: item.details.find((detail) => detail.label === "商品状态")?.value ?? "",
    rating: numeric(item.details.find((detail) => detail.label === "评分")?.value ?? ""),
    reviewCount: numeric(item.details.find((detail) => detail.label === "评价数")?.value ?? ""),
    image: item.images[0] ?? "",
  }));
}

export function extractReviewInsights(value: unknown) {
  const text = flattenMarketText(value);
  const lines = [
    ...new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter((line) => line.length >= 8 && line.length <= 400),
    ),
  ].slice(0, 240);
  const negativePattern =
    /差|坏|慢|退|破|小|不符|问题|失望|瑕疵|异味|缺少|太贵|defect|bad|poor|mal|roto|lento|peque|decepcion|falta|caro|frágil|fragil|ruim|quebrado|demora/i;
  const positivePattern =
    /好|满意|喜欢|快|质量|推荐|舒适|实用|漂亮|划算|excelente|bueno|calidad|recom|cómodo|comodo|bonito|útil|util|rápido|rapido|ótimo|otimo|gostei|perfeito/i;
  return {
    positiveSamples: lines.filter((line) => positivePattern.test(line)).slice(0, 20),
    negativeSamples: lines.filter((line) => negativePattern.test(line)).slice(0, 20),
    sampleCount: lines.length,
  };
}
