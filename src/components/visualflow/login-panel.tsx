"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginPanel({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return setMessage("Supabase 尚未配置");
    setLoading(true);
    setMessage("");
    const destination = new URLSearchParams(window.location.search).get("next") === "/workspace/tk-videos"
      ? "/workspace/tk-videos" : "/workspace";
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${destination}` } });
    setLoading(false);
    if (result.error) return setMessage(result.error.message);
    if (mode === "signup" && !result.data.session) return setMessage("验证邮件已发送，请完成邮箱验证");
    router.replace(destination);
    router.refresh();
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7.5rem)] max-w-md items-center px-4 py-12">
      <div className="w-full">
        <div className="mb-8">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">内部工作台</p>
          <h1 className="text-3xl font-semibold tracking-normal">登录<span className="qyh-gradient-text">分析工作台</span></h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">项目、市场数据调用记录和视觉策略报告仅对当前账号可见。</p>
        </div>
        <div className="mb-5 grid grid-cols-2 rounded-md bg-muted p-1">
          <button type="button" onClick={() => setMode("login")} className={`h-9 rounded-md text-sm font-medium ${mode === "login" ? "bg-background shadow-sm" : "text-muted-foreground"}`}>登录</button>
          <button type="button" onClick={() => setMode("signup")} className={`h-9 rounded-md text-sm font-medium ${mode === "signup" ? "bg-background shadow-sm" : "text-muted-foreground"}`}>注册</button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">邮箱
            <span className="mt-2 flex h-11 items-center gap-2 rounded-md border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ring/30">
              <Mail className="size-4 text-muted-foreground" />
              <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" autoComplete="email" />
            </span>
          </label>
          <label className="block text-sm font-medium">密码
            <span className="mt-2 flex h-11 items-center gap-2 rounded-md border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ring/30">
              <KeyRound className="size-4 text-muted-foreground" />
              <input type="password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" autoComplete={mode === "login" ? "current-password" : "new-password"} />
            </span>
          </label>
          {message && <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm">{message}</p>}
          <button type="submit" disabled={!configured || loading} className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-foreground text-sm font-semibold text-background disabled:opacity-45">
            {loading ? "请稍候" : mode === "login" ? "登录" : "创建账号"}<ArrowRight className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
