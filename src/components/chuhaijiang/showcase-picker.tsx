"use client";
import { useEffect, useRef, useState } from "react";
import { connectorApiPath } from "./api";

type Product = { id:string; title:string; image?:string; showcaseStatus?:string };
export function ShowcasePicker({account,name,onPick,onClose}:{account:number;name:string;onPick:(id:string,title:string)=>void;onClose:()=>void}) {
  const modal=useRef<HTMLDialogElement>(null);
  const [keyword,setKeyword]=useState("");
  const [source,setSource]=useState<"shop"|"showcase">("shop");
  const [cursor,setCursor]=useState("");
  const [next,setNext]=useState("");
  const [rows,setRows]=useState<Product[]>([]);
  const [retry,setRetry]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [total,setTotal]=useState<number|null>(null);
  const pages=useRef(new Set<string>());
  const list=useRef<HTMLDivElement>(null);
  const more=useRef<HTMLButtonElement>(null);
  useEffect(()=>{modal.current?.showModal();},[]);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError("");setNext("");
    const timer=setTimeout(async()=>{
      try {
        const res=await fetch(connectorApiPath()+"/batch-publish",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"products",account,source,keyword,cursor})});
        const data=await res.json();
        if(!res.ok) throw new Error(data.error?.message || "读取商品失败");
        if(controller.signal.aborted) return;
        pages.current.add(cursor);
        setRows(old=>{
          const unique=new Map((cursor ? old : []).map(p=>[p.id,p]));
          for(const p of data.products as Product[]) unique.set(p.id,p);
          return Array.from(unique.values());
        });
        setTotal(data.total);
        setNext(pages.current.has(data.cursor) ? "" : data.cursor);
      } catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
      finally{if(!controller.signal.aborted)setLoading(false);}
    },keyword ? 300 : 0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[account,source,keyword,cursor,retry]);
  useEffect(()=>{
    if (!next || loading || !more.current || !list.current) return;
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)) setCursor(next);
    },{root:list.current});
    observer.observe(more.current);
    return ()=>observer.disconnect();
  },[next,loading]);
  function resetList() {
    setCursor("");setNext("");setTotal(null);setRows([]);setError("");setLoading(true);
    pages.current.clear();list.current?.scrollTo(0,0);
  }
  return <dialog ref={modal} className="chj-review-dialog chj-showcase" onClose={onClose} aria-label="添加商品">
    <header><h3>添加商品</h3><button type="button" onClick={onClose}>关闭</button></header><p>{name}</p>
    <div className="chj-mode" role="group" aria-label="商品来源">{(["shop","showcase"] as const).map(s=><button type="button" key={s} aria-pressed={source===s} onClick={()=>{if(s!==source){resetList();setSource(s);}}}>{s==="shop"?"店铺商品":"账号橱窗"}</button>)}</div>
    <input aria-label="搜索商品" placeholder="搜索商品名称" value={keyword} onChange={e=>{resetList();setKeyword(e.target.value);}}/>
    <small>已显示 {rows.length}{total!=null && ` / ${total}`} 件商品</small>
    <div className="chj-showcase-list" ref={list}>
    {rows.map(p=><button type="button" className="chj-product-option" key={p.id} onClick={()=>onPick(p.id,Array.from(p.title.replace(/[^\p{L}\p{N} ]/gu,"").trim()).slice(0,30).join("").trim())}>
      {p.image && <img src={p.image} alt="" width={48} height={48}/>}<span>{p.title || "未提供商品名称"}<small>{p.id}{source==="shop" && (p.showcaseStatus==="ADDED" ? " · 已加入橱窗" : p.showcaseStatus==="ADDABLE" ? " · 未加入橱窗" : "")}</small></span></button>)}
    {loading && <p role="status">正在读取商品…</p>}{error && <p role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>重试</button></p>}
    {!loading && !error && !rows.length && <p>未找到商品。</p>}
    {next && !loading && <button ref={more} type="button" onClick={()=>setCursor(next)}>加载更多商品</button>}
    {!loading && !error && !next && total!=null && total>rows.length && <p role="status">平台报告共 {total} 件，当前仅返回 {rows.length} 件。可输入商品名称继续查找。</p>}
    </div>
  </dialog>;
}
