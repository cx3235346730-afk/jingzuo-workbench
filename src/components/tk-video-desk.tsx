"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { tkPhases, type TkJob, type TkEvent } from "@/lib/tk-video";
import { createClientId } from "@/lib/client-id";

type Summary = Pick<TkJob,"id"|"product"|"phase"|"reason"|"created_at">;
type List = {jobs: Summary[]; enabled:boolean; executionEnabled:boolean};
type Detail = {job:TkJob; events:TkEvent[]};
const base="/api/tk-videos";
const panel="space-y-4 rounded-xl border border-border bg-card p-5";
const input="block w-full rounded-md border border-border bg-background px-3 py-2";
const button="rounded-md border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-50";
const date=(s:string)=>new Date(s).toLocaleString("zh-CN",{hour12:false});
const taskTitle=(job: Summary)=>job.product || `视频任务 ${job.id.slice(0,8)}`;
async function request<T>(path:string,options?: RequestInit):Promise<T> {
  const res=await fetch(path,{...options,cache:"no-store"});
  const data=await res.json();
  if (!res.ok) throw new Error(data.error?.message || "请求失败");
  return data;
}
export function TkVideoDesk() {
  const [list,setList]=useState<List>();
  const [page,setPage]=useState(0);
  const [selected,select]=useState("");
  const [detail,setDetail]=useState<Detail>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const form=useRef<HTMLFormElement>(null);
  const platform=useRef<HTMLInputElement>(null);
  const key=useRef("");
  const revision=useRef(0);
  const refresh=useCallback(async()=>{
    const turn=++revision.current;
    try {
      const [next,record]=await Promise.all([request<List>(base+"?page="+page),selected ? request<Detail>(base+"/"+selected) : undefined]);
      if (turn===revision.current) {setList(next);setDetail(record);}
    } catch(e) { if (turn===revision.current) setError(e instanceof Error?e.message:"加载失败"); }
  },[page,selected]);
  useEffect(()=>{
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden) void refresh();},6000);
    return ()=>clearInterval(timer);
  },[refresh]);
  async function create() {
    if (!form.current || busy) return;
    setBusy(true); setError("");
    try {
      const fd=new FormData(form.current);
      if (fd.get("file") instanceof File && !(fd.get("file") as File).size) fd.delete("file");
      key.current ||= sessionStorage.getItem("tk-video-submission") || createClientId();
      sessionStorage.setItem("tk-video-submission",key.current);
      fd.set("id",key.current);
      const {id}=await request<{id:string}>(base,{method:"POST",body:fd});
      key.current="";sessionStorage.removeItem("tk-video-submission");
      form.current.reset();setPage(0);select(id);void refresh();
    } catch(e) { setError(e instanceof Error?e.message:"提交失败"); }
    finally {setBusy(false);}
  }
  async function update(payload:Record<string,unknown>) {
    setBusy(true);setError("");
    try { await request(base+"/"+selected,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});await refresh(); }
    catch(e) {setError(e instanceof Error?e.message:"保存失败");} finally {setBusy(false);}
  }
  const job=detail?.job.id===selected?detail.job:undefined;
  const media=base+"/"+selected;
  return <div className="space-y-5 text-sm">
    {error && <p role="alert" className="rounded-md border border-amber-500/40 p-3">{error}</p>}
    <form ref={form} className={panel} onSubmit={e=>{e.preventDefault();void create();}}>
      <h2 className="text-lg font-semibold">新建任务</h2>
      <label className="block">参考图片<input className={input} name="file" type="file" accept="image/png,image/jpeg,image/webp" multiple/></label>
      <label className="block">制作要求<textarea className={input} name="prompt" maxLength={12000} rows={3}/></label>
      <button className={button} disabled={!list?.enabled || busy}>提交任务</button>
      {list?.enabled && !list.executionEnabled && <p className="text-muted-foreground">任务将排队等待店铺执行机。</p>}
      {list && !list.enabled && <p className="text-muted-foreground">商家页面流程尚未启用。</p>}
    </form>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
      <section className={panel}><h2 className="font-semibold">我的任务</h2>
        {list?.jobs.length===0 && <p className="text-muted-foreground">暂无任务</p>}
        {list?.jobs.map(j=><button className={button+" block w-full text-left"} type="button" key={j.id} aria-pressed={selected===j.id} onClick={()=>select(j.id)}>
          <strong className="break-all">{taskTitle(j)}</strong> · {tkPhases[j.phase]}<br/><small>{date(j.created_at)}</small>
          {j.reason && <span className="block">{j.reason}</span>}
        </button>)}
        {(page>0 || list?.jobs.length===30) && <div className="flex gap-2">
          <button className={button} disabled={!page} onClick={()=>setPage(p=>p-1)}>上一页</button>
          <button className={button} disabled={list?.jobs.length!==30} onClick={()=>setPage(p=>p+1)}>下一页</button></div>}
      </section>
      {job && <section className={panel} key={job.id}>
        <h2 className="text-lg font-semibold">{taskTitle(job)}</h2>
        <p>{tkPhases[job.phase]} · {date(job.created_at)} · 执行账号 {job.account}</p>
        {job.platform_id && <p>商家任务编号 {job.platform_id}</p>}
        {job.model_name && <p>生成模型 · {job.model_name}</p>}
        {job.video_preferences && <p>视频设置 · {job.video_preferences.count} 条 · 每条 {job.video_preferences.duration} 秒 · {job.video_preferences.resolution} · {job.video_preferences.ratio} · 含音频</p>}
        {job.prompt && <p className="whitespace-pre-wrap">{job.prompt}</p>}
        {job.inputs.length>0 && <ul>{job.inputs.map((f,i)=><li key={i}><a className="underline" href={media+"?input="+i} target="_blank" rel="noreferrer">{f.name}</a></li>)}</ul>}
        {job.reason && <p role="status">{job.reason}</p>}
        {job.phase==="manual" && <div className="space-y-2">
          {job.resume_phase==="reconcile" && <label>已人工核对的商家任务编号（可选）<input ref={platform} className={input} maxLength={200}/></label>}
          <button className={button} disabled={busy} onClick={()=>void update({op:"resume",platform:platform.current?.value.trim() || undefined})}>已处理，继续核对</button>
          {job.resume_phase==="reconcile" && !job.platform_id && <button className={button} disabled={busy} onClick={()=>{
            if (window.confirm("已在正确店铺核实这次提交没有创建任务？确认后将结束本次排队并允许下一条任务执行。"))
              void update({op:"closeUnsubmitted",confirmed:true});
          }}>已核实未提交，结束排队</button>}
        </div>}
        {job.expected_ids.filter(id=>Object.hasOwn(job.outputs,id)).map((id,i)=><div key={id}>
          <video controls preload="metadata" className="max-h-96 max-w-full rounded-lg" src={media+"?result="+encodeURIComponent(id)}/>
          <a className="underline" href={media+"?result="+encodeURIComponent(id)+"&download=1"}>下载成片 {i+1}</a>
        </div>)}
        {job.phase==="completed" && <label>人工验收<select className={input} value={job.review} disabled={busy} onChange={e=>void update({op:"review",value:e.target.value})}>
          <option value="pending">待验收</option><option value="accepted">已通过</option><option value="rejected">未通过</option>
        </select></label>}
        <h3 className="font-semibold">执行记录</h3>
        <ul className="space-y-1 text-muted-foreground">{detail?.events.map(event=><li key={event.id}>{date(event.created_at)}　{event.message}</li>)}
          <li>{date(job.created_at)}　任务已保存，进入队列</li></ul>
      </section>}
    </div>
  </div>;
}
