"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Check,
  Clipboard,
  Download,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

export type MarketResearchModule =
  | "product"
  | "category"
  | "keyword"
  | "reviews"
  | "brief"
  | "history"
  | "usage";

type ApiEnvelope = {
  success?: boolean;
  data?: Record<string, unknown>;
  error?: { message?: string };
};

const sites = [
  ["MLM", "墨西哥"],
  ["MLB", "巴西"],
  ["MLA", "阿根廷"],
  ["MLC", "智利"],
  ["MCO", "哥伦比亚"],
] as const;

const moduleMeta: Record<MarketResearchModule, { title: string; description: string }> = {
  product: { title: "商品分析", description: "汇总销量、价格、库存、关键词和评论证据" },
  category: { title: "类目分析", description: "查看类目规模、销量趋势、价格带和头部品牌" },
  keyword: { title: "关键词分析", description: "分析搜索需求与商品反查流量词" },
  reviews: { title: "评论痛点", description: "从真实评论样本中整理满意点和购买疑虑" },
  brief: { title: "电商视觉 Brief", description: "先取市场数据，再生成可核验的 10 图视觉规划" },
  history: { title: "查询历史", description: "查看跨设备保存的市场查询记录与数据来源" },
  usage: { title: "套餐用量", description: "查看连接状态、可用工具和剩余额度" },
};

function valueAsRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function valueAsArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function safeText(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function formatValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "暂无数据";
  if (typeof value === "number") return value.toLocaleString();
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(safeText).filter(Boolean).join("、") || "暂无数据";
  return "已获取";
}

async function requestMarket(path: string, body?: Record<string, unknown>) {
  const response = await fetch(path, body
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }
    : { cache: "no-store" });
  const payload = await response.json() as ApiEnvelope;
  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error?.message || "查询失败，请稍后重试");
  }
  return payload.data;
}

function SiteSelect({ value, onChange, className }: {
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs text-current/55">站点</span>
      <select className={className} onChange={(event) => onChange(event.target.value)} value={value}>
        {sites.map(([id, name]) => <option key={id} value={id}>{name} · {id}</option>)}
      </select>
    </label>
  );
}

function MiniLineChart({ data, title }: { data: unknown; title: string }) {
  const points = valueAsArray(data)
    .map((item) => valueAsRecord(item))
    .map((item) => ({ label: safeText(item.label), value: Number(item.value) }))
    .filter((item) => item.label && Number.isFinite(item.value))
    .slice(-30);
  if (points.length < 2) {
    return <div className="flex h-40 items-center justify-center border-y text-sm text-current/45">{title}暂无可绘制数据</div>;
  }
  const maximum = Math.max(...points.map((point) => point.value), 1);
  const coordinates = points.map((point, index) => {
    const x = (index / Math.max(1, points.length - 1)) * 100;
    const y = 92 - (point.value / maximum) * 78;
    return `${x},${y}`;
  }).join(" ");
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs text-current/45">{points.length} 个数据点</span>
      </div>
      <svg aria-label={title} className="h-40 w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100">
        <line stroke="currentColor" strokeOpacity=".12" x1="0" x2="100" y1="92" y2="92" />
        <polyline fill="none" points={coordinates} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function MiniBarChart({ data, title }: { data: unknown; title: string }) {
  const points = valueAsArray(data)
    .map((item) => valueAsRecord(item))
    .map((item) => ({ label: safeText(item.label), value: Number(item.value) }))
    .filter((item) => item.label && Number.isFinite(item.value))
    .slice(-12);
  if (!points.length) {
    return <div className="flex h-40 items-center justify-center border-y text-sm text-current/45">{title}暂无可绘制数据</div>;
  }
  const maximum = Math.max(...points.map((point) => point.value), 1);
  return (
    <div>
      <h3 className="mb-4 text-sm font-semibold">{title}</h3>
      <div className="flex h-36 items-end gap-2 border-b px-1">
        {points.map((point) => (
          <div className="group relative flex h-full min-w-0 flex-1 items-end" key={`${point.label}-${point.value}`}>
            <div
              className="w-full bg-sky-500/75 transition group-hover:bg-sky-500"
              style={{ height: `${Math.max(5, (point.value / maximum) * 100)}%` }}
              title={`${point.label}: ${point.value.toLocaleString()}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-current/40">
        <span>{points[0]?.label}</span>
        <span>{points.at(-1)?.label}</span>
      </div>
    </div>
  );
}

function CsvButton({ data, fileName }: { data: Record<string, unknown>; fileName: string }) {
  function download() {
    const rows = Object.entries(data).map(([key, value]) => [
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    ]);
    const csv = [["字段", "内容"], ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, "\"\"")}"`).join(","))
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
    link.download = `${fileName}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  return (
    <button className="inline-flex h-9 items-center gap-2 border px-3 text-xs font-semibold hover:bg-current/5" onClick={download} type="button">
      <Download className="h-3.5 w-3.5" />导出 CSV
    </button>
  );
}

function EvidenceFooter({ sources }: { sources: unknown }) {
  const items = valueAsArray(sources).map(valueAsRecord);
  if (!items.length) return null;
  return (
    <div className="mt-6 border-t pt-4 text-xs text-current/48">
      数据来源：{items.map((item) => safeText(item.tool)).filter(Boolean).join("、")}
      <span className="ml-3">缓存命中 {items.filter((item) => item.cached === true).length} 次</span>
    </div>
  );
}

export function MarketResearchModules({ module }: { module: MarketResearchModule }) {
  const inputClass = "h-11 w-full border border-border bg-input px-3 text-sm text-foreground outline-none transition focus:border-sky-500 placeholder:text-muted-foreground";
  const cardClass = "border-border bg-card text-card-foreground";
  const [siteId, setSiteId] = useState("MLM");
  const [subject, setSubject] = useState("");
  const [secondary, setSecondary] = useState("");
  const [periodMode, setPeriodMode] = useState<"month" | "date">("month");
  const [timeRange, setTimeRange] = useState("90d");
  const [imageCount, setImageCount] = useState(10);
  const [briefSubjectType, setBriefSubjectType] = useState<"keyword" | "itemId" | "categoryId">("keyword");
  const [salePrice, setSalePrice] = useState("");
  const [visualStyle, setVisualStyle] = useState("");
  const [productImageUrls, setProductImageUrls] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const meta = moduleMeta[module];
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);

  useEffect(() => {
    if (module !== "history" && module !== "usage") return;
    let cancelled = false;
    setBusy(true);
    setStage(module === "history" ? "正在读取查询记录..." : "正在检查服务连接...");
    requestMarket(module === "history" ? "/api/market/history" : "/api/market/health")
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "加载失败"); })
      .finally(() => { if (!cancelled) { setBusy(false); setStage(""); } });
    return () => { cancelled = true; };
  }, [module]);

  const steps = useMemo(() => {
    if (!busy) return [];
    if (module === "brief") return ["读取市场数据", "归纳消费者证据", "生成视觉策略", "校验 10 图规划"];
    if (module === "product" || module === "reviews") return ["读取商品详情", "读取历史趋势", "反查关键词", "整理评论"];
    if (module === "category") return ["市场规模", "销量趋势", "价格带", "品牌与商品排行"];
    return [stage || "查询数据"];
  }, [busy, module, stage]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      let path = "";
      let body: Record<string, unknown> = { siteId };
      if (module === "product" || module === "reviews") {
        path = "/api/market/product-analysis";
        body.itemId = subject;
        setStage("正在组合商品详情、趋势、关键词和评论...");
      } else if (module === "category") {
        path = "/api/market/category-analysis";
        body = { ...body, categoryId: subject, timeRange };
        setStage("正在读取类目趋势与排行...");
      } else if (module === "keyword") {
        path = "/api/market/keyword-analysis";
        body = {
          ...body,
          keyword: subject,
          mode: periodMode,
          month: periodMode === "month" ? secondary || month : undefined,
          date: periodMode === "date" ? secondary || today : undefined,
        };
        setStage("正在分析搜索需求与反查关键词...");
      } else if (module === "brief") {
        path = "/api/market/design-brief";
        body = {
          ...body,
          [briefSubjectType]: subject,
          targetConsumer: secondary,
          imageCount,
          salePrice: salePrice ? Number(salePrice) : undefined,
          visualStyle: visualStyle || undefined,
          productImages: productImageUrls
            .split(/[\n,]/)
            .map((value) => value.trim())
            .filter(Boolean)
            .slice(0, 10),
        };
        setStage("正在读取市场数据...");
      }
      setResult(await requestMarket(path, body));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "查询失败，请稍后重试");
    } finally {
      setBusy(false);
      setStage("");
    }
  }

  async function runAdminTest() {
    setBusy(true);
    setError("");
    try {
      setResult(await requestMarket("/api/market/health?test=1"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "连接测试失败");
    } finally {
      setBusy(false);
    }
  }

  const product = valueAsRecord(result?.item);
  const trends = valueAsRecord(result?.trends);
  const reviews = valueAsRecord(result?.reviews);
  const positiveSamples = valueAsArray(reviews.positiveSamples);
  const negativeSamples = valueAsArray(reviews.negativeSamples);
  const creative = valueAsRecord(result?.creativeRecommendations);
  const objective = valueAsRecord(result?.objectiveData);
  const conclusions = valueAsRecord(result?.analysisConclusions);
  const compliance = valueAsRecord(result?.compliance);

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-sky-600 dark:text-sky-300">Mercado Libre Research</p>
          <h1 className="mt-1 text-2xl font-bold">{meta.title}</h1>
          <p className="mt-2 text-sm text-current/52">{meta.description}</p>
        </div>
        {result ? <CsvButton data={result} fileName={`market-${module}`} /> : null}
      </div>

      {!["history", "usage"].includes(module) ? (
        <form className={`mt-6 border p-4 md:p-5 ${cardClass}`} onSubmit={submit}>
          {module === "brief" ? (
            <div className="mb-4 flex flex-wrap gap-2" aria-label="视觉 Brief 数据入口">
              {([
                ["keyword", "按关键词"],
                ["itemId", "按商品 ID"],
                ["categoryId", "按类目 ID"],
              ] as const).map(([value, label]) => (
                <button
                  className={`h-9 border px-3 text-sm transition ${
                    briefSubjectType === value ? "border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-300" : "border-current/10 text-current/55"
                  }`}
                  key={value}
                  onClick={() => setBriefSubjectType(value)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          <div className="grid gap-3 md:grid-cols-4">
            <SiteSelect className={inputClass} onChange={setSiteId} value={siteId} />
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-xs text-current/55">
                {module === "category"
                  ? "类目 ID"
                  : module === "keyword"
                    ? "关键词"
                    : module === "brief"
                      ? briefSubjectType === "itemId"
                        ? "商品 ID"
                        : briefSubjectType === "categoryId"
                          ? "类目 ID"
                          : "商品关键词"
                      : "商品 ID"}
              </span>
              <input className={inputClass} onChange={(event) => setSubject(event.target.value)} required value={subject} />
            </label>
            {module === "category" ? (
              <label>
                <span className="mb-1.5 block text-xs text-current/55">观察范围</span>
                <select className={inputClass} onChange={(event) => setTimeRange(event.target.value)} value={timeRange}>
                  <option value="30d">近 30 天</option><option value="90d">近 90 天</option><option value="12m">近一年</option><option value="all">全部</option>
                </select>
              </label>
            ) : module === "keyword" ? (
              <label>
                <span className="mb-1.5 block text-xs text-current/55">统计周期</span>
                <div className="flex">
                  <select className={inputClass} onChange={(event) => setPeriodMode(event.target.value as "month" | "date")} value={periodMode}>
                    <option value="month">按月</option><option value="date">按日</option>
                  </select>
                  <input className={inputClass} onChange={(event) => setSecondary(event.target.value)} type={periodMode === "month" ? "month" : "date"} value={secondary || (periodMode === "month" ? month : today)} />
                </div>
              </label>
            ) : module === "brief" ? (
              <label>
                <span className="mb-1.5 block text-xs text-current/55">图片数量</span>
                <select className={inputClass} onChange={(event) => setImageCount(Number(event.target.value))} value={imageCount}>
                  {Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 张</option>)}
                </select>
              </label>
            ) : null}
          </div>
          {module === "brief" ? (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs text-current/55">目标消费者（可选）</span>
                <input className={inputClass} onChange={(event) => setSecondary(event.target.value)} value={secondary} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs text-current/55">销售价格（可选）</span>
                <input className={inputClass} min="0" onChange={(event) => setSalePrice(event.target.value)} step="0.01" type="number" value={salePrice} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs text-current/55">视觉风格（可选）</span>
                <input className={inputClass} onChange={(event) => setVisualStyle(event.target.value)} placeholder="例如：温馨家庭、明亮浅调" value={visualStyle} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs text-current/55">产品图片地址（可选，最多 10 个）</span>
                <input className={inputClass} onChange={(event) => setProductImageUrls(event.target.value)} placeholder="多个地址用逗号分隔" value={productImageUrls} />
              </label>
            </div>
          ) : null}
          <button className="mt-4 inline-flex h-10 items-center gap-2 bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-45" disabled={busy} type="submit">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}{busy ? "分析中" : "开始分析"}
          </button>
        </form>
      ) : null}

      {busy ? (
        <div className={`mt-5 border p-5 ${cardClass}`}>
          <p className="text-sm font-semibold">{stage || "正在处理..."}</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <div className="flex items-center gap-2 border-t pt-2 text-xs" key={step}>
                {index === 0 ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <span className="h-2 w-2 rounded-full bg-current/20" />}
                {step}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-5 border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-200">
          {error} <button className="ml-2 underline" onClick={() => setError("")} type="button">关闭</button>
        </div>
      ) : null}

      {result && (module === "product" || module === "reviews") ? (
        <div className="mt-6 space-y-6">
          {module === "product" ? (
            <>
              <section className={`border p-5 ${cardClass}`}>
                <h2 className="text-sm font-bold">商品客观数据</h2>
                <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                  {Object.entries(product).filter(([key]) => key !== "images").map(([key, value]) => (
                    <div key={key}><dt className="text-xs text-current/45">{key}</dt><dd className="mt-1 text-sm font-semibold">{formatValue(value)}</dd></div>
                  ))}
                </dl>
              </section>
              <section className={`grid gap-6 border p-5 lg:grid-cols-3 ${cardClass}`}>
                <MiniLineChart data={trends.sales} title="销量趋势" />
                <MiniLineChart data={trends.price} title="价格趋势" />
                <MiniLineChart data={trends.inventory} title="库存趋势" />
              </section>
            </>
          ) : null}
          <section className={`grid gap-6 border p-5 md:grid-cols-2 ${cardClass}`}>
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-emerald-600">满意卖点样本</h2>
                <span className="text-xs text-current/45">{positiveSamples.length} 条</span>
              </div>
              {positiveSamples.length ? (
                <ol className="mt-3 space-y-2 text-sm leading-6">
                  {positiveSamples.map((item, index) => (
                    <li className="flex gap-2" key={`${safeText(item)}-${index}`}>
                      <span className="w-5 shrink-0 text-right text-current/35">{index + 1}.</span>
                      <span>{safeText(item)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-current/45">当前评论样本中没有识别到明确的满意卖点。</p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-rose-600">差评痛点样本</h2>
                <span className="text-xs text-current/45">{negativeSamples.length} 条</span>
              </div>
              {negativeSamples.length ? (
                <ol className="mt-3 space-y-2 text-sm leading-6">
                  {negativeSamples.map((item, index) => (
                    <li className="flex gap-2" key={`${safeText(item)}-${index}`}>
                      <span className="w-5 shrink-0 text-right text-current/35">{index + 1}.</span>
                      <span>{safeText(item)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-current/45">当前评论样本中没有识别到明确的差评痛点。</p>
              )}
            </div>
          </section>
          <EvidenceFooter sources={result.sources} />
        </div>
      ) : null}

      {result && module === "category" ? (
        <div className="mt-6 space-y-5">
          <section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">市场规模与统计</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-current/65">{safeText(result.statistics)}</p></section>
          <section className={`grid gap-6 border p-5 md:grid-cols-2 ${cardClass}`}><MiniLineChart data={result.salesTrend} title="销量趋势" /><MiniBarChart data={result.priceBands} title="价格带" /></section>
          <div className="grid gap-4 md:grid-cols-2"><section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">头部品牌</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{safeText(result.topBrands)}</p></section><section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">头部商品</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{safeText(result.topItems)}</p></section></div>
          <EvidenceFooter sources={result.sources} />
        </div>
      ) : null}

      {result && module === "keyword" ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">关键词需求数据</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{safeText(result.demand)}</p></section>
          <section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">商品反查流量词</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{safeText(result.reverseKeywords) || "未找到可反查商品"}</p></section>
          <EvidenceFooter sources={result.sources} />
        </div>
      ) : null}

      {result && module === "brief" ? (
        <div className="mt-6 space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            <section className={`border-t-4 border-t-sky-500 p-5 ${cardClass}`}><h2 className="text-sm font-bold">A. MCP 客观数据</h2>{Object.entries(objective).map(([key, value]) => <p className="mt-3 text-sm leading-6" key={key}><span className="text-current/45">{key}：</span>{formatValue(value)}</p>)}</section>
            <section className={`border-t-4 border-t-amber-500 p-5 ${cardClass}`}><h2 className="text-sm font-bold">B. 分析结论</h2>{Object.entries(conclusions).map(([key, value]) => <p className="mt-3 text-sm leading-6" key={key}><span className="text-current/45">{key}：</span>{formatValue(value)}</p>)}</section>
            <section className={`border-t-4 border-t-violet-500 p-5 ${cardClass}`}><h2 className="text-sm font-bold">C. AI 创意建议</h2>{Object.entries(creative).filter(([key]) => key !== "imagePlan").map(([key, value]) => <p className="mt-3 text-sm leading-6" key={key}><span className="text-current/45">{key}：</span>{formatValue(value)}</p>)}</section>
          </div>
          <section>
            <div className="flex items-center justify-between"><h2 className="text-lg font-bold">图片规划</h2><button className="inline-flex items-center gap-2 text-xs font-semibold" onClick={() => navigator.clipboard.writeText(JSON.stringify(result, null, 2))} type="button"><Clipboard className="h-4 w-4" />复制结果</button></div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {valueAsArray(creative.imagePlan).map((planValue, index) => {
                const plan = valueAsRecord(planValue);
                return <article className={`border p-5 ${cardClass}`} key={index}><span className="text-xs font-bold text-violet-500">图 {index + 1}</span><h3 className="mt-2 font-bold">{safeText(plan.purpose)}</h3><p className="mt-3 text-sm leading-6">{safeText(plan.composition)}</p><p className="mt-3 text-sm text-current/60">{safeText(plan.scene)}</p><div className="mt-4 border-t pt-3"><p className="font-semibold">{safeText(plan.titleEs)}</p><p className="mt-1 text-sm text-current/55">{safeText(plan.subtitleEs)}</p></div></article>;
              })}
            </div>
          </section>
          <section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">合规与避免项</h2><p className="mt-3 text-sm leading-7">{formatValue(compliance.misleadingClaimsToAvoid)}</p></section>
          <EvidenceFooter sources={result.sources} />
        </div>
      ) : null}

      {result && module === "history" ? (
        <div className={`mt-6 overflow-x-auto border ${cardClass}`}>
          {valueAsArray(result.items).length ? (
            <table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b text-xs text-current/45"><tr><th className="p-3">时间</th><th className="p-3">类型</th><th className="p-3">站点</th><th className="p-3">查询对象</th><th className="p-3">工具</th><th className="p-3">状态</th></tr></thead><tbody>{valueAsArray(result.items).map((entryValue, index) => { const entry = valueAsRecord(entryValue); return <tr className="border-b last:border-0" key={safeText(entry.id) || index}><td className="p-3">{safeText(entry.completedAt).replace("T", " ").slice(0, 19)}</td><td className="p-3">{safeText(entry.queryType)}</td><td className="p-3">{safeText(entry.siteId)}</td><td className="p-3 font-medium">{safeText(entry.subject)}</td><td className="p-3">{formatValue(entry.tools)}</td><td className="p-3"><span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5 text-emerald-500" />{safeText(entry.status)}</span></td></tr>; })}</tbody></table>
          ) : (
            <div className="flex min-h-40 items-center justify-center px-6 text-sm text-current/45">
              暂无查询记录，完成一次市场查询后会自动保存在这里。
            </div>
          )}
        </div>
      ) : null}

      {result && module === "usage" ? (
        <div className="mt-6 space-y-4">
          <section className={`border p-5 ${cardClass}`}><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-500" /><h2 className="font-bold">连接正常</h2></div><p className="mt-2 text-sm text-current/55">可用工具 {formatValue(result.toolCount)} 个</p></div>{result.canRunConnectionTest === true ? <button className="inline-flex h-9 items-center gap-2 border px-3 text-xs font-semibold hover:bg-current/5" disabled={busy} onClick={runAdminTest} type="button"><RefreshCw className="h-3.5 w-3.5" />管理员连接测试</button> : null}</div></section>
          <section className={`border p-5 ${cardClass}`}><h2 className="text-sm font-bold">套餐用量</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7">{safeText(result.usage)}</p></section>
          <EvidenceFooter sources={result.sources} />
        </div>
      ) : null}
    </div>
  );
}
