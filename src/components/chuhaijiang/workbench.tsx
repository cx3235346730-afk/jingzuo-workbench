"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Link2, RefreshCw } from "lucide-react";
import { needsReview, toolGroups, toolNames, type ToolSchema } from "@/lib/chuhaijiang/tools";
import { countries, Parameters } from "./parameters";
import { api } from "./api";
import { officeHostOrigin, officeOrigin, sharedOfficeOrigin, type OfficeScope } from "@/lib/chuhaijiang/office";
import { RecentVideos } from "./recent-videos";
import { ChannelDaily } from "./channel-daily";
import { BatchPublish } from "./batch-publish";
import { ProfitCalculator, Results } from "./results";
import "./workbench.css";

type Account = { channel: string; data?: { remaining_percentage?: number; chuhaibei_balance?: { available?: boolean; total_remaining?: number }; [key: string]: unknown } };
type Connection = { connected: boolean; account?: Account; sharedScope?: OfficeScope; tools?: { name: string; schema: ToolSchema }[] };
type Args = Record<string, unknown>;

const searchSchema: ToolSchema = { type: "object", required: ["country","entity","keyword"], properties: {
  entity: { enum: ["products","creators","videos","sellers","ads","lives","creatives"] }, country: { enum: Object.keys(countries) }, keyword: { type: "string", minLength: 1 },
  category: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 10 }, offset: { type: "integer", minimum: 0 },
} };
export function ChuhaijiangWorkbench({ active = true }: { active?: boolean }) {
  const [mode, setMode] = useState<"videos" | "daily" | "publish" | "tools">("videos");
  const [connection, setConnection] = useState<Connection>({ connected: false });
  const [group, setGroup] = useState(0);
  const [name, setName] = useState("search");
  const [args, setArgs] = useState<Args>({ entity: "products" });
  const [raw, setRaw] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [busy, setBusy] = useState(true);
  const [origin, setOrigin] = useState("");
  const [deviceCode, setDeviceCode] = useState("");
  const office = origin === officeOrigin;
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ value: unknown }>();
  const [review, setReview] = useState<Args>();
  const [file, setFile] = useState<File>();
  const [reviewedCanvas, setReviewedCanvas] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const remote = connection.tools?.find(tool => tool.name === name);
  const schema = name === "search" ? searchSchema : remote?.schema;
  const member = connection.account?.channel === "member_connector";
  const quota = connection.account?.data?.remaining_percentage;
  const balance = connection.account?.data?.chuhaibei_balance;

  useEffect(() => {
    const controller = new AbortController();
    const location = new URL(window.location.href);
    setOrigin(location.origin);
    if (location.searchParams.get("tab") === "publish") setMode("publish");
    const outcome = location.searchParams.get("chj_auth");
    if (outcome) {
      location.searchParams.delete("chj_auth");
      window.history.replaceState(window.history.state, "", location);
      if (outcome !== "ok") setError(outcome === "cancelled" ? "已取消出海匠授权。" : "本次授权未完成，请重新连接。");
    }
    api<Connection>(undefined, controller.signal).then(setConnection).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, []);

  function selectTool(value: string) {
    setName(value); setArgs(value === "search" ? { entity: "products" } : {}); setResult(undefined); setReview(undefined);
    setRaw(false); setFile(undefined); setReviewedCanvas(false); setError(""); setFormVersion(v => v + 1);
  }
  async function shareOffice(scope: OfficeScope | "off") {
    setBusy(true); setError("");
    try {
      await api({operation:"officeShare",scope});
      setConnection(previous => ({...previous,sharedScope:scope === "off" ? undefined : scope}));
    } catch (e) { setError(e instanceof Error ? e.message : "更新办公室共享失败。"); }
    finally { setBusy(false); }
  }
  async function updateConnection(operation: "refresh" | "connect" | "disconnect" | "officeAuthorize" | "officeRedeem") {
    setBusy(true); setError(""); setReview(undefined);
    try {
      if (operation === "connect" || operation === "officeAuthorize") { const response = await api<{url:string}>({ operation }); window.location.assign(response.url); return; }
      if (operation === "officeRedeem") { await api({ operation, code: deviceCode }); setDeviceCode(""); }
      setConnection(await api<Connection>(operation === "disconnect" ? { operation } : undefined)); setResult(undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "更新连接失败。"); }
    finally { setBusy(false); }
  }
  async function run(payload: Args, confirmed = false) {
    setBusy(true); setError(""); setReview(undefined); setResult(undefined);
    try {
      const response = await api<{result: unknown}>({ operation: "call", name, args: payload, confirmed });
      let value = response.result;
      if (name === "upload_file" && file) {
        const container = value as { url?: string; data?: { url?: string } };
        const uploadUrl = container?.url ?? container?.data?.url;
        if (!uploadUrl || !uploadUrl.startsWith("https://")) throw new Error("没有取得可用的素材上传地址。");
        const put = await fetch(uploadUrl, { method: "PUT", credentials: "omit", body: file, headers: { "Content-Type": file.type || "application/octet-stream" } });
        if (!put.ok) throw new Error("素材上传失败，请重新选择文件后上传。");
        const metadata = { ...(container.data ?? container) }; delete metadata.url;
        value = { ...metadata, status: "素材已上传" };
      }
      setResult({ value });
    } catch (e) { setError(e instanceof Error ? e.message : "调用失败。"); }
    finally { setBusy(false); }
  }
  function submit(event: FormEvent) {
    event.preventDefault(); setError(""); setResult(undefined);
    try {
      const payload: Args = raw ? JSON.parse(jsonText) : args;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("参数应为一个 JSON 对象。");
      if (needsReview(name, payload)) { setReviewedCanvas(false); setReview(payload); }
      else void run(payload);
    } catch (e) { setError(e instanceof SyntaxError ? "参数 JSON 格式有误。" : (e as Error).message); }
  }

  const labels = Object.entries(toolGroups[group]?.tools ?? {}).filter(([tool]) => connection.connected ? connection.tools?.some(item => item.name === tool) : tool !== "amazon");
  return <div className="chj-panel">
    <section className="chj-account"><div><h2><Link2 size={19} />{connection.connected ? member ? "已连接 · 会员通道" : "已连接 · 商业通道" : "连接出海匠账号"}</h2>
      <p>{connection.connected ? member ? [typeof quota === "number" ? "7 天额度剩余 " + quota + "%" : "", balance?.available ? "可用出海贝 " + balance.total_remaining?.toLocaleString("zh-CN") : ""].filter(Boolean).join(" · ") : "数据及生成费用使用商业 API credits。" : "通过出海匠官方授权，在工作台查询 TikTok Shop 数据、制作内容和管理店铺。"}</p></div>
      <div className="chj-actions">{connection.connected && <button type="button" disabled={busy} onClick={() => void updateConnection("refresh")}><RefreshCw size={15} />刷新</button>}
      {(!office || connection.connected) && <button type="button" className="studio-button secondary" disabled={busy} onClick={() => void updateConnection(connection.connected ? "disconnect" : "connect")}>{connection.connected ? "断开连接" : "连接出海匠"}</button>}</div></section>
    {origin === officeHostOrigin && connection.connected && <section className="chj-account"><div>
      <h2>办公室共享</h2>{connection.sharedScope && <a href={sharedOfficeOrigin+"/"}>{sharedOfficeOrigin}/</a>}
      <p>同一办公室网络的同事可以直接打开共享网址。</p></div>
      <div className="chj-mode" role="group" aria-label="同事可用的功能">
        <button type="button" disabled={busy} aria-pressed={!connection.sharedScope} onClick={() => void shareOffice("off")}>关闭共享</button>
        <button type="button" disabled={busy} aria-pressed={connection.sharedScope === "reports"} onClick={() => void shareOffice("reports")}>共享视频和日报</button>
        <button type="button" disabled={busy} aria-pressed={connection.sharedScope === "publish"} onClick={() => void shareOffice("publish")}>共享数据和批量发布</button>
      </div></section>}
    {office && !connection.connected && <form className="chj-review" onSubmit={event => {event.preventDefault(); void updateConnection("officeRedeem");}}>
      <p><a href={sharedOfficeOrigin+"/"}>直接进入办公室共享工作台</a></p>
      <h3>连接这台办公室电脑</h3><p>请在主机工作台点「为办公室电脑授权」。完成出海匠登录后，在这里输入主机显示的一次性授权码。</p>
      <label>主机授权码<input value={deviceCode} onChange={event => setDeviceCode(event.target.value)} maxLength={24} placeholder="XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} required /></label>
      <button type="submit" className="studio-button primary" disabled={busy || !deviceCode.trim()}>连接这台电脑</button>
    </form>}
    {error && <p className="chj-error" role="alert">{error}</p>}
    <div className="chj-mode" role="group" aria-label="工作模式"><button aria-pressed={mode === "videos"} onClick={() => setMode("videos")}>全部账号视频</button><button aria-pressed={mode === "publish"} onClick={() => setMode("publish")}>批量发布</button><button aria-pressed={mode === "daily"} onClick={() => setMode("daily")}>渠道号日报</button><button aria-pressed={mode === "tools"} onClick={() => setMode("tools")}>更多工具</button></div>
    <BatchPublish key={connection.connected ? "connected" : "offline"} active={active && mode === "publish"} connected={connection.connected} member={member} />
    {mode === "videos" && <RecentVideos active={active} connected={connection.connected} />}
    {mode === "daily" && <ChannelDaily active={active} connected={connection.connected} checking={busy} />}
    {mode === "tools" && <><nav className="chj-tabs" aria-label="出海匠功能">{[...toolGroups.map(g => g.label), "利润测算"].map((label, index) => <button type="button" key={label} aria-pressed={index === group} disabled={busy} onClick={() => { setGroup(index); selectTool(Object.keys(toolGroups[index]?.tools ?? {}).find(tool => !connection.connected || connection.tools?.some(t => t.name === tool)) ?? ""); }}>{label}</button>)}</nav>
    {group === 3 ? <ProfitCalculator /> : <section><form onSubmit={submit}><fieldset disabled={busy || !!review}><label>选择工具<select value={name} onChange={e => selectTool(e.target.value)}>{labels.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      {name === "upload_file" && <label>本地素材<input type="file" onChange={e => { const item = e.target.files?.[0]; setFile(item); if (item) setArgs({ file_name: item.name, content_type: item.type || "application/octet-stream", accelerated: true }); }} /></label>}
      {schema && <div className="chj-params">
      {raw ? <label>请求参数（JSON）<textarea rows={7} required value={jsonText} onChange={e => setJsonText(e.target.value)} /></label> : <Parameters key={name + formVersion} schema={schema} value={args} onChange={setArgs} />}
      <button type="button" className="chj-link" onClick={() => { if (raw) { try { const value = JSON.parse(jsonText); if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(); setArgs(value); setFormVersion(v => v + 1); } catch { setError("参数应为一个 JSON 对象。"); return; } } else setJsonText(JSON.stringify(args, null, 2)); setRaw(!raw); setError(""); }}>{raw ? "使用表单" : "编辑完整参数 JSON"}</button>
      {remote && <details><summary>平台参数说明</summary><pre>{JSON.stringify(remote.schema, null, 2)}</pre></details>}</div>}
      {!schema && !connection.connected && <p>连接后将载入此工具的可用操作与参数。</p>}
      <button className="studio-button primary" disabled={!connection.connected || !remote || busy} type="submit">{busy ? "处理中…" : group === 0 ? "查询数据" : "提交操作"}</button></fieldset></form>
      {review && <div className="chj-review" role="group" aria-label="操作确认"><h3>确认{toolNames.get(name)}</h3><p>{name === "ai_generate" || (name === "canvas" && review.action === "generate") ? "本次生成可能扣费，实际费用以出海匠返回为准。" : "请核对目标账号、素材和操作内容。"}</p><pre>{JSON.stringify(review, null, 2)}</pre>
      {name === "canvas" && review.action === "generate" && <label><input type="checkbox" checked={reviewedCanvas} onChange={e => setReviewedCanvas(e.target.checked)} />我已查看画布并核对本次生成节点与素材</label>}
      <div className="chj-actions"><button type="button" onClick={() => setReview(undefined)}>返回修改</button><button type="button" className="studio-button primary" disabled={name === "canvas" && review.action === "generate" && !reviewedCanvas} onClick={() => void run(review, true)}>确认执行</button></div></div>}
      {result && <Results data={result.value} />}</section>}</>}
  </div>;
}
