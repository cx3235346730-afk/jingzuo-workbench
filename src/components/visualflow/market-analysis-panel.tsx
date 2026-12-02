"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { ArrowLeft, LayoutDashboard, LoaderCircle } from "lucide-react";
import { useQyhMotion } from "@/components/use-qyh-motion";
import {
  MarketResearchModules,
  type MarketResearchModule,
} from "@/components/visualflow/market-research-modules";
import {
  type Competitor,
  type DesignAnalysis,
  type ImagePlan,
  type MarketCategory,
  type RpcResult,
  type SalesMetric,
  type SiteId,
  type UsageRow,
  buildDesignBasis,
  buildImagePlans,
  buildMarketSearchTerms,
  explainMcpFailure,
  extractImageUrls,
  filterCompetitors,
  getErrorText,
  hasChinese,
  isKeywordRelevant,
  isToolError,
  parseCompetitors,
  parseUsageRows,
  polishChinese,
  rankCompetitors,
  salesMetricLabel,
  salesMetricOptions,
  salesMetricSortKey,
  selectMarketSearchTerm,
  sites,
  stringify,
} from "@/lib/visualflow/market-analysis";
import { localizeKeyword } from "@/lib/visualflow/market-analysis";

type MarketAnalysisPanelProps = {
  /** 返回首页的回调。 */
  onBack: () => void;
};

type MarketWorkspaceModule = "search" | MarketResearchModule;

const marketResearchModuleIds: MarketResearchModule[] = [
  "product",
  "category",
  "keyword",
  "reviews",
  "brief",
  "history",
  "usage",
];

type MarketSearchCriteria = {
  query: string;
  searchMode: Competitor["matchType"];
  salesMetric: SalesMetric;
  minimumSales: number;
  activeOnly: boolean;
  siteId: SiteId;
};

const marketWorkspaceModules: Array<{ id: MarketWorkspaceModule; label: string }> = [
  { id: "search", label: "市场搜索" },
  { id: "product", label: "商品分析" },
  { id: "category", label: "类目分析" },
  { id: "keyword", label: "关键词分析" },
  { id: "reviews", label: "评论痛点" },
  { id: "brief", label: "视觉 Brief" },
  { id: "history", label: "查询历史" },
  { id: "usage", label: "套餐用量" },
];

/**
 * 市场视觉分析面板 —— 嵌入首页工作台的原生版本。
 *
 * 与 `market-analysis-workspace.tsx` 共享同一份业务逻辑(`@/lib/visualflow/market-analysis`)
 * 和同一套 API 路由,但采用网站主品牌的浅/深双模式主题,
 * 并且走服务器统一配置的 XPRPC 密钥(访客无需自行填写)。
 */
export function MarketAnalysisPanel({ onBack }: MarketAnalysisPanelProps) {
  useQyhMotion();
  const [activeModule, setActiveModule] = useState<MarketWorkspaceModule>("search");
  const [visitedModules, setVisitedModules] = useState<Set<MarketResearchModule>>(
    () => new Set(),
  );
  // CSS follows the root theme from the first paint, independently of hydration.
  const theme = {
    main: "bg-background text-foreground",
    card: "border-border bg-card text-card-foreground",
    cardFlat: "border-border bg-card text-card-foreground",
    subtle: "text-muted-foreground",
    subtleStrong: "text-foreground/80",
    hover: "hover:bg-accent",
    input: "border-border bg-input text-foreground placeholder:text-muted-foreground",
    inputButton: "border-border hover:bg-accent",
    primaryButton: "bg-primary text-primary-foreground",
    accentText: "text-[#0a7ad6] dark:text-[#7dd3fc]",
    gradientText: "qyh-gradient-text",
    rankBadge: "bg-muted text-foreground",
    medalGold: "border-amber-500/25 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/12 dark:text-amber-300",
    medalSilver: "border-slate-400/25 bg-slate-50 text-slate-600 dark:border-slate-300/25 dark:bg-slate-200/10 dark:text-slate-200",
    medalBronze: "border-orange-600/25 bg-orange-50 text-orange-700 dark:border-orange-700/30 dark:bg-orange-800/12 dark:text-orange-300",
    tag: "border-border bg-muted text-[#0a8a72] hover:bg-accent dark:text-[#9be7d8]",
    divider: "border-border",
    warnCard: "border-border bg-muted",
    warnText: "text-[#9a6a00] dark:text-[#ffd27a]",
    matchExact: "border-emerald-500/25 bg-emerald-50 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300",
    matchSimilar: "border-amber-500/25 bg-amber-50 text-amber-700 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-300",
  };

  const [query, setQuery] = useState("厨房收纳架");
  const [searchMode, setSearchMode] = useState<Competitor["matchType"]>("精确同款");
  const [salesMetric, setSalesMetric] = useState<SalesMetric>("total");
  const [minimumSales, setMinimumSales] = useState(0);
  const [activeOnly, setActiveOnly] = useState(true);
  const [siteId, setSiteId] = useState<SiteId>("MLM");
  const [rawResult, setRawResult] = useState<unknown>(null);
  const [status, setStatus] = useState("输入产品名,点击搜索即可。");
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<MarketCategory | null>(null);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [competitorStatus, setCompetitorStatus] = useState("");
  const [usageRows, setUsageRows] = useState<UsageRow[]>([]);
  const [usageStatus, setUsageStatus] = useState("点击按钮可查看当前套餐剩余额度。");
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [expandedCompetitorId, setExpandedCompetitorId] = useState<string | null>(null);
  const [designAnalysis, setDesignAnalysis] = useState<DesignAnalysis | null>(null);
  const [designStatus, setDesignStatus] = useState("查询竞品后自动分析设计方向。");
  const analysisRequestRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);

  const errorText = rawResult && isToolError(rawResult) ? explainMcpFailure(rawResult) : getErrorText(rawResult);
  const hasSearchError = Boolean(rawResult && isToolError(rawResult) && !competitors.length);
  const imagePlans = designAnalysis?.plans ?? [];
  const selectedSalesLabel = salesMetricLabel(salesMetric);

  /** MCP 调用 —— 不传 apiKey,走服务器统一配置。 */
  async function requestMcp(method: string, params: Record<string, unknown>) {
    const response = await fetch("/api/market-mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: stringify({ method, params }),
    });
    return (await response.json()) as RpcResult;
  }

  async function translateKeyword(text: string, selectedSiteId = siteId) {
    const localized = localizeKeyword(text, selectedSiteId);
    if (localized.keyword !== text.trim()) {
      return { keyword: localized.keyword, note: localized.note };
    }

    const response = await fetch("/api/market-translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: stringify({ text, siteId: selectedSiteId }),
    });
    const data = (await response.json()) as { ok?: boolean; translated?: string; error?: string };
    if (data.ok && data.translated) {
      return { keyword: data.translated, note: `已自动翻译:${data.translated}` };
    }
    return { keyword: text.trim(), note: data.error ?? "自动翻译失败,可手动修改搜索词。" };
  }

  async function translateTextsToChinese(texts: string[]) {
    const unique = [...new Set(texts.map((text) => text.trim()).filter((text) => text && !hasChinese(text)))];
    if (!unique.length) return new Map<string, string>();

    try {
      const response = await fetch("/api/market-translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: stringify({ texts: unique, target: "zh-CN" }),
      });
      const data = (await response.json()) as { ok?: boolean; translations?: string[] };
      if (!data.ok || !Array.isArray(data.translations)) return new Map<string, string>();
      return new Map(
        unique.map((text, index) => [text, polishChinese(data.translations?.[index] || text)]),
      );
    } catch {
      return new Map<string, string>();
    }
  }

  async function translateCompetitorTitles(items: Competitor[]) {
    const translations = await translateTextsToChinese(items.map((item) => item.title));
    return items.map((item) => {
      const translated = translations.get(item.title) || item.title;
      return translated !== item.title ? { ...item, title: translated, originalTitle: item.title } : item;
    });
  }

  async function fetchCompetitorImages(item: Competitor, selectedSiteId = siteId) {
    if (!/^ML[ABCM]\d{6,12}$/i.test(item.id)) {
      return {
        images: [] as string[],
        error: "当前商品缺少有效编号,无法加载图片。",
        info: null as RpcResult | null,
      };
    }

    try {
      const info = await requestMcp("tools/call", {
        name: "itemInfo",
        arguments: { siteId: selectedSiteId, itemId: item.id },
      });
      const images = extractImageUrls(info.data);
      const error = isToolError(info)
        ? getErrorText(info) || "XPRPC 商品详情接口返回错误。"
        : images.length
          ? ""
          : "商品详情接口暂时没有返回可用图片。";
      return { images, error, info };
    } catch (error) {
      return {
        images: [] as string[],
        error: error instanceof Error ? error.message : "图片加载失败。",
        info: null as RpcResult | null,
      };
    }
  }

  async function preloadCompetitorImages(
    items: Competitor[],
    requestId: number,
    selectedSiteId: SiteId,
  ) {
    let enrichedItems = items;
    for (let index = 0; index < items.length; index += 3) {
      const batch = items.slice(index, index + 3);
      const loaded = await Promise.all(
        batch.map(async (item) => ({
          itemId: item.id,
          ...(await fetchCompetitorImages(item, selectedSiteId)),
        })),
      );
      if (requestId !== analysisRequestRef.current) return enrichedItems;
      enrichedItems = enrichedItems.map((candidate) => {
        const result = loaded.find((entry) => entry.itemId === candidate.id);
        return result
          ? { ...candidate, images: result.images, imageLoading: false, imageError: result.error }
          : candidate;
      });
      setCompetitors(enrichedItems);
    }
    return enrichedItems;
  }

  async function generateDesignAnalysis(
    items: Competitor[],
    category: MarketCategory,
    marketKeyword: string,
    requestId: number,
    criteria: MarketSearchCriteria,
  ) {
    if (requestId !== analysisRequestRef.current) return;
    const basis = buildDesignBasis(items);
    const criteriaSalesLabel = salesMetricLabel(criteria.salesMetric);
    const criteriaSite = sites.find((site) => site.id === criteria.siteId) ?? sites[0];
    const fallback = (): DesignAnalysis => ({
      source: "本地数据分析",
      summary: `已按${criteriaSalesLabel}销量分析 ${basis.sampleSize} 个精确同款与同类目头部商品；同类目商品仅用于判断市场视觉趋势，不会冒充完全同款。`,
      basis,
      plans: buildImagePlans(criteria.query, category, items, basis),
    });
    setDesignStatus(`正在分析销量前 ${basis.sampleSize} 的数据和 ${basis.mainImageCount} 张主图...`);
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    try {
      const response = await fetch("/api/market-design-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: stringify({
          product: criteria.query,
          market: criteriaSite.label,
          translatedKeyword: marketKeyword,
          competitors: items.slice(0, 10).map((item, index) => ({
            rank: index + 1,
            title: item.title,
            originalTitle: item.originalTitle,
            salesValue: item.salesValue,
            salesType: item.salesType,
            matchType: item.matchType,
            price: item.price,
            details: item.details,
            mainImage: item.images[0] ?? "",
          })),
        }),
        signal: controller.signal,
      });
      const data = (await response.json()) as {
        ok?: boolean;
        source?: "OpenAI";
        summary?: string;
        keyFindings?: string[];
        plans?: ImagePlan[];
        error?: string;
      };
      if (!response.ok || !data.ok || data.plans?.length !== 10) {
        throw new Error(data.error || "AI 返回的设计建议不完整。");
      }
      if (requestId !== analysisRequestRef.current) return;

      setDesignAnalysis({
        source: "OpenAI",
        summary: data.summary || "已完成销量前十竞品的视觉和商品信息分析。",
        basis: {
          ...basis,
          keyFindings: data.keyFindings?.length ? data.keyFindings : basis.keyFindings,
        },
        plans: data.plans,
      });
      setDesignStatus("已根据销量前十商品完成 AI 视觉分析。");
    } catch (error) {
      if (controller.signal.aborted || requestId !== analysisRequestRef.current) return;
      setDesignAnalysis(fallback());
      const message = error instanceof Error ? error.message : "AI 分析暂不可用";
      setDesignStatus(`${message} 已自动使用销量数据分析方案。`);
    } finally {
      if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
    }
  }

  async function handleCompetitorToggle(item: Competitor) {
    if (expandedCompetitorId === item.id) {
      setExpandedCompetitorId(null);
      return;
    }

    setExpandedCompetitorId(item.id);
    if (item.images.length || item.imageError || item.imageLoading) return;
    setCompetitors((current) =>
      current.map((candidate) =>
        candidate.id === item.id ? { ...candidate, imageLoading: true, imageError: "" } : candidate,
      ),
    );
    const loaded = await fetchCompetitorImages(item);
    setCompetitors((current) =>
      current.map((candidate) =>
        candidate.id === item.id
          ? { ...candidate, images: loaded.images, imageLoading: false, imageError: loaded.error }
          : candidate,
      ),
    );
  }

  async function handleUsageCheck() {
    setLoadingUsage(true);
    setUsageRows([]);
    setUsageStatus("正在查询套餐用量...");

    try {
      const usage = await requestMcp("tools/call", { name: "myUsage", arguments: {} });
      if (isToolError(usage)) {
        setUsageStatus(explainMcpFailure({ usageCheck: usage }, "usage"));
        return;
      }
      const rows = parseUsageRows(usage.data);
      setUsageRows(rows);
      setUsageStatus(rows.length ? "用量查询成功。" : "接口没有返回可识别的套餐用量信息。");
    } catch (error) {
      setUsageStatus(error instanceof Error ? error.message : "用量查询失败。");
    } finally {
      setLoadingUsage(false);
    }
  }

  function getSearchCriteria(
    overrides: Partial<MarketSearchCriteria> = {},
  ): MarketSearchCriteria {
    return {
      query,
      searchMode,
      salesMetric,
      minimumSales,
      activeOnly,
      siteId,
      ...overrides,
    };
  }

  async function runSearch(overrides: Partial<MarketSearchCriteria> = {}) {
    const criteria = getSearchCriteria(overrides);
    const userInput = criteria.query.trim();
    if (!userInput) {
      setStatus("请输入产品名。");
      return;
    }
    const searchRequestId = ++analysisRequestRef.current;
    analysisAbortRef.current?.abort();

    setLoading(true);
    setStatus(`正在搜索${criteria.searchMode}商品...`);
    setCompetitors([]);
    setDesignAnalysis(null);
    setDesignStatus("正在等待销量前十竞品数据...");
    setExpandedCompetitorId(null);
    setCompetitorStatus("正在获取相关商品...");

    try {
      // 翻译在后端静默完成:内置词典优先,未命中调 /api/market-translate。
      // 整个过程不向前端暴露,用户只看到最终结果。
      const { keyword } = hasChinese(userInput)
        ? await translateKeyword(userInput, criteria.siteId)
        : { keyword: userInput };

      const searchTerms = buildMarketSearchTerms(userInput, keyword, criteria.siteId);
      const selectedTerm = selectMarketSearchTerm(searchTerms, criteria.searchMode);

      const first = await requestMcp("tools/call", {
        name: "itemSearch",
        arguments: {
          siteId: criteria.siteId,
          title: selectedTerm.keyword,
          pageNo: 1,
          pageSize: 50,
          sortKey: salesMetricSortKey(criteria.salesMetric),
          sortOrder: "desc",
        },
      });
      const attempts: RpcResult[] = [first];
      const candidates = parseCompetitors(first.data, criteria.siteId)
        .filter((item) => isKeywordRelevant(item, selectedTerm.keyword))
        .map((item) => ({
          ...item,
          matchType: criteria.searchMode,
          sourceKeyword: selectedTerm.keyword,
        }));
      const eligibleCandidates = filterCompetitors(
        candidates,
        criteria.salesMetric,
        criteria.minimumSales,
        criteria.activeOnly,
      );
      let found = rankCompetitors(eligibleCandidates, criteria.salesMetric, 10);

      if (found.length) {
        setCompetitorStatus("竞品已找到,正在翻译标题...");
        found = await translateCompetitorTitles(found);
      }

      const keywordContext: MarketCategory = {
        id: "KEYWORD_SEARCH",
        name: userInput,
        domainName: selectedTerm.keyword,
        path: [],
        totalItems: null,
        maxPictures: 10,
        maxTitleLength: null,
        currencies: [],
      };
      if (searchRequestId !== analysisRequestRef.current) return;
      setSelectedCategory(keywordContext);
      const visibleCompetitors = found.map((item) => ({
        ...item,
        imageLoading: /^ML[ABCM]\d{6,12}$/i.test(item.id),
      }));
      setCompetitors(visibleCompetitors);
      const diagnosticData = {
        keyword: selectedTerm.keyword,
        searchMode: criteria.searchMode,
        searchTerms,
        filters: {
          salesMetric: criteria.salesMetric,
          minimumSales: criteria.minimumSales,
          activeOnly: criteria.activeOnly,
        },
        itemSearchAttempts: attempts,
      };
      const criteriaSalesLabel = salesMetricLabel(criteria.salesMetric);
      setRawResult(diagnosticData);
      setCompetitorStatus(
        found.length
          ? `已找到 ${found.length} 条${criteria.searchMode}商品，按${criteriaSalesLabel}销量排序。`
          : candidates.length
            ? `找到 ${candidates.length} 条相关商品，但没有商品满足当前销量和在售条件。`
            : explainMcpFailure(diagnosticData),
      );
      setStatus(found.length ? "查询完成。" : "没有找到符合条件的销量竞品。");
      if (visibleCompetitors.length) {
        setDesignStatus("正在加载销量前十主图,完成后自动分析...");
        void preloadCompetitorImages(
          visibleCompetitors,
          searchRequestId,
          criteria.siteId,
        ).then((enrichedItems) =>
          generateDesignAnalysis(
            enrichedItems,
            keywordContext,
            selectedTerm.keyword,
            searchRequestId,
            criteria,
          ),
        );
      } else {
        setDesignStatus("没有可用于设计分析的销量竞品。");
      }
    } catch (error) {
      if (searchRequestId !== analysisRequestRef.current) return;
      const message = error instanceof Error ? error.message : "查询失败";
      setStatus(message);
      setCompetitorStatus(message);
      setRawResult({ error: message });
    } finally {
      if (searchRequestId === analysisRequestRef.current) setLoading(false);
    }
  }

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    await runSearch();
  }

  function handleQueryChange(value: string) {
    analysisRequestRef.current += 1;
    analysisAbortRef.current?.abort();
    setQuery(value);
    setLoading(false);
    setRawResult(null);
    setSelectedCategory(null);
    setCompetitors([]);
    setDesignAnalysis(null);
    setDesignStatus("查询竞品后自动分析设计方向。");
    setCompetitorStatus("");
    setStatus("输入完成后,点击查询。");
  }

  function handleSearchModeChange(mode: Competitor["matchType"]) {
    if (mode === searchMode) return;
    setSearchMode(mode);
    void runSearch({ searchMode: mode });
  }

  function handleSiteChange(value: SiteId) {
    if (value === siteId) return;
    setSiteId(value);
    void runSearch({ siteId: value });
  }

  function handleSalesMetricChange(metric: SalesMetric) {
    if (metric === salesMetric) return;
    setSalesMetric(metric);
    void runSearch({ salesMetric: metric });
  }

  function handleMinimumSalesChange(value: number) {
    if (value === minimumSales) return;
    setMinimumSales(value);
    void runSearch({ minimumSales: value });
  }

  function handleActiveOnlyChange(value: boolean) {
    if (value === activeOnly) return;
    setActiveOnly(value);
    void runSearch({ activeOnly: value });
  }

  function handleModuleChange(module: MarketWorkspaceModule) {
    setActiveModule(module);
    if (module === "search") return;
    setVisitedModules((current) => {
      if (current.has(module)) return current;
      const next = new Set(current);
      next.add(module);
      return next;
    });
  }

  return (
    <main className={`qyh-motion-root relative flex min-h-[100dvh] flex-col transition-colors duration-300 ${theme.main}`}>
      {/* 顶栏:毛玻璃 + 品牌 logo */}
      <header className="qyh-glass-header sticky top-0 z-30 flex h-16 items-center gap-3 px-4 md:px-8">
        <button
          type="button"
          onClick={onBack}
          className={`flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition ${theme.hover}`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">返回首页</span>
        </button>
        <span className={`h-5 w-px border-l ${theme.divider}`} />
        <span className="flex items-center gap-2 text-sm font-bold">
          <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-muted">
            <LayoutDashboard className="h-4 w-4" />
          </span>
          市场洞察
        </span>
      </header>

      {/* Hero:渐变光斑背景 + 大标题 */}
      <section className="qyh-market-intro relative overflow-hidden px-4 pb-10 pt-12 md:px-8 md:pb-14 md:pt-16">
        {/* 装饰性渐变光斑(对齐首页品牌色:青/蓝/紫) */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-32 -top-24 h-72 w-72 rounded-full bg-[#a8f5ff]/40 blur-[90px] dark:bg-[#62a8ff]/18" />
          <div className="absolute -right-24 top-0 h-80 w-80 rounded-full bg-[#a588ff]/30 blur-[100px] dark:bg-[#a588ff]/16" />
        </div>
        <div className="relative mx-auto max-w-5xl text-center">
          <p className={`mb-4 text-sm font-semibold ${theme.subtle}`}>Mercado Libre · 拉美电商</p>
          <h1 className="text-balance text-4xl font-semibold leading-tight md:text-6xl">
            一键看懂<span className="qyh-gradient-text">销量前 10</span>
            <br className="hidden sm:block" />竞品与展示图策略
          </h1>
          <p className={`mx-auto mt-5 max-w-2xl text-balance text-base leading-7 md:text-lg ${theme.subtle}`}>
            输入中文产品名,自动获取相关商品的销量榜单、主图素材,并基于真实数据生成 10 张展示图设计方案。
          </p>
        </div>
      </section>

      <nav
        aria-label="市场洞察功能"
        className="sticky top-16 z-20 border-y border-border bg-background/90 px-4 backdrop-blur-md md:px-8"
      >
        <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto py-2">
          <Link href="/?view=chuhaijiang&workspace=1" className="shrink-0 self-center rounded-lg px-4 py-2 text-sm font-semibold hover:bg-muted">TikTok Shop · 出海匠</Link>
          {marketWorkspaceModules.map((item) => {
            const selected = activeModule === item.id;
            return (
              <button
                aria-current={selected ? "page" : undefined}
                className={`h-9 shrink-0 rounded-lg px-3 text-sm font-medium transition ${
                  selected ? theme.primaryButton : `${theme.subtle} ${theme.hover}`
                }`}
                key={item.id}
                onClick={() => handleModuleChange(item.id)}
                type="button"
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {activeModule === "search" ? (
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-8 md:py-10">
        {/* 查询表单:卡片化 + 分组 */}
        <form className={`rounded-[8px] border p-5 md:p-7 ${theme.card}`} onSubmit={handleSearch}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <input
              className={`min-w-0 flex-1 rounded-[8px] border px-4 py-3 text-base outline-none transition focus:border-[#62a8ff] dark:focus:border-[#7dd3fc] ${theme.input}`}
              value={query}
              placeholder="输入产品名,例如:厨房收纳架"
              onChange={(event) => handleQueryChange(event.target.value)}
            />
            <select
              aria-label="站点"
              className={`h-12 rounded-[8px] border px-3 text-sm font-semibold outline-none transition focus:border-[#62a8ff] sm:w-40 dark:focus:border-[#7dd3fc] ${theme.input}`}
              disabled={loading}
              onChange={(event) => handleSiteChange(event.target.value as SiteId)}
              value={siteId}
            >
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.label} · {site.id}
                </option>
              ))}
            </select>
            <button
              className={`inline-flex items-center justify-center gap-2 rounded-[8px] px-7 text-sm font-semibold transition hover:brightness-110 disabled:opacity-50 ${theme.primaryButton}`}
              disabled={loading}
              type="submit"
            >
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
              {loading ? "搜索中..." : "搜索"}
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div
              aria-label="竞品搜索模式"
              className={`grid w-full grid-cols-2 rounded-[8px] border p-1 sm:w-auto ${theme.input}`}
              role="group"
            >
              {(["精确同款", "同类高销量"] as const).map((mode) => {
                const selected = searchMode === mode;
                return (
                  <button
                    aria-pressed={selected}
                    className={`h-9 min-w-28 rounded-[6px] px-4 text-xs font-semibold transition ${
                      selected
                        ? theme.primaryButton
                        : `${theme.subtle} ${theme.hover}`
                    }`}
                    disabled={loading}
                    key={mode}
                    onClick={() => handleSearchModeChange(mode)}
                    type="button"
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
            <p className={`text-xs leading-5 ${theme.subtle}`}>
              {searchMode === "精确同款"
                ? "严格匹配产品特征，适合查同款；小众商品销量可能较低。"
                : "使用同类目搜索词查看近期销量头部，适合判断市场和视觉趋势。"}
            </p>
          </div>

          <div className={`mt-4 flex flex-col gap-3 border-t pt-4 ${theme.divider}`}>
            <div className="flex flex-wrap items-end gap-3">
              <fieldset>
                <legend className={`mb-1.5 text-xs font-medium ${theme.subtle}`}>销量周期</legend>
                <div
                  aria-label="销量统计周期"
                  className={`grid grid-cols-3 rounded-[8px] border p-1 ${theme.input}`}
                >
                  {salesMetricOptions.map((option) => {
                    const selected = salesMetric === option.value;
                    return (
                      <button
                        aria-pressed={selected}
                        className={`h-9 min-w-20 rounded-[6px] px-3 text-xs font-semibold transition ${
                          selected
                            ? theme.primaryButton
                            : `${theme.subtle} ${theme.hover}`
                        }`}
                        disabled={loading}
                        key={option.value}
                        onClick={() => handleSalesMetricChange(option.value)}
                        type="button"
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <label className="block">
                <span className={`mb-1.5 block text-xs font-medium ${theme.subtle}`}>最低销量</span>
                <select
                  aria-label="最低销量"
                  className={`h-11 rounded-[8px] border px-3 text-sm outline-none transition focus:border-[#62a8ff] dark:focus:border-[#7dd3fc] ${theme.input}`}
                  disabled={loading}
                  onChange={(event) => handleMinimumSalesChange(Number(event.target.value))}
                  value={minimumSales}
                >
                  {[0, 10, 50, 100, 500, 1000].map((value) => (
                    <option key={value} value={value}>
                      {value ? `${value} 件以上` : "不限"}
                    </option>
                  ))}
                </select>
              </label>

              <label
                className={`flex h-11 cursor-pointer items-center gap-2 rounded-[8px] border px-3 text-sm font-medium transition hover:border-[#62a8ff]/40 dark:hover:border-[#7dd3fc]/40 ${theme.input}`}
              >
                <input
                  checked={activeOnly}
                  className="h-4 w-4 accent-[#62a8ff] dark:accent-[#7dd3fc]"
                  disabled={loading}
                  onChange={(event) => handleActiveOnlyChange(event.target.checked)}
                  type="checkbox"
                />
                仅看在售
              </label>
            </div>
          </div>

          {status ? (
            <p className={`mt-4 text-xs ${theme.subtle}`}>{status}</p>
          ) : null}
        </form>

        {/* 套餐用量 */}
        <section className={`mt-5 rounded-[8px] border p-4 md:p-5 ${theme.cardFlat}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">MCP 套餐用量</h2>
              <p className={`mt-1 text-xs ${theme.subtle}`}>{usageStatus}</p>
            </div>
            <button
              className={`inline-flex h-9 items-center gap-2 rounded-[8px] border px-4 text-xs font-semibold transition disabled:opacity-50 ${theme.inputButton}`}
              disabled={loadingUsage}
              onClick={handleUsageCheck}
              type="button"
            >
              {loadingUsage ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
              {loadingUsage ? "查询中..." : "查看套餐用量"}
            </button>
          </div>

          {usageRows.length ? (
            <dl className={`mt-4 grid gap-px overflow-hidden rounded-[8px] border ${theme.divider} sm:grid-cols-2 lg:grid-cols-4`}>
              {usageRows.map((row, index) => (
                <div className={`p-3 ${theme.cardFlat}`} key={`${row.label}-${row.value}-${index}`}>
                  <dt className={`text-xs ${theme.subtle}`}>{row.label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </section>

        {hasSearchError ? (
          <section className={`mt-4 rounded-[8px] border p-4 text-sm leading-6 ${theme.warnCard}`}>
            <strong className="block">这次没有查到可用结果</strong>
            <span className={theme.warnText}>{errorText || "查询服务暂时没有返回数据,请稍后再试。"}</span>
          </section>
        ) : null}

        {/* 销量榜 */}
        {selectedCategory ? (
          <>
            <section className="mt-12">
              <div className="qyh-reveal">
                <p className={`mb-3 text-sm font-semibold ${theme.subtle}`}>关键词销量榜</p>
                <h2 className="text-balance text-3xl font-semibold leading-tight md:text-4xl">
                  {selectedSalesLabel}销量<span className="qyh-gradient-text">前 10</span>竞品
                </h2>
                <p className={`mt-4 max-w-2xl text-sm leading-6 ${theme.subtle}`}>
                  关键词:{query} · 市场匹配词:{selectedCategory.domainName} · 最低销量:
                  {minimumSales ? `${minimumSales} 件` : "不限"} · {activeOnly ? "仅在售" : "全部状态"} · {searchMode}
                </p>
              </div>

              <p className={`mt-5 min-h-6 text-sm ${theme.subtle}`}>{competitorStatus}</p>
              {competitors.length ? (
                <>
                  {searchMode === "同类高销量" ? (
                    <div className={`mt-3 rounded-[8px] border px-4 py-2.5 text-xs leading-5 ${theme.warnCard}`}>
                      当前结果用于观察同类目头部商品，不代表与搜索产品完全相同。需要核对具体同款时，请切换到“精确同款”。
                    </div>
                  ) : null}
                  <p className={`mt-3 border-l-2 border-[#62a8ff] pl-3 text-xs leading-5 dark:border-[#7dd3fc] ${theme.subtle}`}>
                    前十竞品主图会自动显示;点击“查看完整信息”展开参数,点击“查看全部商品图”打开平台完整相册。
                    销量来自 XPRPC 的市场采集口径,用于趋势对比,不等同于平台官方结算数据。
                  </p>
                  <ol className="mt-5 grid gap-3 md:grid-cols-2">
                    {competitors.map((item, index) => {
                      const rank = index + 1;
                      const medalClass = rank === 1 ? theme.medalGold : rank === 2 ? theme.medalSilver : rank === 3 ? theme.medalBronze : theme.rankBadge;
                      const isTop1 = rank === 1;
                      return (
                      <li
                        className={`qyh-card-hover rounded-[8px] border p-4 md:p-5 ${isTop1 ? "md:col-span-2" : ""} ${theme.card}`}
                        key={`${item.url}-${index}`}
                        style={{ "--reveal-delay": `${Math.min(index, 5) * 70}ms` } as React.CSSProperties}
                      >
                        <div className="flex gap-4">
                          {/* 排名徽章:TOP3 金银铜 */}
                          <div className="flex flex-col items-center gap-2">
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-sm font-bold ${medalClass}`}>
                              {String(rank).padStart(2, "0")}
                            </span>
                            {isTop1 ? (
                              <span className="qyh-gradient-text text-[10px] font-bold uppercase tracking-wide">销冠</span>
                            ) : null}
                          </div>
                          {item.images[0] ? (
                            <a
                              className={`shrink-0 overflow-hidden rounded-[8px] border bg-white ${isTop1 ? "h-28 w-28 sm:h-32 sm:w-32" : "h-20 w-20 sm:h-24 sm:w-24"}`}
                              href={item.images[0]}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {/* 远程 Mercado CDN 图片由 XPRPC 动态返回 */}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                alt={`${item.title} 主图`}
                                className="h-full w-full object-contain"
                                loading="lazy"
                                src={item.images[0]}
                              />
                            </a>
                          ) : (
                            <div
                              aria-label={item.imageLoading ? "主图加载中" : "暂无主图"}
                              className={`flex shrink-0 items-center justify-center rounded-[8px] border px-2 text-center text-xs leading-5 ${isTop1 ? "h-28 w-28 sm:h-32 sm:w-32" : "h-20 w-20 sm:h-24 sm:w-24"} ${theme.cardFlat} ${theme.subtle}`}
                            >
                              {item.imageLoading ? "主图加载中" : "暂无主图"}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                item.matchType === "精确同款" ? theme.matchExact : theme.matchSimilar
                              }`}
                            >
                              {item.matchType}
                            </span>
                            <h3 className={`mt-1.5 font-semibold leading-6 ${isTop1 ? "text-base sm:text-lg" : "text-sm"}`}>{item.title}</h3>
                            {item.originalTitle ? (
                              <p className={`mt-1 text-xs leading-5 ${theme.subtle}`}>原文:{item.originalTitle}</p>
                            ) : null}
                            <p className={`mt-2 break-all text-xs ${theme.subtle}`}>商品编号:{item.id}</p>
                            <p className={`mt-2.5 ${isTop1 ? "text-lg" : "text-base"} font-bold`}>
                              <span className="qyh-gradient-text">{(item.salesValue ?? 0).toLocaleString()}</span>
                              <span className={`ml-1 text-xs font-medium ${theme.subtle}`}>件 · {selectedSalesLabel}销量</span>
                            </p>
                            <div className={`mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs ${theme.subtle}`}>
                              {salesMetric !== "7d" && typeof item.sales7d === "number" ? (
                                <span>近 7 天:{item.sales7d.toLocaleString()}</span>
                              ) : null}
                              {salesMetric !== "30d" && typeof item.sales30d === "number" ? (
                                <span>近 30 天:{item.sales30d.toLocaleString()}</span>
                              ) : null}
                              {salesMetric !== "total" && typeof item.salesTotal === "number" ? (
                                <span>累计:{item.salesTotal.toLocaleString()}</span>
                              ) : null}
                            </div>
                            {item.price ? <p className={`mt-1 text-xs ${theme.subtle}`}>价格:{item.price}</p> : null}
                            <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
                              <button
                                aria-expanded={expandedCompetitorId === item.id}
                                className={`inline-flex h-8 items-center rounded-[8px] border px-3 transition ${theme.inputButton}`}
                                disabled={item.imageLoading}
                                onClick={() => void handleCompetitorToggle(item)}
                                type="button"
                              >
                                {item.imageLoading
                                  ? "正在加载图片..."
                                  : expandedCompetitorId === item.id
                                    ? "收起完整信息"
                                    : "查看完整信息"}
                              </button>
                              <a
                                className={`inline-flex h-8 items-center px-1 ${theme.accentText} hover:underline`}
                                href={item.url}
                                rel="noreferrer"
                                target="_blank"
                              >
                                查看全部商品图 ↗
                              </a>
                            </div>
                            {expandedCompetitorId === item.id ? (
                              <div className={`mt-4 border-t pt-4 ${theme.divider}`}>
                                {item.images.length ? (
                                  <div>
                                    <p className="text-xs font-semibold">高清主图 · {item.images.length} 张</p>
                                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                      {item.images.map((image, imageIndex) => (
                                        <a
                                          className="aspect-square overflow-hidden rounded-lg border bg-white"
                                          href={image}
                                          key={image}
                                          rel="noreferrer"
                                          target="_blank"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            alt={`${item.title} 商品图 ${imageIndex + 1}`}
                                            className="h-full w-full object-contain"
                                            loading="lazy"
                                            src={image}
                                          />
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                ) : item.imageLoading ? (
                                  <p className={`text-xs ${theme.subtle}`}>正在读取商品图片...</p>
                                ) : item.imageError ? (
                                  <p className={`border-l-2 border-[#0a7ad6] pl-3 text-xs leading-5 dark:border-[#7dd3fc] ${theme.accentText}`}>
                                    {item.imageError}
                                  </p>
                                ) : null}
                                {item.details.length ? (
                                  <dl className={`${item.images.length || item.imageError ? `mt-5 border-t pt-4 ${theme.divider}` : ""} grid gap-x-5 gap-y-3 sm:grid-cols-2`}>
                                    {item.details.map((detail) => (
                                      <div key={`${item.id}-${detail.label}`}>
                                        <dt className={`text-xs ${theme.subtle}`}>{detail.label}</dt>
                                        <dd className="mt-1 break-words text-xs leading-5">{detail.value}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                ) : (
                                  <p className={`mt-3 text-xs ${theme.subtle}`}>当前接口只返回了商品编号、价格和销量。</p>
                                )}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </li>
                      );
                    })}
                  </ol>
                </>
              ) : !loading ? (
                <div className={`mt-3 rounded-[8px] border p-4 text-sm leading-6 ${theme.warnCard} ${theme.warnText}`}>
                  暂时没有取得同时包含有效商品编号和销量数字的竞品。请稍后重试。
                </div>
              ) : null}
            </section>

            {/* 设计方案 */}
            <section className="mt-8 pb-4">
              <div>
                <p className={`mb-3 text-sm font-semibold ${theme.subtle}`}>配套设计建议</p>
                <h2 className="text-balance text-3xl font-semibold leading-tight md:text-4xl">
                  10 张<span className="qyh-gradient-text">展示图</span>设计方案
                </h2>
                <p className={`mt-4 max-w-2xl text-sm leading-6 ${theme.subtle}`}>{designStatus}</p>
              </div>

              {designAnalysis ? (
                <div className={`qyh-reveal mt-5 rounded-[8px] border p-5 md:p-6 ${theme.card}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className={`text-xs font-semibold ${theme.accentText}`}>分析依据</p>
                      <h3 className="mt-1 text-base font-bold md:text-lg">
                        基于销量前 {designAnalysis.basis.sampleSize} 商品判断设计方向
                      </h3>
                    </div>
                    <span className={`text-xs ${theme.subtle}`}>生成方式:{designAnalysis.source}</span>
                  </div>
                  <dl className={`mt-5 grid gap-px overflow-hidden rounded-[8px] border ${theme.divider} sm:grid-cols-2 lg:grid-cols-4`}>
                    <div className={`p-3.5 ${theme.cardFlat}`}>
                      <dt className={`text-xs ${theme.subtle}`}>分析样本</dt>
                      <dd className="mt-1 text-sm font-bold">{designAnalysis.basis.sampleSize} 个竞品</dd>
                    </div>
                    <div className={`p-3.5 ${theme.cardFlat}`}>
                      <dt className={`text-xs ${theme.subtle}`}>样本总销量</dt>
                      <dd className="mt-1 text-sm font-bold">{(designAnalysis.basis.totalSales ?? 0).toLocaleString()} 件</dd>
                    </div>
                    <div className={`p-3.5 ${theme.cardFlat}`}>
                      <dt className={`text-xs ${theme.subtle}`}>主图样本</dt>
                      <dd className="mt-1 text-sm font-bold">{designAnalysis.basis.mainImageCount} 张</dd>
                    </div>
                    <div className={`p-3.5 ${theme.cardFlat}`}>
                      <dt className={`text-xs ${theme.subtle}`}>竞品价格区间</dt>
                      <dd className="mt-1 break-words text-sm font-bold">{designAnalysis.basis.priceRange}</dd>
                    </div>
                  </dl>
                  <p className={`mt-4 text-sm leading-7 ${theme.subtleStrong}`}>{designAnalysis.summary}</p>
                  <ul className={`mt-4 grid gap-2.5 text-xs leading-5 md:grid-cols-2`}>
                    {designAnalysis.basis.keyFindings.map((finding, index) => (
                      <li className={`border-l-2 border-[#62a8ff] pl-3 dark:border-[#7dd3fc] ${theme.subtle}`} key={`${finding}-${index}`}>
                        {finding}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className={`mt-5 rounded-[8px] border p-5 text-sm ${theme.cardFlat} ${theme.subtle}`}>
                  {designStatus}
                </div>
              )}

              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {imagePlans.map((plan, index) => (
                  <article
                    className={`qyh-card-hover rounded-[8px] border p-5 ${theme.card}`}
                    key={plan.title}
                    style={{ "--reveal-delay": `${Math.min(index, 5) * 70}ms` } as React.CSSProperties}
                  >
                    <h3 className="text-base font-bold md:text-lg">{plan.title}</h3>
                    <p className={`mt-2 text-sm font-medium ${theme.accentText}`}>{plan.purpose}</p>
                    <p className={`mt-3 text-sm leading-7 ${theme.subtleStrong}`}>{plan.design}</p>
                    <p className={`mt-3 border-t pt-3 text-xs leading-5 ${theme.divider} ${theme.accentText}`}>
                      文案要求:{plan.copy}
                    </p>
                    <p className={`mt-3 border-t pt-3 text-xs leading-5 ${theme.divider} ${theme.subtle}`}>
                      分析依据:{plan.evidence}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : null}
      </div>
      ) : null}

      {marketResearchModuleIds.map((module) =>
        visitedModules.has(module) ? (
          <div className={activeModule === module ? "contents" : "hidden"} key={module}>
            <MarketResearchModules module={module} />
          </div>
        ) : null,
      )}
    </main>
  );
}
