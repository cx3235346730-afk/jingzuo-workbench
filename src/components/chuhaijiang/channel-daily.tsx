"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown, Eye, RefreshCw, ShoppingBag } from "lucide-react";
import { calendarDay, moveDay, reportZones, type ChannelAccount, type DailyReport, type ReportZone } from "@/lib/chuhaijiang/daily-report";
import { api } from "./api";

export function ChannelDaily({active, connected, checking}: {active:boolean; connected:boolean; checking:boolean}) {
  if (!connected) return <section className="chj-daily"><h2>渠道号日报</h2><p>{checking ? "正在检查账号连接…" : "点击上方「连接出海匠」，即可按天查看播放量和出单数。"}</p></section>;
  return <Report active={active} />;
}

function Report({active}: {active:boolean}) {
  const [zone, setZone] = useState<ReportZone>("Asia/Shanghai");
  const today = calendarDay(zone);
  const yesterday = moveDay(today,-1);
  const [date, setDate] = useState(yesterday);
  const [visible, setVisible] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [accounts, setAccounts] = useState<ChannelAccount[]>([]);
  const [selected, setSelected] = useState<ChannelAccount>();
  const [more, setMore] = useState(false);
  const [page, setPage] = useState(1);
  const [listing, setListing] = useState(true);
  const [listError, setListError] = useState("");
  const [listRetry, setListRetry] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{key:string; report?:DailyReport; error?:string}>();
  const cache = useRef(new Map<string,{time:number; report:DailyReport}>());
  const picker = useRef<HTMLDetailsElement>(null);
  const key = [selected?.id,date,zone,refresh].join("/");
  const ready = active && visible;
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState === "visible");
    sync(); document.addEventListener("visibilitychange",sync);
    return () => document.removeEventListener("visibilitychange",sync);
  },[]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setListing(true); setListError("");
      try {
        const data = await api<{accounts:ChannelAccount[]; more:boolean}>({operation:"reportAccounts",keyword:keyword.trim(),page},controller.signal);
        if (controller.signal.aborted) return;
        setAccounts(previous => page === 1 ? data.accounts : [...new Map([...previous,...data.accounts].map(a => [a.id,a])).values()]);
        setMore(data.more);
        if (data.accounts.length) setSelected(current => current ?? data.accounts[0]);
      } catch (error) { if (!controller.signal.aborted) setListError((error as Error).message); }
      finally { if (!controller.signal.aborted) setListing(false); }
    },keyword ? 300 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  },[ready,keyword,page,listRetry]);
  useEffect(() => {
    if (!ready || !selected || !date || date > calendarDay(zone)) return;
    const cached = cache.current.get(key);
    if (cached && Date.now() - cached.time < 120000) {
      setResult({key, report:cached.report}); return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const report = await api<DailyReport>({operation:"dailyReport",account:selected.id,date,zone},controller.signal);
        if (controller.signal.aborted) return;
        cache.current.set(key,{time:Date.now(),report});
        setResult({key,report});
      } catch (error) { if (!controller.signal.aborted) setResult({key,error:(error as Error).message}); }
    },200);
    return () => { controller.abort(); clearTimeout(timer); };
  },[key,ready,selected,date,zone]);

  const current = result?.key === key ? result : undefined;
  const waiting = !!selected && !!date && !current;
  return <section className="chj-daily">
    <header className="chj-daily-title"><div><h2>渠道号日报</h2><p>选一个渠道号，查看当天的播放和出单。</p></div>
      <button type="button" className="chj-update" disabled={!selected || waiting} onClick={() => setRefresh(v => v+1)}><RefreshCw size={15} />刷新日报</button></header>
    <div className="chj-daily-filters"><div><span className="chj-caption">渠道号</span>
      <details ref={picker} className="chj-picker"><summary aria-label={"选择渠道号，当前" + (selected?.name ?? "未选择")}><span>{selected?.name ?? (listing ? "正在加载账号…" : "选择渠道号")}</span><ChevronDown size={16}/></summary>
      <div className="chj-options"><label><span className="sr-only">查找渠道号</span><input type="search" placeholder="搜索昵称或用户名" value={keyword} onChange={e => {setPage(1);setKeyword(e.target.value);setAccounts([]);setMore(false);setListing(true);}} /></label>
      <div className="chj-options-list">{accounts.map(account => <button type="button" key={account.id} onClick={() => {setSelected(account); if (picker.current) picker.current.open=false;}}>
        <span>{account.name}<small>{[account.username && "@"+account.username,account.region].filter(Boolean).join(" · ")}</small></span>{selected?.id === account.id && <Check size={16}/>}</button>)}
      {listing && <p role="status">正在加载…</p>}{!listing && !accounts.length && <p>{keyword ? "没有找到匹配的渠道号" : "没有可选渠道号"}</p>}</div>
      {more && <button type="button" disabled={listing} onClick={() => {setListing(true);setPage(n=>n+1);}}>加载更多账号</button>}</div></details></div>
      <div><label>日报日期<input type="date" value={date} max={today} onChange={e => {if(e.target.value && e.target.value <= today) setDate(e.target.value);}} /></label></div>
      <div className="chj-date-shortcuts">{[["昨天",yesterday],["今天",today]].map(([label,value]) => <button type="button" key={label} aria-pressed={date === value} onClick={() => setDate(value)}>{label}</button>)}</div>
    </div>
    {listError && <p role="alert">{listError} <button type="button" onClick={() => setListRetry(v=>v+1)}>重试加载账号</button></p>}
    {!listing && !selected && !listError && <p>请在出海匠绑定有带货订单读取权限的 TikTok Shop 渠道号，然后刷新账号列表。 <button type="button" onClick={() => setListRetry(v=>v+1)}>刷新账号列表</button></p>}
    {current?.error && <p role="alert">{current.error}</p>}
    <div className="chj-metrics" aria-live="polite" aria-busy={waiting}>
      {([{field:"views",label:"播放量",unit:"次",icon:Eye},{field:"orders",label:"出单数",unit:"单",icon:ShoppingBag}] as const).map(({field,label,unit,icon:Icon})=>{
        const metric=current?.report?.[field];
        return <article key={field}><div className="chj-metric-label"><Icon size={19}/><h3>{label}</h3></div>
          <strong>{metric?.value != null ? metric.value.toLocaleString("zh-CN") : "—"}</strong>{metric?.value != null && <span> {unit}</span>}
          <p>{metric?.note ?? (waiting ? "正在读取…" : current?.error ? "请刷新日报重试" : "等待渠道号数据")}</p></article>;
      })}
    </div>
    <footer className="chj-report-footer"><CalendarDays size={15}/><label>按<select aria-label="日报统计时区" value={zone} onChange={e => {const z=e.target.value as ReportZone;const end=calendarDay(z);setDate(date===yesterday ? moveDay(end,-1) : date===today || date>end ? end : date);setZone(z);}}>{Object.entries(reportZones).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select>统计</label></footer>
  </section>;
}
