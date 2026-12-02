"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Activity, ArrowLeft, FolderKanban, LayoutDashboard, LogIn, LogOut, Menu, Settings, X } from "lucide-react";
import { StudioBrandMark } from "../studio-brand-mark";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type ConfigurationStatus = {
  mcpConfigured: boolean;
  aiConfigured: boolean;
  supabaseConfigured: boolean;
  model: string;
  demoMode: boolean;
};

const navigation = [
  { href: "/workspace", label: "市场视觉分析", icon: LayoutDashboard },
  { href: "/projects", label: "分析项目", icon: FolderKanban },
  { href: "/mcp-status", label: "数据连接", icon: Activity },
  { href: "/settings", label: "偏好设置", icon: Settings },
];

export function VisualFlowShell({
  children,
  configuration,
  userEmail,
}: {
  children: React.ReactNode;
  configuration: ConfigurationStatus;
  userEmail: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const requiredServices = pathname === "/workspace"
    ? [configuration.mcpConfigured, configuration.aiConfigured]
    : [configuration.supabaseConfigured, configuration.mcpConfigured, configuration.aiConfigured];
  const configuredCount = requiredServices.filter(Boolean).length;
  const serviceCount = requiredServices.length;
  const servicesReady = configuredCount === serviceCount;

  async function signOut() {
    await createSupabaseBrowserClient()?.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const sidebar = (
    <>
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="内部工作台首页">
          <StudioBrandMark className="size-8 shrink-0" />
          <span className="min-w-0">
            <strong className="block truncate text-sm">内部工作台</strong>
            <span className="block text-[11px] text-muted-foreground">视觉市场分析</span>
          </span>
        </Link>
        <button type="button" className="grid size-8 place-items-center rounded-md hover:bg-muted lg:hidden" onClick={() => setMobileOpen(false)} aria-label="关闭导航">
          <X className="size-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navigation.map((item) => {
          const active = pathname === item.href || (item.href === "/projects" && pathname?.startsWith("/projects/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                active
                  ? "bg-[linear-gradient(90deg,rgba(98,168,255,.14),transparent)] text-foreground ring-1 ring-inset ring-border"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <item.icon className={cn("size-4", active && "text-[#62a8ff] dark:text-[#7dd3fc]")} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <div className="mb-3 flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">服务状态</span>
          <span className={servicesReady ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>{configuredCount}/{serviceCount} 已配置</span>
        </div>
        {userEmail ? (
          <button type="button" onClick={signOut} className="flex h-9 w-full items-center gap-2 rounded-md px-3 text-left text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
            <LogOut className="size-4" />
            <span className="min-w-0 flex-1 truncate">{userEmail}</span>
          </button>
        ) : (
          <Link href="/login" className="flex h-9 items-center gap-2 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
            <LogIn className="size-4" />登录
          </Link>
        )}
        <Link href="/" className="mt-1 flex h-9 items-center gap-2 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-4" />返回创作工作台
        </Link>
      </div>
    </>
  );

  return (
    <div className="visualflow-shell min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-border bg-background lg:flex lg:flex-col">{sidebar}</aside>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/35 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-background transition-transform lg:hidden", mobileOpen ? "translate-x-0" : "-translate-x-full")}>{sidebar}</aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" className="grid size-9 place-items-center rounded-md hover:bg-muted lg:hidden" onClick={() => setMobileOpen(true)} aria-label="打开导航">
              <Menu className="size-5" />
            </button>
            <div>
              <div className="text-sm font-semibold">内部工作台</div>
              <div className="text-[11px] text-muted-foreground">{configuration.model} · Mercado Libre</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("size-2 rounded-full", servicesReady ? "bg-emerald-500" : "bg-amber-500")} />
            <span className="hidden text-muted-foreground sm:inline">{servicesReady ? "分析服务就绪" : "需要完成服务配置"}</span>
          </div>
        </header>
        <main className="min-h-[calc(100vh-4rem)]">{children}</main>
      </div>
    </div>
  );
}

export function ConfigurationNotice({ configuration }: { configuration: ConfigurationStatus }) {
  const pathname = usePathname();
  const missing = [
    pathname !== "/workspace" && !configuration.supabaseConfigured && "Supabase",
    !configuration.mcpConfigured && "市场数据 MCP",
    !configuration.aiConfigured && "AI 模型",
  ].filter(Boolean);
  if (!missing.length) return null;
  return (
    <div className="flex flex-col gap-3 border-b border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <p className="flex items-center gap-2">
        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden />
        <span><strong className="font-semibold text-foreground">服务尚未就绪：</strong>{missing.join("、")} 未配置。当前不会生成或保存模拟结果。</span>
      </p>
      <Link href="/settings" className="shrink-0 font-semibold text-foreground underline underline-offset-4 hover:opacity-80">查看配置项</Link>
    </div>
  );
}
