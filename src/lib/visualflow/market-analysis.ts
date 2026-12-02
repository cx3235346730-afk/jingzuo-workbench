/**
 * Mercado Libre 竞品分析 — 共享业务逻辑与类型。
 *
 * 由 `market-analysis-workspace.tsx`(独立 /workspace 路由)和
 * `market-analysis-panel.tsx`(首页工作台内嵌面板)共同引用,
 * 避免两套 UI 重复维护同一份解析/翻译/设计逻辑。
 *
 * 本模块只包含纯函数与常量,不依赖 React,可在客户端组件中安全导入。
 */

/** 国家站点。 */
export type SiteId = "MLM" | "MLB" | "MLA" | "MLC" | "MCO";

/** 站点选择项。 */
export type MarketSite = {
  id: SiteId;
  label: string;
  helper: string;
};

/** 类目信息。 */
export type MarketCategory = {
  id: string;
  name: string;
  domainName: string;
  path: string[];
  totalItems: number | null;
  maxPictures: number | null;
  maxTitleLength: number | null;
  currencies: string[];
  originalName?: string;
  originalPath?: string[];
};

/** 关键词自动翻译结果。 */
export type LocalizedKeyword = {
  keyword: string;
  note: string;
};

/** 竞品。 */
export type Competitor = {
  id: string;
  title: string;
  url: string;
  searchUrl: string;
  price: string;
  sold: string;
  salesValue: number;
  salesType: "累计" | "近 7 天" | "近 30 天";
  salesTotal: number | null;
  sales7d: number | null;
  sales30d: number | null;
  matchType: "精确同款" | "同类高销量";
  sourceKeyword?: string;
  linkType: "商品页" | "同款搜索";
  details: Array<{ label: string; value: string }>;
  images: string[];
  imageLoading: boolean;
  imageError: string;
  originalTitle?: string;
};

/** 单张展示图设计方案。 */
export type ImagePlan = {
  title: string;
  purpose: string;
  design: string;
  copy: string;
  evidence: string;
};

/** 设计分析的数据依据。 */
export type DesignBasis = {
  sampleSize: number;
  totalSales: number;
  mainImageCount: number;
  priceRange: string;
  topThreeShare: number;
  salesLeader: string;
  keyFindings: string[];
};

/** 完整设计分析结果。 */
export type DesignAnalysis = {
  source: "OpenAI" | "本地数据分析";
  summary: string;
  basis: DesignBasis;
  plans: ImagePlan[];
};

/** 套餐用量行。 */
export type UsageRow = {
  label: string;
  value: string;
};

/** MCP 代理返回结构。 */
export type RpcResult = {
  ok?: boolean;
  data?: unknown;
  error?: string;
};

/** 销量榜统一使用的时间口径。 */
export type SalesMetric = "7d" | "30d" | "total";

export const salesMetricOptions: Array<{
  value: SalesMetric;
  label: Competitor["salesType"];
  sortKey: "sale7" | "sale30d" | "sold_quantity";
}> = [
  { value: "7d", label: "近 7 天", sortKey: "sale7" },
  { value: "30d", label: "近 30 天", sortKey: "sale30d" },
  { value: "total", label: "累计", sortKey: "sold_quantity" },
];

export function salesMetricLabel(metric: SalesMetric) {
  return salesMetricOptions.find((option) => option.value === metric)?.label ?? "近 30 天";
}

export function salesMetricSortKey(metric: SalesMetric) {
  return salesMetricOptions.find((option) => option.value === metric)?.sortKey ?? "sale30d";
}

export function salesMetricValue(item: Competitor, metric: SalesMetric) {
  if (metric === "7d") return item.sales7d;
  if (metric === "30d") return item.sales30d;
  return item.salesTotal;
}

/** 一次市场搜索中的精确词和同类扩展词。 */
export type MarketSearchTerm = {
  keyword: string;
  matchType: Competitor["matchType"];
};

/** 站点列表。 */
export const sites: MarketSite[] = [
  { id: "MLM", label: "墨西哥", helper: "西语市场，建议新手先选这个" },
  { id: "MLB", label: "巴西", helper: "葡语市场" },
  { id: "MLA", label: "阿根廷", helper: "西语市场" },
  { id: "MLC", label: "智利", helper: "西语市场" },
  { id: "MCO", label: "哥伦比亚", helper: "西语市场" },
];

/** 首页示例词。 */
export const examples = ["手机壳", "厨房收纳", "蓝牙耳机", "宠物玩具", "化妆包"];

/** 中文 → 西/葡 关键词词典。 */
export const keywordDictionary: Record<string, { es: string; pt: string }> = {
  厨房收纳架: { es: "estante organizador de cocina", pt: "estante organizador de cozinha" },
  棉拖鞋: { es: "pantuflas de felpa", pt: "pantufas de pelucia" },
  凉拖鞋: { es: "sandalias planas", pt: "chinelos" },
  人字拖: { es: "chanclas", pt: "chinelos de dedo" },
  拖鞋: { es: "pantuflas", pt: "chinelos" },
  手机壳: { es: "funda para celular", pt: "capinha de celular" },
  手机支架: { es: "soporte para celular", pt: "suporte para celular" },
  钢化膜: { es: "mica de vidrio templado", pt: "pelicula de vidro temperado" },
  蓝牙耳机: { es: "audifonos bluetooth", pt: "fone bluetooth" },
  充电器: { es: "cargador", pt: "carregador" },
  数据线: { es: "cable usb", pt: "cabo usb" },
  厨房收纳: { es: "organizador de cocina", pt: "organizador de cozinha" },
  收纳架: { es: "estante organizador", pt: "prateleira organizadora" },
  收纳盒: { es: "caja organizadora", pt: "caixa organizadora" },
  遮光窗帘: { es: "cortina blackout", pt: "cortina blackout" },
  窗帘杆: { es: "barra para cortina", pt: "varao para cortina" },
  浴帘: { es: "cortina de baño", pt: "cortina de banheiro" },
  门帘: { es: "cortina para puerta", pt: "cortina para porta" },
  纱帘: { es: "cortina de voile", pt: "cortina de voil" },
  卷帘: { es: "persiana enrollable", pt: "persiana rolo" },
  百叶窗: { es: "persiana", pt: "persiana" },
  窗帘: { es: "cortina", pt: "cortina" },
  鞋架: { es: "zapatera", pt: "sapateira" },
  宠物梳: { es: "cepillo para mascotas", pt: "escova para pets" },
  宠物玩具: { es: "juguete para mascotas", pt: "brinquedo para pets" },
  宠物窝: { es: "cama para mascotas", pt: "cama para pets" },
  化妆包: { es: "neceser maquillaje", pt: "necessaire maquiagem" },
  背包: { es: "mochila", pt: "mochila" },
  太阳镜: { es: "lentes de sol", pt: "oculos de sol" },
  手表: { es: "reloj", pt: "relogio" },
  车载支架: { es: "soporte celular auto", pt: "suporte celular carro" },
  车载充电器: { es: "cargador para auto", pt: "carregador veicular" },
  水杯: { es: "botella de agua", pt: "garrafa de agua" },
  保温杯: { es: "termo", pt: "garrafa termica" },
  补光灯: { es: "aro de luz", pt: "ring light" },
  LED灯: { es: "luces led", pt: "luzes led" },
  筋膜枪: { es: "pistola masajeadora", pt: "massageador muscular" },
};

const productHosts: Record<string, string> = {
  MLM: "https://articulo.mercadolibre.com.mx",
  MLB: "https://produto.mercadolivre.com.br",
  MLA: "https://articulo.mercadolibre.com.ar",
  MLC: "https://articulo.mercadolibre.cl",
  MCO: "https://articulo.mercadolibre.com.co",
};

const listingHosts: Record<string, string> = {
  MLM: "https://listado.mercadolibre.com.mx",
  MLB: "https://lista.mercadolivre.com.br",
  MLA: "https://listado.mercadolibre.com.ar",
  MLC: "https://listado.mercadolibre.cl",
  MCO: "https://listado.mercadolibre.com.co",
};

export function stringify(value: unknown) {
  return JSON.stringify(value, null, 2);
}

/** 用内置词典把中文关键词转成目标市场语言。 */
export function localizeKeyword(input: string, siteId: string): LocalizedKeyword {
  const clean = input.trim();
  const language = siteId === "MLB" ? "pt" : "es";
  const matchedKey = Object.keys(keywordDictionary)
    .sort((a, b) => b.length - a.length)
    .find((key) => clean.includes(key));

  if (!matchedKey) {
    return {
      keyword: clean,
      note: "没有匹配到内置翻译词，已直接使用你的输入查询。",
    };
  }

  return {
    keyword: keywordDictionary[matchedKey][language],
    note: `已自动转换：${matchedKey} -> ${keywordDictionary[matchedKey][language]}`,
  };
}

function canonicalizeMarketplaceKeyword(keyword: string, siteId: string) {
  const clean = keyword.trim().replace(/\s+/g, " ");
  if (siteId === "MLB") {
    return clean
      .replace(/^luzes? de cord[aã]o de (.+)$/i, "cordao de luzes de $1")
      .trim();
  }
  return clean
    .replace(/^luces? de cadena de (.+)$/i, "cadena de luces de $1")
    .trim();
}

/**
 * 为小众修饰词保留精确搜索，同时补充一个可用于观察类目头部的宽词。
 * 宽词只在界面上明确标记为“同类高销量”，不会冒充精确同款。
 */
export function buildMarketSearchTerms(input: string, translatedKeyword: string, siteId: string) {
  const exactKeyword = canonicalizeMarketplaceKeyword(translatedKeyword, siteId);
  const normalized = exactKeyword
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  let broadKeyword = "";

  if (/棉拖鞋/.test(input)) {
    broadKeyword = siteId === "MLB" ? "pantufas" : "pantuflas";
  } else if (/拖鞋|人字拖/.test(input)) {
    broadKeyword = siteId === "MLB" ? "chinelos sandalias" : "sandalias chanclas";
  } else if (/灯串|串灯/.test(input)) {
    broadKeyword = siteId === "MLB" ? "cordao de luzes" : "cadena de luces";
  } else if (/装饰灯/.test(input)) {
    broadKeyword = siteId === "MLB" ? "luzes decorativas" : "luces decorativas";
  } else if (/仿真娃娃/.test(input)) {
    broadKeyword = siteId === "MLB" ? "boneca realista" : "muñeca realista";
  } else if (/娃娃/.test(input)) {
    broadKeyword = siteId === "MLB" ? "boneca" : "muñeca";
  } else if (/\b(?:cadena de luces|luces de cadena)\b/.test(normalized)) {
    broadKeyword = "cadena de luces";
  } else if (/\b(?:cordao de luzes|luzes de cordao)\b/.test(normalized)) {
    broadKeyword = "cordao de luzes";
  } else if (/\bguirnalda de luces\b/.test(normalized)) {
    broadKeyword = "guirnalda de luces";
  }

  if (!broadKeyword) {
    const connectorWords = new Set([
      "a",
      "as",
      "da",
      "das",
      "de",
      "del",
      "do",
      "dos",
      "e",
      "el",
      "la",
      "las",
      "los",
      "para",
      "por",
      "un",
      "una",
    ]);
    const words = (exactKeyword || translatedKeyword.trim()).split(/\s+/).filter(Boolean);
    const meaningfulIndexes = words
      .map((word, index) => ({ index, word: word.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() }))
      .filter(({ word }) => word.length >= 2 && !connectorWords.has(word))
      .map(({ index }) => index);

    if (meaningfulIndexes.length >= 2) {
      const meaningfulWordCount = meaningfulIndexes.length <= 2 ? 1 : 2;
      const lastIncludedIndex = meaningfulIndexes[meaningfulWordCount - 1];
      broadKeyword = words.slice(0, lastIncludedIndex + 1).join(" ");
    }
  }

  const terms: MarketSearchTerm[] = [
    { keyword: exactKeyword || translatedKeyword.trim(), matchType: "精确同款" },
  ];
  if (broadKeyword && broadKeyword.toLowerCase() !== terms[0].keyword.toLowerCase()) {
    terms.push({ keyword: broadKeyword, matchType: "同类高销量" });
  }
  return terms;
}

/** 根据用户选择取本次实际搜索词；单词类目没有更宽的可靠表达时才回退原词。 */
export function selectMarketSearchTerm(
  terms: MarketSearchTerm[],
  mode: Competitor["matchType"],
) {
  const exact = terms.find((term) => term.matchType === "精确同款") ?? terms[0];
  const selected = terms.find((term) => term.matchType === mode);
  if (selected) return selected;
  return exact ? { ...exact, matchType: mode } : { keyword: "", matchType: mode };
}

export function hasChinese(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

/** 修正部分机翻中文用词。 */
export function polishChinese(text: string) {
  return text
    .replace(/内阁/g, "橱柜")
    .replace(/组织者/g, "收纳用品")
    .replace(/组织器/g, "收纳用品")
    .replace(/存储和整理/g, "收纳与整理")
    .replace(/存储/g, "收纳");
}

export function isToolError(value: unknown) {
  let found = false;
  const walk = (node: unknown) => {
    if (found || node == null) return;
    if (typeof node === "string") {
      found = /error executing response template|can't index Null|invalid|unauthorized|forbidden|失败|异常/i.test(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node === "object") {
      const object = node as Record<string, unknown>;
      if (object.isError === true || object.ok === false) {
        found = true;
        return;
      }
      Object.values(object).forEach(walk);
    }
  };
  walk(value);
  return found;
}

export function getErrorText(value: unknown) {
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (texts.length >= 3 || node == null) return;
    if (typeof node === "string") {
      if (/error|失败|异常|can't|invalid|unauthorized|forbidden/i.test(node)) texts.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node === "object") {
      const entries = Object.entries(node as Record<string, unknown>);
      entries
        .filter(([key]) => /error|message|text|content|isError/i.test(key))
        .forEach(([, child]) => walk(child));
      entries
        .filter(([key]) => !/error|message|text|content|isError/i.test(key))
        .forEach(([, child]) => walk(child));
    }
  };
  walk(value);
  return texts.join(" / ");
}

export function explainMcpFailure(value: unknown, context: "search" | "usage" = "search") {
  const error = getErrorText(value);
  const raw = stringify(value);
  if (/error executing response template|can't index Null/i.test(error)) {
    return context === "usage"
      ? "XPRPC 用量接口返回了空数据，无法读取套餐信息。请重新填写密钥；如果仍为空，说明密钥未绑定套餐或服务端用量接口异常。"
      : "XPRPC 商品搜索返回了空数据。这是接口服务端没有取得商品结果，不是中文翻译问题。";
  }
  if (/unauthorized|forbidden|invalid.*key|api.?key/i.test(error)) {
    return "服务器市场数据凭据无效、已过期，或当前套餐没有商品搜索权限。";
  }
  if (/quota|limit|exhausted|额度|用量已用完|剩余[^\d]*0/i.test(`${error} ${raw}`)) {
    return "当前 XPRPC 套餐调用额度可能已经用完，请检查套餐用量。";
  }
  if (error) return `XPRPC 返回错误：${error}`;
  return context === "usage"
    ? "XPRPC 已响应，但没有返回可读取的套餐和用量信息。"
    : "XPRPC 已响应，但没有返回包含商品编号、链接和销量的数据。";
}

function usageLabel(key: string) {
  const normalized = key.toLowerCase();
  if (/plan|package|套餐|product.?name/.test(normalized)) return "当前套餐";
  if (/remaining|remain|left|balance|剩余/.test(normalized)) return "剩余额度";
  if (/used|usage|consume|已使用/.test(normalized)) return "已使用";
  if (/total|quota|limit|max|总额度/.test(normalized)) return "总额度";
  if (/expire|expiry|end.?time|到期/.test(normalized)) return "到期时间";
  if (/start.?time|begin|生效/.test(normalized)) return "生效时间";
  if (/status|状态/.test(normalized)) return "状态";
  if (/period|cycle|周期/.test(normalized)) return "统计周期";
  if (/today|今日/.test(normalized)) return "今日用量";
  if (/month|本月/.test(normalized)) return "本月用量";
  if (/count|times|calls|次数/.test(normalized)) return "调用次数";
  if (/service|tool|接口/.test(normalized)) return "接口名称";
  if (/^name$|项目/.test(normalized)) return "项目";
  if (/date|日期/.test(normalized)) return "日期";
  return "";
}

export function parseUsageRows(value: unknown) {
  const rows: UsageRow[] = [];
  const seen = new Set<unknown>();
  const add = (label: string, raw: unknown) => {
    const text = String(raw).trim();
    if (!label || !text || rows.some((row) => row.label === label && row.value === text)) return;
    rows.push({ label, value: text });
  };

  const walk = (node: unknown, key = "") => {
    if (node == null || rows.length >= 12) return;
    if (typeof node === "object") {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (typeof node === "string") {
      const clean = node.trim();
      if ((clean.startsWith("{") || clean.startsWith("[")) && clean.length < 200000) {
        try {
          walk(JSON.parse(clean), key);
          return;
        } catch {
          // Plain text usage summaries are handled below.
        }
      }
      const label = usageLabel(key);
      if (label) {
        add(label, clean);
        return;
      }
      clean
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line && !/error executing response template|can't index Null/i.test(line))
        .forEach((line) => {
          const parts = line.split(/[:：]/, 2);
          const lineLabel = usageLabel(parts[0] ?? "");
          add(lineLabel || "用量信息", parts.length > 1 ? parts[1] : line);
        });
      return;
    }
    if (typeof node === "number" || typeof node === "boolean") {
      add(usageLabel(key), node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child) => walk(child, key));
      return;
    }
    if (typeof node === "object") {
      Object.entries(node as Record<string, unknown>).forEach(([childKey, child]) =>
        walk(child, childKey),
      );
    }
  };

  walk(value);
  return rows;
}

function readField(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" || typeof value === "number") return String(value).trim();
  }
  return "";
}

function marketplaceSlug(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140);
}

export function competitorSearchUrl(title: string, id: string, siteId: string) {
  const slug = marketplaceSlug(title) || id.toUpperCase();
  return `${listingHosts[siteId]}/${encodeURIComponent(slug)}`;
}

export function normalizeItemId(value: string, siteId: string) {
  const compact = value.toUpperCase().replace(/[\s_-]+/g, "");
  const complete = compact.match(/(ML[ABCM])(\d{6,12})/);
  if (complete) return `${complete[1]}${complete[2]}`;
  return /^\d{6,12}$/.test(compact) ? `${siteId}${compact}` : "";
}

export function itemIdFromUrl(value: string, siteId: string) {
  const match = value.toUpperCase().match(/ML[ABCM][-_]?\d{6,12}/);
  return normalizeItemId(match?.[0] ?? "", siteId);
}

export function validProductUrl(value: string) {
  if (!/^https?:\/\//i.test(value)) return "";
  try {
    const url = new URL(value);
    const isMarketplace = /mercadolibre|mercadolivre/i.test(url.hostname);
    const hasItemId = /ML[ABCM][-_]?\d{6,12}/i.test(url.pathname);
    return isMarketplace && hasItemId ? url.toString() : "";
  } catch {
    return "";
  }
}

export function validImageUrl(value: string) {
  if (!/^https?:\/\//i.test(value)) return "";
  try {
    const url = new URL(value.replace(/[),.;]+$/, ""));
    url.protocol = "https:";
    url.pathname = url.pathname.replace(/-I\.(avif|jpe?g|png|webp)$/i, "-O.$1");
    const isImageHost = /mlstatic\.com|mercadolibre|mercadolivre/i.test(url.hostname);
    const isImagePath = /\.(?:avif|jpe?g|png|webp)(?:$|\?)/i.test(`${url.pathname}${url.search}`);
    return isImageHost && isImagePath ? url.toString() : "";
  } catch {
    return "";
  }
}

export function extractImageUrls(value: unknown, maxItems = 12) {
  const images = new Set<string>();
  const seen = new Set<unknown>();
  // 遍历上限设为 maxItems 的 2 倍(去重前多收集一些,确保最终能凑够 maxItems)。
  const collectLimit = Math.max(20, maxItems * 2);
  const walk = (node: unknown) => {
    if (node == null || images.size >= collectLimit) return;
    if (typeof node === "object") {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (typeof node === "string") {
      const clean = node.trim();
      if ((clean.startsWith("{") || clean.startsWith("[")) && clean.length < 1000000) {
        try {
          walk(JSON.parse(clean));
          return;
        } catch {
          // Plain-text MCP responses are scanned for image URLs below.
        }
      }
      (clean.match(/https?:\/\/[^\s"'<>]+/g) ?? []).forEach((candidate) => {
        const image = validImageUrl(candidate);
        if (image) images.add(image);
      });
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 100).forEach(walk);
      return;
    }
    if (typeof node === "object") Object.values(node as Record<string, unknown>).forEach(walk);
  };

  walk(value);
  return [...images].slice(0, maxItems);
}

export function parseSalesValue(value: string) {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  const token = normalized.match(/\d[\d.,\s]*/)?.[0]?.trim();
  if (!token) return null;
  const compact = token.replace(/\s/g, "");
  const numericText = /^\d{1,3}(?:[.,]\d{3})+$/.test(compact)
    ? compact.replace(/[.,]/g, "")
    : compact.includes(",") && compact.includes(".")
      ? compact.lastIndexOf(",") > compact.lastIndexOf(".")
        ? compact.replace(/\./g, "").replace(",", ".")
        : compact.replace(/,/g, "")
      : compact.replace(",", ".");
  const numeric = Number(numericText);
  if (!Number.isFinite(numeric)) return null;
  const multiplier = /万/.test(normalized)
    ? 10000
    : /\bmil\b|k\b/.test(normalized)
      ? 1000
      : 1;
  return Math.round(numeric * multiplier);
}

function productUrlFromId(id: string, siteId: string, title = "") {
  const normalized = normalizeItemId(id, siteId);
  if (!normalized) return "";
  const formatted = normalized.replace(/^([A-Z]{3})(\d+)$/, "$1-$2");
  const slug = marketplaceSlug(title);
  return slug
    ? `${productHosts[siteId]}/${formatted}-${slug}-_JM`
    : competitorSearchUrl("", id, siteId);
}

function titleFromUrl(url: string) {
  try {
    const part = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
    return part.replace(/[-_]+/g, " ").trim() || "美客多竞品";
  } catch {
    return "美客多竞品";
  }
}

function readPlainTextField(block: string, label: string) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exact = block.match(new RegExp(`^${escaped}[：:]\\s*(.+)$`, "mi"))?.[1]?.trim();
  if (exact) return exact;
  return block.match(new RegExp(`${escaped}[：:]\\s*([^\\n]+)`, "i"))?.[1]?.trim() ?? "";
}

function localizeProductStatus(value: string) {
  const status: Record<string, string> = {
    active: "在售",
    paused: "暂停销售",
    closed: "已下架",
    under_review: "审核中",
  };
  return status[value.toLowerCase()] ?? value;
}

function productDetailsFromText(block: string) {
  const dimensions = [
    ["高", readPlainTextField(block, "商品高度")],
    ["宽", readPlainTextField(block, "商品宽度")],
    ["长", readPlainTextField(block, "商品长度")],
    ["重", readPlainTextField(block, "商品重量")],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `${label} ${value}`)
    .join(" · ");
  const listedAt = readPlainTextField(block, "上架时间").replace("T", " ");
  const status = localizeProductStatus(readPlainTextField(block, "商品状态"));

  return [
    { label: "商品状态", value: status },
    { label: "近 7 天销量", value: readPlainTextField(block, "7天销量") },
    { label: "近 30 天销量", value: readPlainTextField(block, "30天销量") },
    { label: "近 90 天销量", value: readPlainTextField(block, "90天销量") },
    { label: "近 30 天访问量", value: readPlainTextField(block, "30天访问量") },
    { label: "库存", value: readPlainTextField(block, "库存") },
    { label: "类目", value: readPlainTextField(block, "类目路径") },
    { label: "物流方式", value: readPlainTextField(block, "物流方式") },
    { label: "包邮", value: readPlainTextField(block, "包邮") },
    { label: "评分", value: readPlainTextField(block, "评分") },
    { label: "评价数", value: readPlainTextField(block, "评价数") },
    { label: "店铺名称", value: readPlainTextField(block, "店铺名称") },
    { label: "店铺类型", value: readPlainTextField(block, "店铺类型") },
    { label: "店铺等级", value: readPlainTextField(block, "店铺等级") },
    { label: "BSR 排名", value: readPlainTextField(block, "BSR排名") },
    { label: "健康分", value: readPlainTextField(block, "健康分") },
    { label: "上架时间", value: listedAt },
    { label: "规格", value: dimensions },
    { label: "变体数量", value: readPlainTextField(block, "变体数量") },
  ].filter((detail) => detail.value);
}

function parsePlainTextProducts(text: string, siteId: string) {
  if (!/--- 商品 \d+ ---/.test(text)) return [];

  return text
    .split(/--- 商品 \d+ ---/)
    .slice(1)
    .map((block): Competitor | null => {
      const title = readPlainTextField(block, "商品名称");
      const id = normalizeItemId(readPlainTextField(block, "商品ID"), siteId);
      const directUrl = validProductUrl(readPlainTextField(block, "商品链接"));
      const totalSales = readPlainTextField(block, "总销量");
      const sales7 = readPlainTextField(block, "7天销量");
      const sales30 = readPlainTextField(block, "30天销量");
      const salesTotal = parseSalesValue(totalSales);
      const sales7d = parseSalesValue(sales7);
      const sales30d = parseSalesValue(sales30);
      const use30d = sales30d !== null;
      const useTotal = !use30d && salesTotal !== null;
      const sold = use30d ? sales30 : useTotal ? totalSales : sales7;
      const salesValue = use30d ? sales30d : useTotal ? salesTotal : sales7d;
      const url = directUrl || productUrlFromId(id, siteId, title);
      if (!title || !url || salesValue === null) return null;

      return {
        id: id || `search:${marketplaceSlug(title)}`,
        title,
        url,
        searchUrl: competitorSearchUrl(title, id, siteId),
        price: readPlainTextField(block, "商品售价"),
        sold,
        salesValue,
        salesType: use30d ? "近 30 天" : useTotal ? "累计" : "近 7 天",
        salesTotal,
        sales7d,
        sales30d,
        matchType: "精确同款",
        linkType: directUrl ? "商品页" : "同款搜索",
        details: productDetailsFromText(block),
        images: [],
        imageLoading: false,
        imageError: "",
      };
    })
    .filter((product): product is Competitor => product !== null);
}

function productDetailsFromRecord(record: Record<string, unknown>) {
  const values = [
    { label: "商品状态", value: localizeProductStatus(readField(record, ["status", "itemStatus"])) },
    { label: "近 7 天销量", value: readField(record, ["sale7d", "sales7d", "sale7", "sales7"]) },
    { label: "近 30 天销量", value: readField(record, ["sale30d", "sales30d", "sale30", "sales30"]) },
    { label: "近 90 天销量", value: readField(record, ["sale90d", "sales90d", "sale90", "sales90"]) },
    { label: "库存", value: readField(record, ["stock", "inventory", "availableQuantity"]) },
    { label: "评分", value: readField(record, ["rating", "score", "star"]) },
    { label: "评价数", value: readField(record, ["reviewCount", "reviews", "commentCount"]) },
    { label: "店铺名称", value: readField(record, ["shopName", "storeName", "sellerName"]) },
  ];
  return values.filter((detail) => detail.value);
}

/** 从 MCP 返回中解析出按销量降序的前 10 个竞品。 */
export function parseCompetitors(value: unknown, siteId: string) {
  const results: Competitor[] = [];
  const seenNodes = new Set<unknown>();
  const seenLinks = new Set<string>();

  const add = (product: Competitor) => {
    if (!product.url || !product.sold || seenLinks.has(product.url) || results.length >= 60) return;
    seenLinks.add(product.url);
    results.push(product);
  };

  const walk = (node: unknown) => {
    if (node == null || results.length >= 60) return;
    if (typeof node === "object") {
      if (seenNodes.has(node)) return;
      seenNodes.add(node);
    }

    if (typeof node === "string") {
      const clean = node.trim();
      if ((clean.startsWith("{") || clean.startsWith("[")) && clean.length < 1000000) {
        try {
          walk(JSON.parse(clean));
          return;
        } catch {
          // Some MCP responses contain plain text around their links.
        }
      }
      const textProducts = parsePlainTextProducts(clean, siteId);
      if (textProducts.length) {
        textProducts.forEach(add);
        return;
      }
      const sold = clean.match(/(?:sold|sales|ventas|vendas|销量)[^\d]*(\d+(?:[.,]\d+)?\s*(?:万|mil|k)?)/i)?.[1] ?? "";
      const salesValue = parseSalesValue(sold);
      if (salesValue !== null) {
        const links = clean.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
        links
          .map((link) => link.replace(/[),.;]+$/, ""))
          .map(validProductUrl)
          .filter(Boolean)
          .slice(0, 1)
          .forEach((link) => {
            const id = itemIdFromUrl(link, siteId);
            add({
              id,
              title: titleFromUrl(link),
              url: link,
              searchUrl: competitorSearchUrl(titleFromUrl(link), id, siteId),
              price: "",
              sold,
              salesValue,
              salesType: "累计",
              salesTotal: salesValue,
              sales7d: null,
              sales30d: null,
              matchType: "精确同款",
              linkType: "商品页",
              details: [],
              images: [],
              imageLoading: false,
              imageError: "",
            });
          });
      }
      return;
    }

    if (Array.isArray(node)) {
      node.slice(0, 100).forEach(walk);
      return;
    }

    if (typeof node === "object") {
      const record = node as Record<string, unknown>;
      const title = readField(record, ["title", "itemTitle", "item_title", "itemName", "item_name", "name"]);
      const specificId = readField(record, ["itemId", "item_id", "itemCode", "item_code", "itemNo", "item_no"]);
      const genericId = readField(record, ["id"]);
      const directUrl = readField(record, ["itemUrl", "item_url", "permalink", "productUrl", "product_url", "url", "link"]);
      const id = normalizeItemId(
        specificId || (/ML[ABCM]/i.test(genericId) ? genericId : itemIdFromUrl(directUrl, siteId)),
        siteId,
      );
      const totalSales = readField(record, [
        "soldTotal",
        "sold_total",
        "soldQuantity",
        "sold_quantity",
        "totalSales",
        "total_sales",
        "salesTotal",
        "saleTotal",
        "hisVol",
        "historicalSales",
      ]);
      const sales30 = readField(record, [
        "sale30d",
        "sales30d",
        "sale30",
        "sales30",
        "sales30Vol",
        "sale30Vol",
        "sale30Days",
      ]);
      const sales7 = readField(record, [
        "sale7d",
        "sales7d",
        "sale7",
        "sales7",
        "sales7Vol",
        "sale7Vol",
        "sale7Days",
      ]);
      const salesTotal = parseSalesValue(totalSales);
      const sales7d = parseSalesValue(sales7);
      const sales30d = parseSalesValue(sales30);
      const use30d = sales30d !== null;
      const useTotal = !use30d && salesTotal !== null;
      const sold = use30d ? sales30 : useTotal ? totalSales : sales7;
      const salesValue = use30d ? sales30d : useTotal ? salesTotal : sales7d;
      const exactUrl = validProductUrl(directUrl) || productUrlFromId(id, siteId, title);
      const searchUrl = competitorSearchUrl(title, id, siteId);
      const url = exactUrl || (title ? searchUrl : "");

      if ((title || id) && url && salesValue !== null) {
        add({
          id: id || `search:${marketplaceSlug(title)}`,
          title: title || `竞品 ${id}`,
          url,
          searchUrl,
          price: readField(record, ["price", "priceVol", "currentPrice", "salePrice"]),
          sold,
          salesValue,
          salesType: use30d ? "近 30 天" : useTotal ? "累计" : "近 7 天",
          salesTotal,
          sales7d,
          sales30d,
          matchType: "精确同款",
          linkType: exactUrl ? "商品页" : "同款搜索",
          details: productDetailsFromRecord(record),
          images: [],
          imageLoading: false,
          imageError: "",
        });
      }

      Object.values(record).forEach(walk);
    }
  };

  walk(value);
  return results.sort(
    (a, b) =>
      (b.sales30d ?? b.salesTotal ?? b.sales7d ?? -1) -
      (a.sales30d ?? a.salesTotal ?? a.sales7d ?? -1),
  );
}

/** 去重并按单一销量口径排名；缺少所选口径的商品不会混入榜单。 */
export function rankCompetitors(
  items: Competitor[],
  metric: SalesMetric = "30d",
  limit = 10,
) {
  const unique = new Map<string, Competitor>();
  for (const item of items) {
    const key = item.id || item.url;
    const current = unique.get(key);
    if (!current || (current.matchType === "同类高销量" && item.matchType === "精确同款")) {
      unique.set(key, item);
    }
  }

  const rankedPool = [...unique.values()].filter((item) => salesMetricValue(item, metric) !== null);

  return rankedPool
    .map((item) => {
      const salesValue = salesMetricValue(item, metric);
      return {
        ...item,
        sold: String(salesValue ?? 0),
        salesValue: salesValue ?? 0,
        salesType: salesMetricLabel(metric),
      };
    })
    .sort((a, b) => {
      if (b.salesValue !== a.salesValue) return b.salesValue - a.salesValue;
      if (metric !== "total" && b.salesTotal !== a.salesTotal) {
        return (b.salesTotal ?? -1) - (a.salesTotal ?? -1);
      }
      return (b.sales30d ?? b.sales7d ?? -1) - (a.sales30d ?? a.sales7d ?? -1);
    })
    .slice(0, Math.max(0, limit));
}

/** 判断单个竞品标题/属性是否与关键词相关(用于过滤无关配件)。 */
export function isKeywordRelevant(item: Competitor, keyword: string) {
  const searchableText = [
    item.originalTitle || item.title,
    item.title,
    ...item.details.map((detail) => detail.value),
  ].join(" ");
  const normalizedText = searchableText
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const normalizedKeyword = keyword
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const ignored = new Set([
    "para",
    "com",
    "con",
    "de",
    "del",
    "da",
    "do",
    "la",
    "el",
    "los",
    "las",
    "un",
    "una",
    "y",
    "e",
  ]);
  const tokens = normalizedKeyword
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2 && !ignored.has(token));
  if (tokens.length) {
    const matches = tokens.filter((token) => normalizedText.includes(token)).length;
    const requiredMatches = tokens.length <= 3 ? tokens.length : Math.ceil(tokens.length * 0.75);
    return matches >= requiredMatches;
  }

  const chineseKeyword = normalizedKeyword.replace(/[^\u3400-\u9fff]/g, "");
  return chineseKeyword.length >= 2 && normalizedText.includes(chineseKeyword);
}

export function detailValue(item: Competitor, label: string) {
  return item.details.find((detail) => detail.label === label)?.value ?? "";
}

/** 应用不会改变销量排序口径的本地筛选条件。 */
export function filterCompetitors(
  items: Competitor[],
  metric: SalesMetric,
  minimumSales = 0,
  activeOnly = false,
) {
  return items.filter((item) => {
    const sales = salesMetricValue(item, metric);
    if (sales === null || sales < minimumSales) return false;
    if (!activeOnly) return true;
    return /^(?:在售|active)$/i.test(detailValue(item, "商品状态").trim());
  });
}

function parsePriceNumber(value: string) {
  const clean = value.replace(/\s/g, "").replace(/[^\d.,-]/g, "");
  if (!clean) return null;
  const normalized = clean.includes(",") && clean.includes(".")
    ? clean.lastIndexOf(",") > clean.lastIndexOf(".")
      ? clean.replace(/\./g, "").replace(",", ".")
      : clean.replace(/,/g, "")
    : clean.replace(/,/g, "");
  const number = Number.parseFloat(normalized);
  return Number.isFinite(number) ? number : null;
}

export function shorten(value: string, maxLength = 38) {
  const clean = value.trim();
  return clean.length > maxLength ? `${clean.slice(0, maxLength)}...` : clean;
}

/** 基于销量前十竞品计算设计分析的数据依据。 */
export function buildDesignBasis(items: Competitor[]): DesignBasis {
  const sample = items.slice(0, 10);
  const totalSales = sample.reduce((sum, item) => sum + item.salesValue, 0);
  const topThreeSales = sample.slice(0, 3).reduce((sum, item) => sum + item.salesValue, 0);
  const priced = sample
    .map((item) => ({ raw: item.price, value: parsePriceNumber(item.price) }))
    .filter((item): item is { raw: string; value: number } => Boolean(item.raw) && item.value !== null)
    .sort((a, b) => a.value - b.value);
  const priceRange = priced.length
    ? priced.length === 1
      ? priced[0].raw
      : `${priced[0].raw} - ${priced[priced.length - 1].raw}`
    : "接口未返回完整价格";
  const leader = sample[0];
  const commonCategory = sample.map((item) => detailValue(item, "类目")).find(Boolean) ?? "";
  const ratedCount = sample.filter((item) => detailValue(item, "评分")).length;
  const variantCount = sample.filter((item) => detailValue(item, "变体数量")).length;
  const mainImageCount = sample.filter((item) => item.images[0]).length;
  const topThreeShare = totalSales ? Math.round((topThreeSales / totalSales) * 100) : 0;
  const keyFindings = [
    leader
      ? `销量第 1 名“${shorten(leader.title)}”为 ${leader.salesValue.toLocaleString()} 件。`
      : "当前没有可用的销量冠军数据。",
    `前三名占本次样本总销量的 ${topThreeShare}%，设计重点会优先参考头部商品。`,
    commonCategory ? `竞品主要落在“${shorten(commonCategory)}”相关类目。` : "类目字段不完整，主要依据标题和销量判断。",
    `${mainImageCount}/${sample.length} 个竞品取得了可供视觉分析的主图。`,
    ratedCount ? `${ratedCount} 个竞品含评分数据，可用于信任图判断。` : "评分数据不足，不把评分作为主要设计结论。",
    variantCount ? `${variantCount} 个竞品含变体数据，可用于规格与包装图判断。` : "变体数据不足，规格图只采用可核实信息。",
  ];

  return {
    sampleSize: sample.length,
    totalSales,
    mainImageCount,
    priceRange,
    topThreeShare,
    salesLeader: leader?.title ?? "暂无",
    keyFindings,
  };
}

/** AI 不可用时的本地 10 张图设计方案兜底。 */
export function buildImagePlans(
  product: string,
  category: MarketCategory,
  competitors: Competitor[],
  basis: DesignBasis,
): ImagePlan[] {
  const name = product.trim() || category.name;
  const leader = competitors[0];
  const leaderName = leader ? shorten(leader.title, 30) : name;
  const leaderEvidence = leader
    ? `参考销量第 1 名“${leaderName}”（${leader.salesValue.toLocaleString()} 件）及其主图。`
    : "参考当前可用的竞品标题与商品属性。";
  const categoryEvidence = competitors.map((item) => detailValue(item, "类目")).find(Boolean);
  const dimensionEvidence = competitors.filter((item) => detailValue(item, "规格")).length;
  const variantEvidence = competitors.filter((item) => detailValue(item, "变体数量")).length;
  const ratingEvidence = competitors.filter((item) => detailValue(item, "评分")).length;

  return [
    {
      title: "第 1 张 · 销量冠军式白底封面",
      purpose: "用头部竞品验证过的产品识别方式获得点击。",
      design: `${name}采用销量冠军主图中最容易识别产品结构的角度，纯白背景，主体居中并占画面约 75%—85%，保留自然阴影。建议输出 1200 × 1200 px。`,
      copy: "不放文字、边框、Logo、水印、赠品角标或夸张特效。",
      evidence: leaderEvidence,
    },
    {
      title: "第 2 张 · 头部款式与结构",
      purpose: "先回答前十竞品中最常见的外观和结构问题。",
      design: "参考销量前 3 名的主图取景，用正面、侧面和结构展开 3 个角度说明产品形态；主视图最大，辅助角度保持同一比例。",
      copy: "只保留必要的角度标签，视觉重点仍是产品本身。",
      evidence: `前三名占样本总销量 ${basis.topThreeShare}%，优先参考其标题、属性和可用主图。`,
    },
    {
      title: "第 3 张 · 头部高频核心卖点",
      purpose: "把前十商品共同强调、且头部销量更高的卖点放到第一张信息图。",
      design: `对照销量前 10 的标题与属性，选择${name}出现频率最高且可由实物证明的功能点；使用大产品图加 1 个局部放大框。`,
      copy: "当地语言短标题控制在 3—6 个词，最多补充 2 条短说明。",
      evidence: `综合 ${basis.sampleSize} 个竞品并按销量加权，销量第 1-3 名权重最高。`,
    },
    {
      title: "第 4 张 · 头部竞品使用场景",
      purpose: "复用高销量商品集中覆盖的真实使用需求。",
      design: `把产品放入最常见的${category.name}使用场景，人物只做辅助，产品保持清晰且不被手部或道具遮挡。`,
      copy: "用一句结果导向文案描述使用后获得的便利。",
      evidence: categoryEvidence
        ? `依据前十商品的类目字段“${shorten(categoryEvidence)}”与标题场景词。`
        : "类目字段不足，依据前十标题中的使用对象和场景描述。",
    },
    {
      title: "第 5 张 · 尺寸规格",
      purpose: "减少尺寸不合适导致的咨询和退货。",
      design: "产品正视图配横、竖、深度尺寸线；旁边放一个常见物体作比例参考，单位使用目标国家常用制式。",
      copy: "尺寸数字必须与实物一致，变体尺寸分开列，不堆成长表格。",
      evidence: `前十中有 ${dimensionEvidence} 个商品返回规格字段；只采用你自己的实测尺寸，不照抄竞品。`,
    },
    {
      title: "第 6 张 · 材质与关键细节",
      purpose: "用竞品卖点中的可视证据建立质感和耐用性信任。",
      design: "把前十标题或属性中反复出现的结构、材质或连接方式做 2—3 个微距特写，使用柔和侧光表现真实表面。",
      copy: "标注真实材质名称与可验证特性，避免“顶级”“永久”等空泛词。",
      evidence: `参考销量前十的标题与属性，重点校验销量冠军“${leaderName}”强调的结构表达。`,
    },
    {
      title: "第 7 张 · 安装或使用步骤",
      purpose: "回应前十竞品属性中涉及的安装和使用门槛。",
      design: "按从左到右的 1、2、3 步骤排版，每一步只放一个动作；若头部商品强调免工具、可折叠或可移动，需要把该步骤拍清楚。",
      copy: "每一步使用一个动词短句；需要工具时在第一步明确展示。",
      evidence: `从 ${basis.sampleSize} 个竞品的标题、规格和物流属性判断使用复杂度，不添加接口未返回的功能。`,
    },
    {
      title: "第 8 张 · 痛点前后对比",
      purpose: "把高销量商品共同解决的问题转成直观结果。",
      design: "左侧展示使用前的痛点，右侧展示使用后的结果；相同角度、距离和光线，产品真实出现在结果画面中。",
      copy: "用“使用前 / 使用后”或当地语言对应词，不做无法证明的数据对比。",
      evidence: `依据头部竞品标题中反复强调的使用结果，并优先参考前三名 ${basis.topThreeShare}% 的销量权重。`,
    },
    {
      title: "第 9 张 · 规格变体与包装清单",
      purpose: "说明前十市场中买家常比较的规格，并准确交代收货内容。",
      design: "主产品和配件俯拍平铺并逐项编号；颜色、尺寸或套装变体在下方同一比例展示，避免把场景道具误作赠品。",
      copy: "写明数量、型号和是否包含安装件，所有信息以你的实际 SKU 为准。",
      evidence: `前十中有 ${variantEvidence} 个商品返回变体数量，价格样本区间为 ${basis.priceRange}。`,
    },
    {
      title: "第 10 张 · 购买信任收尾",
      purpose: "用前十商品的信任信息补齐决策。",
      design: `用整洁场景再次呈现${name}，总结前面已证明的 3 个优势；有真实评分、评价、包邮或售后信息时，用克制的信息层级展示。`,
      copy: "不放站外联系方式；只写真实保修、适用范围、物流或包装承诺。",
      evidence: ratingEvidence
        ? `前十中有 ${ratingEvidence} 个商品返回评分数据，可参考其信任表达方式，但数字必须使用你自己的数据。`
        : "评分样本不足，因此只使用可核实的规格、包装和售后信息。",
    },
  ];
}
