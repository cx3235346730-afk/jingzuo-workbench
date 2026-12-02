"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Copy, FileSearch, MoreHorizontal, Plus, Search, Trash2 } from "lucide-react";
import type { ProjectRow } from "@/lib/visualflow/repository";
import { cn } from "@/lib/utils";

const statusLabels: Record<ProjectRow["status"], string> = { draft: "草稿", analyzing: "分析中", completed: "已完成", failed: "失败", cancelled: "已取消" };

export function ProjectsList({ configured }: { configured: boolean }) {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(configured);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | ProjectRow["status"]>("all");
  const [menu, setMenu] = useState<string | null>(null);

  async function load() {
    if (!configured) return;
    setLoading(true);
    const response = await fetch("/api/projects", { cache: "no-store" });
    const payload = await response.json();
    if (response.ok && payload.success) setProjects(payload.data);
    else setMessage(payload.error?.message ?? "项目读取失败");
    setLoading(false);
  }

  useEffect(() => {
    if (!configured) return;
    let active = true;
    void fetch("/api/projects", { cache: "no-store" })
      .then((response) => response.json().then((payload) => ({ response, payload })))
      .then(({ response, payload }) => {
        if (!active) return;
        if (response.ok && payload.success) setProjects(payload.data);
        else setMessage(payload.error?.message ?? "项目读取失败");
        setLoading(false);
      });
    return () => { active = false; };
  }, [configured]);

  const filtered = useMemo(() => projects.filter((project) => {
    const matchSearch = `${project.name} ${project.product_name}`.toLowerCase().includes(search.toLowerCase());
    return matchSearch && (status === "all" || project.status === status);
  }), [projects, search, status]);

  async function duplicate(id: string) {
    const response = await fetch(`/api/projects/${id}/duplicate`, { method: "POST" });
    const payload = await response.json();
    setMessage(response.ok ? "项目副本已创建" : payload.error?.message ?? "复制失败");
    setMenu(null);
    if (response.ok) await load();
  }

  async function remove(id: string) {
    if (!window.confirm("删除后无法恢复，确定删除这个项目吗？")) return;
    const response = await fetch(`/api/projects/${id}`, { method: "DELETE" });
    const payload = await response.json();
    setMessage(response.ok ? "项目已删除" : payload.error?.message ?? "删除失败");
    setMenu(null);
    if (response.ok) setProjects((current) => current.filter((project) => project.id !== id));
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="mb-2 text-xs font-semibold text-muted-foreground">项目资料库</p><h1 className="text-3xl font-semibold tracking-normal">分析<span className="qyh-gradient-text">项目</span></h1><p className="mt-2 text-sm text-muted-foreground">查看报告、继续失败任务或复制已有输入。</p></div>
        <Link href="/workspace" className="flex h-10 items-center justify-center gap-2 rounded-md bg-foreground px-4 text-sm font-semibold text-background transition hover:-translate-y-0.5 hover:opacity-90"><Plus className="size-4" />新建分析</Link>
      </div>

      <div className="mt-8 flex flex-col gap-3 border-y border-border py-4 sm:flex-row sm:items-center">
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md border border-border px-3 transition focus-within:border-foreground/40"><Search className="size-4 text-muted-foreground" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索项目或产品" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
        <div className="flex overflow-x-auto rounded-md bg-muted p-1">
          {(["all", "draft", "analyzing", "completed", "failed"] as const).map((value) => <button key={value} type="button" onClick={() => setStatus(value)} className={cn("h-8 shrink-0 rounded-md px-3 text-xs font-medium transition", status === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}>{value === "all" ? "全部" : statusLabels[value]}</button>)}
        </div>
      </div>

      {message && <p role="status" className="mt-4 text-sm text-muted-foreground">{message}</p>}
      {!configured && <div className="mt-12 border-y border-border py-14 text-center"><FileSearch className="mx-auto size-7 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">项目数据库未配置</h2><p className="mt-2 text-sm text-muted-foreground">完成 Supabase 配置和数据库迁移后，这里会显示真实项目。</p></div>}
      {loading && <div className="mt-8 grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2 xl:grid-cols-3">{[0,1,2].map((item) => <div key={item} className="h-48 animate-pulse bg-card p-5"><div className="h-4 w-1/2 bg-muted" /><div className="mt-4 h-3 w-3/4 bg-muted" /></div>)}</div>}
      {!loading && configured && !filtered.length && <div className="mt-12 border-y border-border py-14 text-center"><FileSearch className="mx-auto size-7 text-muted-foreground" /><h2 className="mt-4 text-lg font-semibold">还没有匹配的项目</h2><p className="mt-2 text-sm text-muted-foreground">新建一次分析，或调整当前筛选条件。</p></div>}
      {!loading && filtered.length > 0 && <div className="mt-8 grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((project) => <article key={project.id} className="qyh-card-hover relative flex min-h-52 flex-col bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <span className={cn("rounded-full px-2 py-1 text-[11px] font-semibold", project.status === "completed" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : project.status === "failed" ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300" : "bg-muted text-muted-foreground")}>{statusLabels[project.status]}</span>
            <button type="button" onClick={() => setMenu(menu === project.id ? null : project.id)} className="grid size-8 place-items-center rounded-md transition hover:bg-muted" aria-label="项目操作"><MoreHorizontal className="size-4" /></button>
            {menu === project.id && <div className="absolute right-5 top-12 z-10 w-36 rounded-md border border-border bg-popover p-1 shadow-xl"><button type="button" onClick={() => duplicate(project.id)} className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm transition hover:bg-muted"><Copy className="size-4" />复制项目</button><button type="button" onClick={() => remove(project.id)} className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm text-destructive transition hover:bg-destructive/10"><Trash2 className="size-4" />删除项目</button></div>}
          </div>
          <Link href={`/projects/${project.id}`} className="group mt-5 block"><h2 className="line-clamp-2 text-lg font-semibold transition group-hover:text-foreground">{project.name}</h2><p className="mt-2 line-clamp-1 text-sm text-muted-foreground">{project.product_name}</p></Link>
          <div className="mt-auto pt-5">
            <div className="mb-2 flex justify-between text-[11px] text-muted-foreground"><span>{project.site_id} · {project.output_language}</span><span>{project.progress}%</span></div>
            <progress value={project.progress} max={100} className="visualflow-progress block h-1.5 w-full" />
            <p className="mt-3 text-[11px] text-muted-foreground">更新于 {new Date(project.updated_at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
          </div>
        </article>)}
      </div>}
    </div>
  );
}
