"use client";

import { AlertTriangle, Home, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <section className="w-full max-w-lg rounded-[8px] border border-border bg-card p-8 text-center shadow-[0_24px_70px_rgba(15,23,42,.10)] dark:shadow-none">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/12 text-amber-500">
          <AlertTriangle className="h-6 w-6" />
        </span>
        <h1 className="mt-5 text-2xl font-bold">工作台刚刚遇到一个问题</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">当前内容仍保存在工作区中。可以重新加载当前页面，或返回主页后再继续。</p>
        <div className="mt-7 flex justify-center gap-3">
          <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-semibold text-background transition hover:-translate-y-0.5 hover:opacity-90">
            <RefreshCw className="h-4 w-4" />
            重新加载
          </button>
          <Link href="/" className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold transition hover:-translate-y-0.5 hover:bg-muted">
            <Home className="h-4 w-4" />
            返回主页
          </Link>
        </div>
      </section>
    </main>
  );
}
