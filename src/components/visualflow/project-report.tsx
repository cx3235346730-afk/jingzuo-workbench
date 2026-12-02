"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clipboard, Download, ExternalLink, LoaderCircle, Play, RefreshCw, ShieldAlert } from "lucide-react";
import type { ProjectRow, WorkflowRunRow } from "@/lib/visualflow/repository";
import type { AnalysisReport } from "@/lib/visualflow/schemas";
import { cn } from "@/lib/utils";

type ProjectPayload = {
  project: ProjectRow;
  files: { id: string; file_name: string; category: string }[];
  runs: WorkflowRunRow[];
  steps: { id: string; step_id: string; step_name: string; status: string; duration_ms: number | null; error_message: string | null }[];
};
type Tab = "overview" | "market" | "images" | "quality" | "workflow";

const tabs: { value: Tab; label: string }[] = [
  { value: "overview", label: "策略总览" }, { value: "market", label: "市场洞察" }, { value: "images", label: "图片方案" }, { value: "quality", label: "质量检查" }, { value: "workflow", label: "执行记录" },
];

function EmptyReport({ project }: { project: ProjectRow }) {
  return <div className="border-y border-border py-16 text-center"><LoaderCircle className={cn("mx-auto size-7 text-muted-foreground", project.status === "analyzing" && "animate-spin")} /><h2 className="mt-4 text-lg font-semibold">{project.status === "analyzing" ? "分析仍在进行" : "这个项目还没有报告"}</h2><p className="mt-2 text-sm text-muted-foreground">{project.error_message || "完成分析后，市场证据、图片策略和 ES-MX 文案会显示在这里。"}</p><Link href="/workspace" className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-foreground px-4 text-sm font-semibold text-background"><Play className="size-4" />打开分析工作台</Link></div>;
}

function CopyButton({ text, label = "复制" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1400); }} className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-xs hover:bg-muted"><Clipboard className="size-3.5" />{copied ? "已复制" : label}</button>;
}

function Overview({ report }: { report: AnalysisReport }) {
  return <div className="grid gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
    <div className="space-y-8">
      <section><h2 className="text-lg font-semibold">市场定位结论</h2><p className="mt-3 text-sm leading-7 text-muted-foreground">{report.market.summary}</p><div className="mt-5 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3"><div className="bg-card p-4"><span className="text-xs text-muted-foreground">竞争强度</span><strong className="mt-2 block text-sm">{report.market.competitionLevel}</strong></div><div className="bg-card p-4"><span className="text-xs text-muted-foreground">价格区间</span><strong className="mt-2 block text-sm">{report.market.priceRange.low ?? "-"} - {report.market.priceRange.high ?? "-"} {report.market.priceRange.currency}</strong></div><div className="bg-card p-4"><span className="text-xs text-muted-foreground">数据充分度</span><strong className="mt-2 block text-sm">{report.market.dataSufficiency}</strong></div></div></section>
      <section><h2 className="text-lg font-semibold">卖点优先级</h2><div className="mt-4 divide-y divide-border border-y border-border">{report.sellingPoints.primary.map((point, index) => <article key={`${point.name}-${index}`} className="py-5"><div className="flex items-start justify-between gap-4"><div><span className="text-xs font-semibold text-muted-foreground">P{index + 1} · 第 {point.recommendedImage} 张图</span><h3 className="mt-1 font-semibold">{point.name}</h3></div><span className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{point.risk}</span></div><p className="mt-3 text-sm leading-6 text-muted-foreground">{point.customerAttention}</p><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-muted-foreground">事实依据</dt><dd className="mt-1">{point.factBasis}</dd></div><div><dt className="text-muted-foreground">市场依据</dt><dd className="mt-1">{point.marketBasis}</dd></div></dl></article>)}</div></section>
    </div>
    <div className="space-y-8">
      <section><h2 className="text-lg font-semibold">锁定事实</h2><ul className="mt-4 space-y-2">{report.productFacts.confirmed.map((fact) => <li key={fact} className="flex gap-2 text-sm leading-6"><CheckCircle2 className="mt-1 size-4 shrink-0 text-emerald-500" /><span>{fact}</span></li>)}</ul>{report.productFacts.unconfirmed.length > 0 && <details className="mt-4 border-t border-border pt-4 text-sm"><summary className="cursor-pointer text-muted-foreground">{report.productFacts.unconfirmed.length} 项未确认资料</summary><ul className="mt-3 space-y-2 text-muted-foreground">{report.productFacts.unconfirmed.map((fact) => <li key={fact}>{fact}</li>)}</ul></details>}</section>
      <section><h2 className="text-lg font-semibold">关键词方向</h2><div className="mt-4 flex flex-wrap gap-2">{[...report.keywords.primary, ...report.keywords.highIntent].map((keyword) => <span key={keyword} className="rounded-full border border-border px-2.5 py-1 text-xs">{keyword}</span>)}</div></section>
      <section><h2 className="text-lg font-semibold">数据来源</h2><div className="mt-4 space-y-2">{report.sources.map((source, index) => <div key={`${source.label}-${index}`} className="flex items-center justify-between gap-3 border-b border-border py-2 text-xs"><span>{source.label}</span><span className="text-muted-foreground">{source.type === "product_fact" ? "产品事实" : source.type === "mcp" ? source.toolName ?? "MCP" : "AI 建议"}</span></div>)}</div></section>
    </div>
  </div>;
}

function Market({ report }: { report: AnalysisReport }) {
  return <div className="space-y-10">
    <section><h2 className="text-lg font-semibold">竞品样本</h2><div className="mt-4 overflow-x-auto rounded-md border border-border"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-muted text-xs text-muted-foreground"><tr><th className="px-4 py-3">商品</th><th className="px-4 py-3">价格</th><th className="px-4 py-3">30 天销量</th><th className="px-4 py-3">评分</th><th className="px-4 py-3">选择原因</th></tr></thead><tbody>{report.competitors.map((item) => <tr key={item.itemId} className="border-t border-border"><td className="max-w-sm px-4 py-4"><a href={item.url || undefined} target="_blank" rel="noreferrer" className="font-medium hover:underline">{item.title || item.itemId} {item.url && <ExternalLink className="ml-1 inline size-3" />}</a><div className="mt-1 text-xs text-muted-foreground">{item.itemId} · {item.store}</div></td><td className="px-4 py-4 tabular-nums">{item.price ?? "-"}</td><td className="px-4 py-4 tabular-nums">{item.sales30d ?? "-"}</td><td className="px-4 py-4 tabular-nums">{item.rating ?? "-"} / {item.reviewCount ?? "-"}</td><td className="max-w-xs px-4 py-4 text-xs leading-5 text-muted-foreground">{item.selectionReason}</td></tr>)}</tbody></table>{!report.competitors.length && <p className="p-8 text-center text-sm text-muted-foreground">本次没有获得足够的竞品明细数据。</p>}</div></section>
    <div className="grid gap-8 lg:grid-cols-2"><section><h2 className="text-lg font-semibold">评论正向主题</h2><ul className="mt-4 divide-y divide-border border-y border-border">{report.reviews.positiveThemes.map((item) => <li key={item} className="py-3 text-sm">{item}</li>)}</ul></section><section><h2 className="text-lg font-semibold">客户顾虑</h2><ul className="mt-4 divide-y divide-border border-y border-border">{report.reviews.customerConcerns.map((item) => <li key={item} className="py-3 text-sm">{item}</li>)}</ul></section></div>
    <section><h2 className="text-lg font-semibold">视觉机会</h2><div className="mt-4 grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2">{report.reviews.visualRecommendations.map((item, index) => <div key={`${item}-${index}`} className="bg-card p-4 text-sm leading-6">{item}</div>)}</div></section>
  </div>;
}

function ImagePlans({ report }: { report: AnalysisReport }) {
  return <div className="space-y-4">{report.imagePlan.map((item) => <article key={item.number} className="rounded-md border border-border bg-card p-5 sm:p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div className="flex gap-4"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-foreground font-semibold text-background">{item.number}</span><div><span className="text-xs font-semibold text-muted-foreground">{item.salesGoal}</span><h2 className="mt-1 text-lg font-semibold">{item.name}</h2></div></div><span className={cn("w-fit rounded-full px-2 py-1 text-[11px]", item.riskLevel === "high" ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-muted text-muted-foreground")}>{item.riskLevel} risk</span></div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2"><div><h3 className="text-xs font-semibold text-muted-foreground">画面方案</h3><dl className="mt-3 grid gap-3 text-sm"><div><dt className="text-muted-foreground">视觉重点</dt><dd className="mt-1">{item.visualFocus}</dd></div><div><dt className="text-muted-foreground">构图与角度</dt><dd className="mt-1">{item.composition} · {item.productAngle}</dd></div><div><dt className="text-muted-foreground">场景与光线</dt><dd className="mt-1">{item.scene} · {item.lighting}</dd></div></dl></div><div><div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-muted-foreground">ES-MX 文案</h3><CopyButton text={[item.titleEs, item.subtitleEs, ...item.sellingCopyEs].join("\n")} /></div><p className="mt-3 text-lg font-semibold">{item.titleEs}</p><p className="mt-1 text-sm text-muted-foreground">{item.subtitleEs}</p><ul className="mt-3 list-inside list-disc text-sm">{item.sellingCopyEs.map((copy) => <li key={copy}>{copy}</li>)}</ul><p className="mt-3 text-xs text-muted-foreground">中文：{item.titleZh} / {item.subtitleZh}</p></div></div>
    <div className="mt-6 grid gap-4 border-t border-border pt-5 lg:grid-cols-2"><div><div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-muted-foreground">生图提示词</h3><CopyButton text={item.generationPrompt} /></div><p className="mt-3 text-xs leading-6 text-muted-foreground">{item.generationPrompt}</p></div><div><div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-muted-foreground">负向提示词</h3><CopyButton text={item.negativePrompt} /></div><p className="mt-3 text-xs leading-6 text-muted-foreground">{item.negativePrompt}</p></div></div>
    </article>)}</div>;
}

function Quality({ report }: { report: AnalysisReport }) {
  const groups = [{ title: "已通过", items: report.qualityCheck.passed, icon: CheckCircle2, color: "text-emerald-500" }, { title: "警告", items: report.qualityCheck.warnings, icon: AlertTriangle, color: "text-amber-500" }, { title: "阻断项", items: report.qualityCheck.blocked, icon: ShieldAlert, color: "text-destructive" }, { title: "建议", items: report.qualityCheck.recommendations, icon: RefreshCw, color: "text-blue-500" }];
  return <div className="grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2">{groups.map((group) => <section key={group.title} className="bg-card p-5"><h2 className="flex items-center gap-2 font-semibold"><group.icon className={`size-4 ${group.color}`} />{group.title}<span className="ml-auto text-xs text-muted-foreground">{group.items.length}</span></h2><ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">{group.items.map((item) => <li key={item}>{item}</li>)}{!group.items.length && <li>无</li>}</ul></section>)}</div>;
}

function Workflow({ payload, report }: { payload: ProjectPayload; report: AnalysisReport }) {
  return <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"><section><h2 className="text-lg font-semibold">步骤时间线</h2><ol className="mt-4 divide-y divide-border border-y border-border">{report.workflowSteps.map((step, index) => <li key={step.stepId} className="flex items-center gap-4 py-4"><span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold", step.status === "completed" ? "bg-emerald-500 text-white" : step.status === "failed" ? "bg-destructive text-white" : "bg-muted text-muted-foreground")}>{index}</span><div className="min-w-0 flex-1"><strong className="text-sm">{step.name}</strong><p className="mt-1 text-xs text-muted-foreground">{step.stepId} · {step.status}</p></div><span className="text-xs tabular-nums text-muted-foreground">{step.durationMs} ms</span></li>)}</ol></section><section><h2 className="text-lg font-semibold">运行记录</h2><div className="mt-4 space-y-3">{payload.runs.map((run) => <div key={run.id} className="rounded-md border border-border p-4"><div className="flex items-center justify-between text-sm"><strong>{run.status}</strong><span className="text-xs text-muted-foreground">{run.completed_steps}/{run.total_steps}</span></div><p className="mt-2 truncate font-mono text-[11px] text-muted-foreground">{run.id}</p><p className="mt-2 text-xs text-muted-foreground">{new Date(run.created_at).toLocaleString("zh-CN")}</p></div>)}</div></section></div>;
}

export function ProjectReport({ projectId, configured }: { projectId: string; configured: boolean }) {
  const [payload, setPayload] = useState<ProjectPayload | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(configured);
  const [message, setMessage] = useState("");
  const [retrying, setRetrying] = useState(false);
  const load = useCallback(async () => { if (!configured) return; setLoading(true); const response = await fetch(`/api/projects/${projectId}`, { cache: "no-store" }); const result = await response.json(); if (response.ok && result.success) setPayload(result.data); else setMessage(result.error?.message ?? "项目读取失败"); setLoading(false); }, [configured, projectId]);
  useEffect(() => {
    if (!configured) return;
    let active = true;
    void fetch(`/api/projects/${projectId}`, { cache: "no-store" })
      .then((response) => response.json().then((result) => ({ response, result })))
      .then(({ response, result }) => {
        if (!active) return;
        if (response.ok && result.success) setPayload(result.data);
        else setMessage(result.error?.message ?? "项目读取失败");
        setLoading(false);
      });
    return () => { active = false; };
  }, [configured, projectId]);
  async function retry() { const run = payload?.runs[0]; if (!run) return; setRetrying(true); setMessage("正在重新执行完整依赖链"); const response = await fetch(`/api/workflow/${run.id}/retry`, { method: "POST" }); if (!response.ok || !response.body) { const result = await response.json(); setMessage(result.error?.message ?? "重试失败"); setRetrying(false); return; } const reader = response.body.getReader(); while (!(await reader.read()).done) { /* Keep the SSE request open until the workflow closes. */ } setRetrying(false); await load(); }
  if (!configured) return <div className="mx-auto max-w-6xl px-4 py-14 text-center"><h1 className="text-2xl font-semibold">Supabase 尚未配置</h1><p className="mt-3 text-sm text-muted-foreground">当前无法读取真实项目报告。</p></div>;
  if (loading) return <div className="grid min-h-[50vh] place-items-center"><LoaderCircle className="size-6 animate-spin text-muted-foreground" /></div>;
  if (!payload) return <div className="mx-auto max-w-6xl px-4 py-14 text-center"><h1 className="text-2xl font-semibold">项目无法读取</h1><p className="mt-3 text-sm text-muted-foreground">{message}</p></div>;
  const { project } = payload; const report = project.result_data;
  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
    <Link href="/projects" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />返回项目库</Link>
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between"><div><div className="mb-3 flex items-center gap-2"><span className="rounded-full bg-muted px-2 py-1 text-[11px] font-semibold">{project.status}</span><span className="text-xs text-muted-foreground">{project.site_id} · {project.output_language}</span></div><h1 className="text-3xl font-semibold tracking-normal">{project.name}</h1><p className="mt-2 text-sm text-muted-foreground">{project.product_name}</p></div><div className="flex flex-wrap gap-2">{project.status === "failed" && payload.runs.length > 0 && <button type="button" onClick={retry} disabled={retrying} className="flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"><RefreshCw className={`size-4 ${retrying ? "animate-spin" : ""}`} />重试</button>}{report && <><a href={`/api/projects/${project.id}/export?format=json`} className="flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted"><Download className="size-4" />JSON</a><a href={`/api/projects/${project.id}/export?format=markdown`} className="flex h-9 items-center gap-2 rounded-md bg-foreground px-3 text-sm font-medium text-background"><Download className="size-4" />Markdown</a></>}</div></div>
    {message && <p role="status" className="mt-4 text-sm text-muted-foreground">{message}</p>}
    {!report ? <div className="mt-10"><EmptyReport project={project} /></div> : <><div className="mt-8 flex overflow-x-auto border-b border-border">{tabs.map((item) => <button key={item.value} type="button" onClick={() => setTab(item.value)} className={cn("relative h-12 shrink-0 px-4 text-sm font-medium", tab === item.value ? "text-foreground" : "text-muted-foreground")}>{item.label}{tab === item.value && <span className="absolute inset-x-3 bottom-[-1px] h-0.5 bg-foreground" />}</button>)}</div><div className="py-8">{tab === "overview" && <Overview report={report} />}{tab === "market" && <Market report={report} />}{tab === "images" && <ImagePlans report={report} />}{tab === "quality" && <Quality report={report} />}{tab === "workflow" && <Workflow payload={payload} report={report} />}</div></>}
  </div>;
}
