"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import type { VideoPage, VideoSort } from "@/lib/chuhaijiang/recent-videos";
import { api } from "./api";

const publishedTime = new Intl.DateTimeFormat("zh-CN", { timeZone:"Asia/Shanghai", month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23" });
const numbers = new Intl.NumberFormat("zh-CN");
function Metric({ value }: { value:number | null }) {
  return value === null ? <span className="chj-video-missing">暂无数据</span> : <strong>{numbers.format(value)}</strong>;
}

export function RecentVideos({ active, connected }: { active:boolean; connected:boolean }) {
  if (!connected) return <section><h2>最近发布的视频</h2><p>连接出海匠后，即可查看全部已绑定账号的视频表现。</p></section>;
  return <VideoList active={active} />;
}

function VideoList({active}: {active:boolean}) {
  const [days,setDays] = useState(7);
  const [sort,setSort] = useState<VideoSort>("display_time");
  const [page,setPage] = useState(1);
  const [until,setUntil] = useState(() => Math.floor(Date.now()/1000));
  const [visible,setVisible] = useState(false);
  const [response,setResponse] = useState<{key:string;data?:VideoPage;error?:string}>();
  const key = [days,sort,page,until].join("/");
  const current = response?.key === key ? response : undefined;
  const data = current?.data;

  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update(); document.addEventListener("visibilitychange",update);
    return () => document.removeEventListener("visibilitychange",update);
  },[]);
  useEffect(() => {
    if (!active || !visible) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api<VideoPage>({operation:"recentVideos", days, sort, page, until},controller.signal);
        if (!controller.signal.aborted) setResponse({key,data});
      } catch (error) {
        if (!controller.signal.aborted) setResponse({key,error:error instanceof Error ? error.message : "读取视频失败"});
      }
    },150);
    return () => { clearTimeout(timer); controller.abort(); };
  },[active,visible,days,sort,page,until,key]);

  function refresh() {setPage(1);setUntil(Math.floor(Date.now()/1000));}
  return <section className="chj-daily chj-videos">
    <header className="chj-daily-title"><div><h2>最近发布的视频</h2><p>全部已绑定账号 · 每条视频自发布以来的累计播放和归因订单</p></div>
      <button type="button" className="chj-update" onClick={refresh} disabled={!current}><RefreshCw size={16}/>刷新</button></header>
    <div className="chj-video-controls"><div className="chj-date-shortcuts" role="group" aria-label="发布时间范围">
      {[7,30,90].map(n => <button type="button" key={n} aria-pressed={n===days} onClick={()=>{setDays(n);setPage(1);}}>近 {n} 天</button>)}</div>
      <div className="chj-date-shortcuts" role="group" aria-label="视频排序">{([["display_time","最新发布"],["views","播放最多"],["orders","出单最多"]] as const).map(([value,label]) =>
        <button type="button" key={value} aria-pressed={sort===value} onClick={()=>{setSort(value);setPage(1);}}>{label}</button>)}</div></div>
    {!current ? <p role="status" className="chj-video-state">正在读取全部账号的视频…</p> : current.error ? <p role="alert" className="chj-error">{current.error} <button type="button" onClick={refresh}>重试</button></p> :
      data && <><p className="chj-video-count">共 {numbers.format(data.total)} 条视频 · 发布时间为北京时间</p>
      {data.videos.length ? <table className="chj-video-table"><thead><tr><th scope="col">视频 / 发布时间</th><th scope="col">发布账号</th><th scope="col">播放量</th><th scope="col">出单数</th></tr></thead><tbody>
        {data.videos.map(video=><tr key={video.key}><td>
          {/* Upstream covers can be short-lived URLs on several social platforms. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="chj-video-cell">{video.cover && <img className="chj-video-cover" src={video.cover} width={96} height={128} loading="lazy" alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true;}} />}<div>
          {video.url ? <a className="chj-video-title" title={video.title} href={video.url} target="_blank" rel="noreferrer">{video.title}</a> : <b className="chj-video-title" title={video.title}>{video.title}</b>}
          <small>{video.published ? publishedTime.format(video.published*1000) : "发布时间未知"}</small></div></div></td>
          <td>{video.profileUrl ? <a className="chj-account-link" href={video.profileUrl} target="_blank" rel="noopener noreferrer" title={`打开 ${video.account} 的 TikTok 主页`}>{video.account}</a> : video.account}<small>{video.platform}</small></td><td data-label="播放"><Metric value={video.views}/></td>
          <td data-label="出单"><Metric value={video.orders}/></td></tr>)}</tbody></table> : <p className="chj-video-state">这一页没有视频。可扩大时间范围或返回上一页。</p>}
      {(page>1 || data.hasNext) && <nav className="chj-video-pager" aria-label="视频分页"><button type="button" disabled={page===1} onClick={()=>setPage(n=>n-1)}><ChevronLeft size={15}/>上一页</button><span>第 {page} 页</span><button type="button" disabled={!data.hasNext} onClick={()=>setPage(n=>n+1)}>下一页<ChevronRight size={15}/></button></nav>}</>}
  </section>;
}
