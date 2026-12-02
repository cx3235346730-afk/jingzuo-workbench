"use client";

import { useEffect, useState } from "react";
import { Activity, CheckCircle2, LoaderCircle, RefreshCw, Server, XCircle } from "lucide-react";

type Health = { connected: boolean; configured: boolean; checkedAt: string; latencyMs: number | null; toolCount: number; tools: { name: string; description: string }[]; capabilities: { capability: string; toolName: string | null }[]; message: string };

export function McpStatusPanel() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function check() {
    setLoading(true); setError("");
    const response = await fetch("/api/mcp/health", { cache: "no-store" });
    const payload = await response.json();
    if (response.ok && payload.success) setHealth(payload.data);
    else setError(payload.error?.message ?? "连接检测失败");
    setLoading(false);
  }
  useEffect(() => {
    let active = true;
    void fetch("/api/mcp/health", { cache: "no-store" })
      .then((response) => response.json().then((payload) => ({ response, payload })))
      .then(({ response, payload }) => {
        if (!active) return;
        if (response.ok && payload.success) setHealth(payload.data);
        else setError(payload.error?.message ?? "连接检测失败");
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-10">
    <div className="flex items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-muted-foreground">服务观测</p><h1 className="text-3xl font-semibold tracking-normal">市场数据连接</h1><p className="mt-2 text-sm text-muted-foreground">实时探测远程 MCP，并根据实际工具清单映射分析能力。</p></div><button type="button" onClick={check} disabled={loading} className="grid size-10 place-items-center rounded-md border border-border hover:bg-muted disabled:opacity-50" aria-label="重新检测"><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></button></div>
    {error && <div className="mt-8 rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>}
    <div className="mt-8 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3">
      <div className="bg-card p-5"><span className="text-xs text-muted-foreground">连接状态</span><div className="mt-3 flex items-center gap-2 text-lg font-semibold">{loading ? <LoaderCircle className="size-5 animate-spin" /> : health?.connected ? <CheckCircle2 className="size-5 text-emerald-500" /> : <XCircle className="size-5 text-destructive" />}{loading ? "检测中" : health?.connected ? "已连接" : "未连接"}</div></div>
      <div className="bg-card p-5"><span className="text-xs text-muted-foreground">往返延迟</span><div className="mt-3 text-lg font-semibold tabular-nums">{health?.latencyMs == null ? "-" : `${health.latencyMs} ms`}</div></div>
      <div className="bg-card p-5"><span className="text-xs text-muted-foreground">已发现工具</span><div className="mt-3 text-lg font-semibold tabular-nums">{health?.toolCount ?? 0}</div></div>
    </div>
    {health && <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Activity className="size-4" />{health.message} · {new Date(health.checkedAt).toLocaleString("zh-CN")}</p>}
    <section className="mt-10"><h2 className="text-lg font-semibold">能力映射</h2><div className="mt-4 overflow-hidden rounded-md border border-border"><div className="grid grid-cols-[minmax(140px,.7fr)_minmax(180px,1.3fr)] bg-muted px-4 py-3 text-xs font-semibold text-muted-foreground"><span>分析能力</span><span>实际工具</span></div>{health?.capabilities.map((item) => <div key={item.capability} className="grid grid-cols-[minmax(140px,.7fr)_minmax(180px,1.3fr)] border-t border-border px-4 py-3 text-sm"><span>{item.capability}</span><code className="truncate text-xs text-muted-foreground">{item.toolName ?? "未发现"}</code></div>)}</div></section>
    <section className="mt-10"><h2 className="text-lg font-semibold">动态工具清单</h2>{!health?.tools.length ? <div className="mt-4 border-y border-border py-10 text-center text-sm text-muted-foreground"><Server className="mx-auto mb-3 size-6" />当前没有可展示的真实工具</div> : <div className="mt-4 grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2">{health.tools.map((tool) => <div key={tool.name} className="bg-card p-4"><code className="text-xs font-semibold">{tool.name}</code><p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{tool.description || "服务未提供工具说明"}</p></div>)}</div>}</section>
  </div>;
}
