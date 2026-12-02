"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Save } from "lucide-react";

export function SettingsPanel({ configuration }: { configuration: { supabaseConfigured: boolean; mcpConfigured: boolean; aiConfigured: boolean; model: string } }) {
  const [settings, setSettings] = useState({ defaultSiteId: "MLM", defaultLanguage: "ES-MX", defaultImageRatio: "1:1", defaultImageCount: 10 });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (configuration.supabaseConfigured) void fetch("/api/settings", { cache: "no-store" }).then((response) => response.json()).then((payload) => { if (payload.success) setSettings({ defaultSiteId: payload.data.default_site_id, defaultLanguage: payload.data.default_language, defaultImageRatio: payload.data.default_image_ratio, defaultImageCount: payload.data.default_image_count }); }); }, [configuration.supabaseConfigured]);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); const response = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) }); const payload = await response.json(); setMessage(response.ok ? "偏好已保存" : payload.error?.message ?? "保存失败"); setBusy(false); }
  return <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-10">
    <div><p className="mb-2 text-xs font-semibold text-muted-foreground">工作台偏好</p><h1 className="text-3xl font-semibold tracking-normal">设置</h1><p className="mt-2 text-sm text-muted-foreground">服务密钥只从服务器环境变量读取，不会出现在浏览器设置中。</p></div>
    <section className="mt-8"><h2 className="text-lg font-semibold">服务配置</h2><div className="mt-4 divide-y divide-border overflow-hidden rounded-md border border-border">{[["Supabase 项目与鉴权", configuration.supabaseConfigured], ["MCP 市场数据", configuration.mcpConfigured], [`AI 模型 · ${configuration.model}`, configuration.aiConfigured]].map(([label, ready]) => <div key={String(label)} className="flex items-center justify-between px-4 py-4 text-sm"><span>{label}</span><span className={`flex items-center gap-1.5 text-xs font-semibold ${ready ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>{ready && <Check className="size-3.5" />}{ready ? "已配置" : "未配置"}</span></div>)}</div></section>
    <form onSubmit={submit} className="mt-10"><h2 className="text-lg font-semibold">项目默认值</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">
      <label className="text-sm font-medium">默认站点<select className="mt-2 h-10 w-full rounded-md border border-border bg-background px-3" value={settings.defaultSiteId} onChange={(event) => setSettings({ ...settings, defaultSiteId: event.target.value })}><option value="MLM">MLM · 墨西哥</option><option value="MLB">MLB · 巴西</option><option value="MLA">MLA · 阿根廷</option><option value="MLC">MLC · 智利</option><option value="MCO">MCO · 哥伦比亚</option></select></label>
      <label className="text-sm font-medium">默认文案语言<input className="mt-2 h-10 w-full rounded-md border border-border bg-background px-3" value={settings.defaultLanguage} onChange={(event) => setSettings({ ...settings, defaultLanguage: event.target.value })} /></label>
      <label className="text-sm font-medium">默认图片比例<select className="mt-2 h-10 w-full rounded-md border border-border bg-background px-3" value={settings.defaultImageRatio} onChange={(event) => setSettings({ ...settings, defaultImageRatio: event.target.value })}><option>1:1</option><option>4:5</option><option>3:4</option><option>9:16</option><option>16:9</option></select></label>
      <label className="text-sm font-medium">默认图片数量<input type="number" min={1} max={10} className="mt-2 h-10 w-full rounded-md border border-border bg-background px-3" value={settings.defaultImageCount} onChange={(event) => setSettings({ ...settings, defaultImageCount: Number(event.target.value) })} /></label>
    </div><div className="mt-6 flex items-center gap-4"><button type="submit" disabled={!configuration.supabaseConfigured || busy} className="flex h-10 items-center gap-2 rounded-md bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-40"><Save className="size-4" />保存偏好</button>{message && <span role="status" className="text-sm text-muted-foreground">{message}</span>}</div></form>
    <section className="mt-10 border-t border-border pt-8"><h2 className="text-lg font-semibold">服务配置</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">市场数据、AI 与账号服务均由服务器环境变量统一配置，浏览器端不会读取或保存访问密钥。</p></section>
  </div>;
}
