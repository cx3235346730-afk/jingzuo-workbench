"use client";

import { CheckCircle2, CloudOff, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

type HealthState = "checking" | "online" | "degraded";

export function WorkspaceStatus({ darkMode, compact = false }: { darkMode: boolean; compact?: boolean }) {
  const [health, setHealth] = useState<HealthState>("checking");

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;

    const checkHealth = async () => {
      controller?.abort();
      controller = new AbortController();

      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await response.json()) as { status?: string };
        if (!cancelled) setHealth(response.ok && data.status === "ok" ? "online" : "degraded");
      } catch {
        if (!cancelled && !controller.signal.aborted) setHealth("degraded");
      }
    };

    void checkHealth();
    const intervalId = window.setInterval(checkHealth, 30_000);

    return () => {
      cancelled = true;
      controller?.abort();
      window.clearInterval(intervalId);
    };
  }, []);

  const label = health === "checking" ? "正在检查" : health === "online" ? "本地服务正常" : "本地服务需检查";
  const Icon = health === "checking" ? LoaderCircle : health === "online" ? CheckCircle2 : CloudOff;

  return (
    <span
      className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors ${
        darkMode ? "border-white/10 bg-white/[.045] text-[#adb0b8]" : "border-[#d7d8de] bg-white text-[#62636a]"
      }`}
      role="status"
      aria-live="polite"
      title={health === "online" ? "本地网关、图片接口与工作区存储已连接" : "请检查本地网关、数据库与模型配置"}
    >
      <Icon className={`h-3.5 w-3.5 ${health === "checking" ? "animate-spin" : health === "online" ? "text-emerald-500" : "text-amber-500"}`} />
      {compact ? <span className="sr-only">{label}</span> : label}
    </span>
  );
}
