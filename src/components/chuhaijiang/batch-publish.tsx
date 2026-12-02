"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, CalendarClock, Check, ChevronDown, CloudUpload, FileVideo, FolderOpen, History, ListChecks, Settings2, Upload, UsersRound, X } from "lucide-react";
import { ShopAccountPicker } from "./shop-account-picker";
import { CanvasVideoLibrary } from "../canvas-video-library";
import { ShowcasePicker } from "./showcase-picker";
import { readDrafts,writeDrafts } from "./tab-drafts";
import { connectorApiPath } from "./api";
import { initialResult, itemSchema, localDateTime, platformNames, scheduleError, shopProductId, type PublishDirectory, type PublishItem, type PublishReceipt } from "@/lib/chuhaijiang/batch-publish";

const endpoint = () => connectorApiPath() + "/batch-publish";
type Draft = { id: string; file: File; title: string | null; description: string | null; when: string; zone?:string; accounts: number[] | null; ai: boolean; precheck:boolean; productLink: string | null; productTitle: string | null };
type Review = { id: string; items: PublishItem[] };
type ReviewIssue = { message: string; field?: string };
type SavedBatch = {drafts:Draft[];defaults:number[];checked:string[];editing:boolean;commonTitle:string;caption:string;productLink?:string;productTitle:string;defaultPrecheck?:boolean;distribution:string;timeZone:string;defaultAi:boolean};
function publishTitle(row: Draft, commonTitle: string) {
  return row.title ?? (commonTitle.trim() || row.file.name.replace(/\.[^.]+$/, ""));
}
function instantInZone(value:string,timeZone:string) {
    const wall = Date.parse(value+"Z");
    if (!Number.isFinite(wall)) return undefined;
    let instant=wall;
    const formatter=new Intl.DateTimeFormat("sv-SE",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    for(let i=0;i<3;i++) instant+=wall-Date.parse(formatter.format(instant).replace(" ","T")+"Z");
    if(formatter.format(instant).replace(" ","T")!==value) return undefined;
    return instant;
}
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128;
  const hex = Array.from(b,n => n.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
function mime(file: File) {
  if (file.type.startsWith("video/")) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ({mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm",m4v:"video/x-m4v",mkv:"video/x-matroska"} as Record<string,string>)[ext] ?? "";
}
async function batchRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url,{...init,cache:"no-store"});
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || "出海匠请求失败。");
  return payload;
}
function post<T>(body: object, signal?: AbortSignal) {
  return batchRequest<T>(endpoint(),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal});
}
function upload(batch: string, id: string, file: File, signal: AbortSignal) {
  return batchRequest<PublishReceipt>(endpoint()+"?"+new URLSearchParams({batch,id}),{method:"PUT",body:file,signal});
}
const errorText = (error: unknown) => error instanceof Error ? error.message : "请求失败，请稍后重试。";
const formatTime = (seconds: number | null) => seconds === null ? "立即发布" : new Date(seconds * 1000).toLocaleString("zh-CN",{hour12:false});

function VideoPreview({file}: {file: File}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!video.current) return;
    const source = URL.createObjectURL(file);
    video.current.src = source;
    return () => URL.revokeObjectURL(source);
  },[file]);
  return <video ref={video} controls muted playsInline preload="metadata" aria-label={file.name}/>;
}

export function BatchPublish({active,connected,member}: {active:boolean;connected:boolean;member:boolean}) {
  const [commonTitle,setCommonTitle] = useState("");
  const [caption,setCaption] = useState("");
  const [defaultAi,setDefaultAi] = useState(false);
  const [defaultPrecheck,setDefaultPrecheck] = useState(true);
  const [productTitle,setProductTitle] = useState("");
  const [applied,setApplied] = useState("");
  const [directory,setDirectory] = useState<PublishDirectory>();
  const targets = directory?.targets ?? [];
  const [defaults,setDefaults] = useState<number[]>([]);
  const [drafts,setDrafts] = useState<Draft[]>([]);
  const [start,setStart] = useState("");
  const [interval,setInterval] = useState("60");
  const [review,setReview] = useState<Review>();
  const [editing,setEditing] = useState(false);
  const [checked,setChecked] = useState<string[]>([]);
  const [distribution,setDistribution] = useState("rotate");
  const [picker,setPicker] = useState<{row:string;account:number;name:string}>();

  const [timeZone,setTimeZone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [pending,setPending] = useState<Partial<Pick<Draft,"title"|"description"|"productTitle"|"ai"|"precheck">>>({});
  const [timing,setTiming] = useState<"keep"|"scheduled"|"now">("keep");
  const settingsPanel = useRef<HTMLDetailsElement>(null);
  const [library,setLibrary]=useState(false);
  const [undo,setUndo]=useState<Draft[]>();
  const [sort,setSort]=useState("original");
  const [template,setTemplate]=useState<{start:string;interval:string;zone:string}>();
  const timeRows=drafts.filter(row=>!editing || checked.includes(row.id));
  function scheduledDates() {
    const instant=instantInZone(start,timeZone);
    if(instant===undefined)return [];
    return timeRows.map((_,i)=>new Date(instant+i*Number(interval)*60000));
  }
  function applySettings() {
    const selected = new Set(timeRows.map(row => row.id));
    if (!selected.size) return;
    let dates: Date[] = [];
    if (timing === "scheduled") {
      if (!start || !interval || !Number.isSafeInteger(Number(interval)) || Number(interval) < 0) {
        setApplied("请填写首条发布时间和有效的间隔分钟数。");
        return;
      }
      dates = scheduledDates();
      const issue = dates.length ? dates.map(date => scheduleError(date.getTime()/1000)).find(Boolean) : "请选择该时区有效的时间。";
      if (issue) { setApplied(issue); return; }
    }
    if (pending.productTitle && !/^[\p{L}\p{N} ]{1,30}$/u.test(pending.productTitle.trim())) {
      setApplied("商品标题须为 1 至 30 个文字、数字或空格。"); return;
    }
    const changes = {...pending};
    if (changes.productTitle != null) changes.productTitle = changes.productTitle.trim();
    const all = selected.size === drafts.length;
    if (all) {
      if (changes.title != null) setCommonTitle(changes.title);
      if (changes.description != null) setCaption(changes.description);
      if (changes.productTitle != null) setProductTitle(changes.productTitle);
      if (changes.ai !== undefined) setDefaultAi(changes.ai);
      if (changes.precheck !== undefined) setDefaultPrecheck(changes.precheck);
    }
    const times = new Map(timeRows.map((row,index) => [row.id,dates[index]]));
    setDrafts(rows => rows.map(row => {
      if (!selected.has(row.id)) return row;
      const next = {...row,...changes};
      if (changes.title != null && !changes.title.trim()) next.title = all ? null : row.file.name.replace(/\.[^.]+$/, "");
      if (timing === "now") next.when = "";
      const date = times.get(row.id);
      if (date) { next.when = localDateTime(date); next.zone = timeZone; }
      return next;
    }));
    setApplied("已统一设置 " + selected.size + " 条视频");
    setPending({});
    setTiming("keep");
  }
  function assigned(row:Draft,index:number) {
    if(row.accounts!==null) return row.accounts;
    return distribution==="all" || !defaults.length ? defaults : [defaults[index % defaults.length]!];
  }
  function generateDrafts() {
    if(!drafts.length) return setIssues([{field:"upload",message:"请添加视频。"}]);
    if(!directory || !defaults.length) return setIssues([{field:"accounts",message:"请先选择发布账号。"}]);
    const tasks=drafts.flatMap((row,i)=>assigned(row,i).map(account=>({...row,id:newId(),accounts:[account]})));
    if(tasks.length>50 || !tasks.length) return setIssues([{message:"每批请分配 1 至 50 条任务。"}]);
    setDrafts(tasks);setChecked(tasks.map(row=>row.id));setEditing(true);setUndo(undefined);setError("");
  }
  const [issues,setIssues] = useState<ReviewIssue[]>([]);
  const panel = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState("");
  const [draggingFiles,setDraggingFiles] = useState(false);
  const [showHistory,setShowHistory] = useState(false);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(false);
  const [reload,setReload] = useState(0);
  const [receipts,setReceipts] = useState<PublishReceipt[]>([]);
  const lock = useRef(false);
  const run = useRef<AbortController | null>(null);
  const sourceFiles = useRef(new Map<string,File>());
  const watch = useRef(new Map<string,number>());
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [visited,setVisited] = useState(false);
  const [storageKey,setStorageKey]=useState("");
  useEffect(()=>{
    if(!visited || connectorApiPath()!=="/api/office-chuhaijiang")return;
    let cancelled=false;
    async function restore(){
      let key=sessionStorage.getItem("chj-office-draft-tab");
      if(!key){key=newId();sessionStorage.setItem("chj-office-draft-tab",key);}
      const saved=await readDrafts<SavedBatch>(key);
      if(cancelled)return;
      if(saved){
        setDrafts(saved.drafts.map(row=>({...row,productLink:row.productLink ?? saved.productLink ?? ""})));setDefaults(saved.defaults);setChecked(saved.checked);setEditing(saved.editing);
        setCommonTitle(saved.commonTitle);setCaption(saved.caption);setDefaultPrecheck(saved.defaultPrecheck ?? true);
        setProductTitle(saved.productTitle);setDistribution(saved.distribution);setTimeZone(saved.timeZone);setDefaultAi(saved.defaultAi);
      }
      setStorageKey(key);
    }
    void restore().catch(()=>{if(!cancelled)setError("浏览器无法恢复本页草稿，请保持此页打开。");});
    return ()=>{cancelled=true;};
  },[visited]);
  useEffect(()=>{
    if(!storageKey)return;
    void writeDrafts<SavedBatch>(storageKey,drafts.length?{drafts,defaults,checked,editing,commonTitle,caption,defaultPrecheck,productTitle,distribution,timeZone,defaultAi}:undefined)
      .catch(()=>setError("草稿保存失败，请保持此页打开并检查浏览器存储空间。"));
  },[storageKey,drafts,defaults,checked,editing,commonTitle,caption,defaultPrecheck,productTitle,distribution,timeZone,defaultAi]);
  useEffect(() => {
    if (active && issues.length) dialog.current?.showModal();
    else dialog.current?.close();
  },[active,issues]);
  useEffect(() => {
    if (review) panel.current?.querySelector<HTMLElement>(".chj-review h3")?.focus();
  },[review]);
  useEffect(() => { if (active) setVisited(true); },[active]);
  useEffect(() => () => { run.current?.abort(); },[]);
  useEffect(() => {
    if (!connected || !visited) return;
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);
    batchRequest<PublishDirectory>(endpoint()+"?view=accounts",{signal})
      .then(data => { if (!signal.aborted) setDirectory(data); })
      .catch(reason => { if (!signal.aborted) { setDirectory(undefined); setError(errorText(reason)); } })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    batchRequest<PublishReceipt[]>(endpoint(),{signal})
      .then(data => { if (!signal.aborted) setReceipts(data); })
      .catch(reason => { if (!signal.aborted) setError(errorText(reason)); });
    return () => controller.abort();
  },[connected,visited,reload]);

  function update(entry: PublishReceipt) {
    if (!["upload_failed","uploading","ready"].includes(entry.result.state)) sourceFiles.current.delete(entry.item.id);
    setReceipts(rows => [entry,...rows.filter(r => r.item.id !== entry.item.id)]);
  }
  useEffect(() => {
    if (!active || !connected) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      for (const [key,deadline] of watch.current) {
        if (Date.now() >= deadline) { watch.current.delete(key); continue; }
        if (document.visibilityState !== "visible" || Date.now() < deadline - 57_000) continue;
        const [batch,id] = key.split("/");
        try {
          const entry = await post<PublishReceipt>({action:"status",batch,id},controller.signal);
          if (controller.signal.aborted) return;
          update(entry);
          if (entry.result.state !== "accepted") watch.current.delete(key);
        } catch { if (controller.signal.aborted) return; watch.current.delete(key); }
      }
      if (!controller.signal.aborted) timer = setTimeout(tick,4000);
    }
    timer = setTimeout(tick,4000);
    return () => { controller.abort(); clearTimeout(timer); };
  },[active,connected]);

  function filesSelected(files: File[]) {
    if (files.length+drafts.length>50) return setIssues([{message:"每批最多添加 50 条视频。"}]);
    const valid = files.filter(file => mime(file) && file.size > 0);
    setError(valid.length === files.length ? "" : "已跳过空文件或无法识别的视频文件。");
    const rows = valid.map(file => ({id:newId(), file, title:null, description:null, when:"", accounts:editing && defaults.length?[defaults[0]!]:null, ai:defaultAi, precheck:defaultPrecheck, productLink:null, productTitle:null}));
    setDrafts(current => [...current,...rows]);
    if(editing)setChecked(ids=>[...ids,...rows.map(row=>row.id)]);
  }
  function edit(id: string, change: Partial<Draft>) { setDrafts(current => current.map(row => row.id === id ? {...row,...change} : row)); }
  function prepare(idsToCheck=checked) {
    const problems: ReviewIssue[] = [];
    if (busy) return setIssues([{message:busy+"，请稍候再核对。"}]);
    if (!connected) return setIssues([{message:"请先连接出海匠，再核对清单。"}]);
    if (!drafts.length) problems.push({message:"请先添加要发布的视频。", field:"upload"});
    if (loading) problems.push({message:"正在读取发布账号，请稍候再核对。"});
    else if (!directory || !targets.length) problems.push({message:"未读取到可发布账号，请刷新账号。",field:"refresh"});
    if (problems.length) return setIssues(problems);
    const items: PublishItem[] = [];
    if(editing && !idsToCheck.length) return setIssues([{message:"请勾选要提交的草稿。"}]);
    drafts.forEach((row,index) => {
      if(editing && !idsToCheck.includes(row.id)) return;
      const add = (field: string, message: string) => problems.push({
        field: field === "targets" && row.accounts === null ? "accounts" : row.id+"-"+field,
        message: "第 "+(index+1)+" 条「"+row.file.name+"」 · "+message,
      });
      const ids = row.accounts ?? defaults;
      const link = row.productLink ?? "";
      const chosen = targets.filter(t => ids.includes(t.id));
      if (chosen.length !== ids.length) add("targets","部分发布账号已失效，请重新选择。");
      const selected = chosen.map(target => {
        if (!link.trim() || target.platform !== "tiktok") return target;
        const routes = targets.filter(candidate => target.username && candidate.username === target.username && candidate.platform === "tiktok-shop-pc");
        if (routes.length === 1) return routes[0]!;
        add("targets", target.name + (routes.length ? " 有多个挂车通道，请手动选择一个。" : " 缺少已绑定的 TikTok Shop 挂车通道，请更换账号或移除商品。"));
        return target;
      });
      const shop = selected.some(t => t.platform === "tiktok-shop-pc");
      if (link.trim() && chosen.length && !chosen.some(t => t.platform.startsWith("tiktok"))) add("targets","此视频已填写商品链接，请选择 TikTok Shop 发布账号。");
      const id = shop ? shopProductId(link) : "";
      const scheduled = row.when ? Math.floor(new Date(row.when).getTime()/1000) : null;
      const timeIssue = scheduleError(scheduled);
      if (timeIssue) add("scheduled",timeIssue);
      const parsed = itemSchema.safeParse({id:row.id,filename:row.file.name,size:row.file.size,mime:mime(row.file),title:publishTitle(row,commonTitle),description:row.description ?? caption,
        scheduled,targets:selected,ai:row.ai,precheck:row.precheck,productId:id,productTitle:shop ? (row.productTitle ?? productTitle) : ""});
      if (parsed.success) items.push(parsed.data);
      else for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if (field === "scheduled" && timeIssue) continue;
        add(field, field === "productId" && link.trim() ? "商品链接无法识别，请复制完整 TikTok Shop 商品页链接或填写数字 ID。" : issue.message);
      }
    });
    if (problems.length) return setIssues(problems);
    setReview({id:newId(),items}); setError("");
  }
  function goToField(field: string) {
    dialog.current?.close();
    const control = panel.current?.querySelector<HTMLElement>('[data-review-field="'+CSS.escape(field)+'"]');
    if (!control) return;
    const details = control.closest("details");
    if (details) details.open = true;
    control.focus();
    control.scrollIntoView({block:"center"});
  }

  async function submit() {
    if (!review || lock.current) return;
    lock.current = true;
    const controller = new AbortController();
    run.current = controller; setError(""); setBusy("正在确认清单");
    let acceptedPlan = false;
    try {
      await post({action:"confirm",confirmed:true,plan:review},controller.signal);
      acceptedPlan = true;
      setShowHistory(true);
      const confirmedIds=new Set(review.items.map(item=>item.id));
      setDrafts(rows=>rows.filter(row=>!confirmedIds.has(row.id)));
      setChecked(ids=>ids.filter(id=>!confirmedIds.has(id)));
      for (const draft of drafts) sourceFiles.current.set(draft.id,draft.file);
      const entries = review.items.map(item => ({batch:review.id,item,result:initialResult}));
      setReceipts(rows => [...entries,...rows.filter(r => r.batch !== review.id)]);
      for (const entry of entries) {
        controller.signal.throwIfAborted();
        setBusy("正在处理 "+entry.item.filename);
        const file = drafts.find(d => d.id === entry.item.id)!.file;
        const result = await upload(entry.batch,entry.item.id,file,controller.signal);
        update(result);
        if (result.result.state === "accepted") watch.current.set(entry.batch+"/"+entry.item.id,Date.now()+60_000);
        if (result.result.state === "unknown" || result.result.state === "upload_failed") {
          setError("本批已暂停。请核对发布进度，可继续处理其余等待上传的视频。");
          break;
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(errorText(e));
        if (acceptedPlan) setReload(n => n+1);
      }
    } finally {
      if (acceptedPlan) {
        const sent=new Set(review.items.map(item=>item.id));
        setReview(undefined);setDrafts(rows=>rows.filter(row=>!sent.has(row.id)));setChecked([]);
        if(drafts.every(row=>sent.has(row.id))) setEditing(false);
      }
      setBusy(""); lock.current = false;
    }
  }
  async function handleReceipt(entry: PublishReceipt, file?: File) {
    if (lock.current) return;
    if (file && (file.name !== entry.item.filename || file.size !== entry.item.size)) { setError("请选择清单中的原视频文件。"); return; }
    const controller = new AbortController();
    run.current = controller; lock.current = true; setBusy(file ? "正在上传 "+file.name : "正在查询发布状态"); setError("");
    try {
      const result = file ? await upload(entry.batch,entry.item.id,file,controller.signal) :
        await post<PublishReceipt>({action:"status",batch:entry.batch,id:entry.item.id},controller.signal);
      update(result);
      if (file && result.result.state === "accepted") watch.current.set(entry.batch+"/"+entry.item.id,Date.now()+60_000);
    } catch (e) { if (!controller.signal.aborted) setError(errorText(e)); }
    finally { setBusy(""); lock.current = false; }
  }

  const currentStep = editing ? 2 : drafts.length && defaults.length ? 1 : 0;
  const taskCount = editing ? checked.length : drafts.reduce((sum,row,i)=>sum+assigned(row,i).length,0);
  return <section ref={panel} className="chj-batch" aria-label="批量发布视频" hidden={!active}>
    <dialog ref={dialog} className="chj-review-dialog" aria-label="暂时无法核对清单" onClose={() => setIssues([])}>
      <h3>暂时无法核对清单</h3>
      <ul>{issues.map((issue,i) => <li key={i}><span>{issue.message}</span>
        {issue.field && <button type="button" className="chj-link" onClick={() => goToField(issue.field!)}>去处理</button>}</li>)}</ul>
      <button type="button" className="studio-button secondary" onClick={() => dialog.current?.close()}>关闭</button>
    </dialog>
    <header className="chj-batch-head"><span className="chj-head-icon"><ListChecks size={22}/></span><div><h2>准备一批发布任务</h2><p>选择账号和视频，核对分配与时间后生成草稿。</p></div><small>每批最多 50 条</small></header>
    <ol className="chj-steps">{["选择账号和视频","核对分配和时间","完善设置并提交发布"].map((step,i)=><li key={step} data-complete={i<currentStep} aria-current={i===currentStep?"step":undefined}><b>{i<currentStep?<Check size={13} aria-label="已完成"/>:i+1}</b>{step}</li>)}</ol>
    {picker && <ShowcasePicker account={picker.account} name={picker.name} onClose={()=>setPicker(undefined)} onPick={(id,title)=>{edit(picker.row,{productLink:id,productTitle:title,accounts:[picker.account]});setPicker(undefined);}}/>}
    {!connected && <p>连接出海匠后可选择已绑定的发布账号。</p>}
    {error && <p className="chj-error" role="alert">{error}</p>}
    {busy && <p role="status">{busy}</p>}
    {!review ? <><fieldset disabled={!!busy || !connected}>
      <div className="chj-compose-top" hidden={editing}><section><h3><UsersRound size={17}/>选择账号<small>已选 {defaults.length} 个</small></h3>
      {connected && <fieldset disabled={loading}><details className="chj-compose-picker"><summary data-review-field="accounts">按店铺选择发布账号<ChevronDown size={16}/></summary>
        {directory && <ShopAccountPicker directory={directory} ids={defaults} onChange={setDefaults}/>}
        {loading && <small role="status">正在读取账号…</small>}
        <button data-review-field="refresh" type="button" className="chj-link" disabled={loading} onClick={() => {setError("");setReload(n => n+1);}}>刷新账号</button>
      </details></fieldset>}
      {defaults.length===0 && <p className="chj-account-hint">展开店铺可勾选多个账号，也可以整店选择。</p>}
      <div className="chj-selected-accounts">{targets.filter(t => defaults.includes(t.id)).map(t => <span key={t.id}><i aria-hidden="true">{(t.username||t.name).slice(0,1).toUpperCase()}</i>{t.name}</span>)}</div>
      </section><section><h3><FileVideo size={17}/>添加视频 <small>{drafts.length} / 50</small></h3>
      <div className="chj-upload-zone" data-dragging={draggingFiles}
        onDragOver={e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();if(connected&&!busy)setDraggingFiles(true);}}}
        onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDraggingFiles(false);}}
        onDrop={e=>{e.preventDefault();setDraggingFiles(false);if(connected&&!busy&&e.dataTransfer.files.length)filesSelected(Array.from(e.dataTransfer.files));}}>
        <CloudUpload className="chj-upload-icon" size={27}/>
        <div><strong>拖拽视频到这里</strong><div className="chj-upload-buttons">
          <label className="chj-file-button"><Upload size={15}/>上传视频<input data-review-field="upload" aria-label="添加视频" type="file" accept="video/*,.m4v,.mkv" multiple onChange={e => {filesSelected(Array.from(e.target.files ?? [])); e.target.value="";}}/></label>
          <button type="button" className="chj-library-button" onClick={()=>setLibrary(true)}><FolderOpen size={15}/>从素材库选择</button>
        </div></div>
      </div>
      {library && <CanvasVideoLibrary canvasVideos={[]} onClose={()=>setLibrary(false)} onSelect={async video=>{
        setLibrary(false);setBusy("正在读取视频素材");try {const res=await fetch(video.source);if(!res.ok)throw new Error("无法读取视频素材");const blob=await res.blob();filesSelected([new File([blob],video.name,{type:video.mimeType})]);}catch(e){setError(errorText(e));}finally{setBusy("");}
      }}/>}
      <div className="chj-preview-grid">{drafts.map(row => <figure key={row.id}><VideoPreview file={row.file}/><figcaption><span title={row.file.name}>{row.file.name}</span><button type="button" aria-label={"删除视频 "+row.file.name} onClick={() => setDrafts(current => current.filter(d => d.id !== row.id))}><X size={15}/></button></figcaption></figure>)}</div>
      </section></div>
      <details ref={settingsPanel} className="chj-common-caption" onChange={()=>setApplied("")}>
        <summary><Settings2 size={16}/>统一发布设置 <small>{editing ? "已选 " : "全部 "}{timeRows.length} 条视频</small><ChevronDown size={16}/></summary>
        <label>发布标题<input placeholder="留空使用各视频文件名" value={pending.title ?? commonTitle} onChange={e=>setPending({...pending,title:e.target.value})}/></label>
        <label>发布文案<textarea rows={3} value={pending.description ?? caption} onChange={e=>setPending({...pending,description:e.target.value})}/></label>
        <label>商品标题<input maxLength={30} value={pending.productTitle ?? productTitle} onChange={e=>setPending({...pending,productTitle:e.target.value})}/></label>
        <div className="chj-fields">
          {([["ai","声明为 AI 生成内容"],["precheck","视频预检"]] as const).map(([field,label])=>{
            const enabled = timeRows.filter(row=>row[field]).length;
            return <label key={field} className="chj-inline"><input type="checkbox"
              checked={pending[field] ?? (timeRows.length ? enabled === timeRows.length : field === "ai" ? defaultAi : defaultPrecheck)}
              ref={input=>{if(input) input.indeterminate=pending[field]===undefined && enabled>0 && enabled<timeRows.length;}}
              onChange={e=>setPending({...pending,[field]:e.target.checked})}/>{label}</label>;
          })}
        </div>
        <label>发布时间<select value={timing} onChange={e=>setTiming(e.target.value as typeof timing)}>
          <option value="keep">保留各视频时间</option><option value="scheduled">定时发布</option><option value="now">立即发布</option>
        </select></label>
        {timing==="scheduled" && <div className="chj-batch-schedule">
          <label>首条发布时间<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label>
          <label>时区<select value={timeZone} onChange={e=>setTimeZone(e.target.value)}>{Array.from(new Set([zone,"America/New_York","America/Los_Angeles","America/Mexico_City","Asia/Shanghai","Europe/London","UTC"])).map(t=><option key={t}>{t}</option>)}</select></label>
          <label>间隔（分钟）<input type="number" min="0" step="1" value={interval} onChange={e=>setInterval(e.target.value)}/></label>
          <button type="button" disabled={!start} onClick={()=>setTemplate({start,interval,zone:timeZone})}>存为时间模板</button>
          <button type="button" disabled={!template} onClick={()=>{if(template){setStart(template.start);setTimeZone(template.zone);setInterval(template.interval);}}}>使用时间模板</button>
        </div>}
        <small>仅统一本次修改的设置。挂车商品在各条草稿中选择。</small>
        <button type="button" className="studio-button primary" disabled={!timeRows.length || (!Object.keys(pending).length && timing==="keep")} onClick={applySettings}>
          {editing ? "应用到已选视频" : "应用到全部视频"}（{timeRows.length}）
        </button>
        <span role="status">{applied}</span>
      </details>
      {drafts.length > 0 && <>
        <h3 className="chj-section-title"><CalendarClock size={17}/>{editing?"完善设置并提交发布":"核对分配和时间"} <small>{drafts.length} 条</small></h3>
        <div className="chj-task-tools">{editing ? <>
          <label className="chj-inline"><input type="checkbox" checked={drafts.every(row=>checked.includes(row.id))} onChange={e=>setChecked(e.target.checked?drafts.map(row=>row.id):[])}/>全选</label>
          <span>已选 {checked.length} 条</span><button disabled={!checked.length} onClick={()=>{if(settingsPanel.current){settingsPanel.current.open=true;settingsPanel.current.scrollIntoView({block:"center"});settingsPanel.current.querySelector("input")?.focus({preventScroll:true});}}}>展开统一设置</button>
          <label className="chj-file-button">手动添加任务<input type="file" accept="video/*" onChange={e=>{filesSelected(Array.from(e.target.files??[]));e.target.value="";}}/></label>
          <button disabled={!checked.length} onClick={()=>{setDrafts(rows=>rows.filter(row=>!checked.includes(row.id)));if(checked.length===drafts.length)setEditing(false);setChecked([]);}}>删除已选草稿</button>
          <button onClick={()=>{setEditing(false);setChecked([]);}}>返回分配</button>
        </> : <label>分配设置<select value={distribution} onChange={e=>{setDistribution(e.target.value);setDrafts(rows=>rows.map(row=>({...row,accounts:null})));}}><option value="rotate">按账号轮流分配</option><option value="all">每个账号分配全部视频</option></select></label>}
        <select aria-label="任务排序" value={sort} onChange={e=>setSort(e.target.value)}><option value="original">原始顺序</option><option value="account">按账号</option><option value="time">按时间</option></select>
        {!editing && <button disabled={!undo} onClick={()=>{if(undo)setDrafts(undo);setUndo(undefined);}}>撤销分配</button>}
        </div>
        <div className={editing?"chj-draft-table":"chj-allocation"}>
        {drafts.map((row,index)=>({row,index})).sort((a,b)=>sort==="time"?a.row.when.localeCompare(b.row.when):sort==="account"?(assigned(a.row,a.index)[0]??0)-(assigned(b.row,b.index)[0]??0):0).map(({row,index}) => {
          const chosen = assigned(row,index);
          const account=targets.find(t=>t.id===chosen[0]);
          const shopAccount=account?.platform==="tiktok-shop-pc"?account:account?.username?targets.find(t=>t.platform==="tiktok-shop-pc" && t.username===account.username):undefined;
          if(!editing) return <div key={row.id} className="chj-allocation-card" draggable onDragStart={e=>e.dataTransfer.setData("text/plain",row.id)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=drafts.findIndex(r=>r.id===e.dataTransfer.getData("text/plain"));if(from<0||from===index)return;setUndo(drafts);const original=assigned(drafts[from]!,from);setDrafts(drafts.map((r,i)=>i===from?{...r,accounts:chosen}:i===index?{...r,accounts:original}:r));}}><VideoPreview file={row.file}/><div><strong>{row.file.name}</strong><label>分配账号<select value={chosen.length===1?chosen[0]:""} onChange={e=>edit(row.id,{accounts:e.target.value?[Number(e.target.value)]:null})}><option value="">按分配设置（{chosen.length} 个）</option>{targets.filter(t=>defaults.includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>发布时间（{zone}）<input type="datetime-local" value={row.when} onChange={e=>edit(row.id,{when:e.target.value})}/></label></div></div>;
          return <article key={row.id} className="chj-batch-row"><header><strong><FileVideo size={16}/>{index+1}. {row.file.name}</strong><button type="button" aria-label={"移除 "+row.file.name} onClick={() => {setDrafts(drafts.filter(d => d.id !== row.id));setChecked(ids=>ids.filter(id=>id!==row.id));if(drafts.length===1)setEditing(false);}}><X size={17}/></button></header>
          <label className="chj-inline chj-draft-select"><input type="checkbox" checked={checked.includes(row.id)} onChange={e=>setChecked(ids=>e.target.checked?[...ids,row.id]:ids.filter(id=>id!==row.id))}/>选择任务</label>
          <label className="chj-draft-account">选择账号<select data-review-field={row.id+"-targets"} value={chosen[0]??""} onChange={e=>edit(row.id,{accounts:[Number(e.target.value)],productLink:"",productTitle:""})}>{targets.map(t=><option key={t.id} value={t.id}>{t.name} · {platformNames[t.platform]}</option>)}</select></label>
          <div className="chj-task-preview"><VideoPreview file={row.file}/></div>
          <div className="chj-draft-product"><label>商品<button type="button" onClick={()=>shopAccount?setPicker({row:row.id,account:shopAccount.id,name:shopAccount.name}):setIssues([{message:"该账号没有绑定 TikTok Shop 挂车通道。"}])}>{(row.productLink??"")?(row.productTitle??productTitle)||"更换商品":"添加商品"}</button></label>
          <details><summary>手动填写链接或 ID</summary><input aria-label="挂车商品链接或 ID" data-review-field={row.id+"-productId"} value={row.productLink??""} onChange={e=>edit(row.id,{productLink:e.target.value})}/></details></div>
          <label className="chj-draft-product-title">商品标题<input data-review-field={row.id+"-productTitle"} maxLength={30} value={row.productTitle??productTitle} onChange={e=>edit(row.id,{productTitle:e.target.value})}/></label>
          <div className="chj-fields chj-draft-publishing"><label>发布标题<input data-review-field={row.id+"-title"} value={publishTitle(row,commonTitle)} onChange={e => edit(row.id,{title:e.target.value})}/></label>
          <label>发布时间（留空立即发布）<input data-review-field={row.id+"-scheduled"} type="datetime-local" value={row.when?new Intl.DateTimeFormat("sv-SE",{timeZone:row.zone??zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(row.when)).replace(" ","T"):""} onChange={e=>{if(!e.target.value){edit(row.id,{when:""});return;}const ms=instantInZone(e.target.value,row.zone??zone);if(ms===undefined)setIssues([{message:"该时区的这个时间不存在，请重新选择。"}]);else edit(row.id,{when:localDateTime(new Date(ms))});}}/></label>
          <label>时区<select value={row.zone??zone} onChange={e=>edit(row.id,{zone:e.target.value})}>{Array.from(new Set([zone,"America/New_York","America/Los_Angeles","America/Mexico_City","Asia/Shanghai","Europe/London","UTC"])).map(t=><option key={t}>{t}</option>)}</select></label></div>
          <label className="chj-draft-caption">发布文案<textarea rows={2} value={row.description ?? caption} onChange={e => edit(row.id,{description:e.target.value})}/></label>
          {targets.some(t => chosen.includes(t.id) && ["tiktok","tiktok-shop-pc"].includes(t.platform)) && <label className="chj-inline chj-draft-ai"><input type="checkbox" checked={row.ai} onChange={e => edit(row.id,{ai:e.target.checked})}/>声明为 AI 生成内容</label>}
          {shopAccount && <label className="chj-inline chj-draft-precheck"><input type="checkbox" checked={row.precheck} onChange={e=>edit(row.id,{precheck:e.target.checked})}/>视频预检</label>}
          <div className="chj-row-actions"><button onClick={()=>prepare([row.id])}>提交发布</button><button disabled={!checked.some(id=>id!==row.id)} onClick={()=>{setDrafts(rows=>rows.map(r=>r.id!==row.id && checked.includes(r.id)?{...r,title:row.title,description:row.description,ai:row.ai,precheck:row.precheck,productLink:row.productLink,productTitle:row.productTitle,when:row.when,zone:row.zone}:r));setApplied("已复制配置到其他勾选任务");}}>复制配置到已选</button></div>
          </article>;
        })}</div>
      </>}
    </fieldset><footer className="chj-compose-footer"><div><strong>{editing?"已勾选":"待生成"} {taskCount} 条任务</strong><small>{editing?"核对账号、商品和时间后，再确认发布。":"生成草稿后可以逐条添加商品、修改标题。"}</small></div><button type="button" className="studio-button primary" onClick={()=>editing?prepare():generateDrafts()}>{editing?"核对发布清单":"生成草稿并继续"}<ArrowRight size={16}/></button></footer></> : <section className="chj-review"><h3 tabIndex={-1}>核对发布清单</h3>
      {review.items.map(item => <article className="chj-batch-row" key={item.id}><strong>{item.filename}</strong><p>{item.targets.map(t => t.name+"（"+platformNames[t.platform]+" · "+t.id+"）").join("、")}</p>
        <p>{formatTime(item.scheduled)}{item.scheduled !== null && " · "+zone}</p>
        <b>{item.title}</b>{item.description && <p className="chj-preserve">{item.description}</p>}
        {item.targets.some(t => t.platform.startsWith("tiktok")) && <p>AI 生成声明 · {item.ai ? "是" : "否"}</p>}
        {item.targets.some(t => t.platform === "tiktok-shop-pc") && <p>挂车商品 · {item.productTitle}（{item.productId}）</p>}</article>)}
      <p>{member ? "每条视频的上传授权和发布提交各使用一次会员调用额度，查询状态另计。" : "商业通道按视频收取发布调用费用，按量标准为每条 1 API credit，实际以账户计费为准。"}</p>
      <div className="chj-actions"><button disabled={!!busy} className="studio-button secondary" onClick={() => setReview(undefined)}>返回修改</button>
      <button disabled={!!busy || !connected} className="studio-button primary" onClick={() => void submit()}>确认发布 {review.items.length} 条视频</button></div>
    </section>}
    {!!receipts.length && <details className="chj-history" open={showHistory} onToggle={e=>setShowHistory(e.currentTarget.open)}><summary><History size={16}/>发布进度 <small>{receipts.length} 条记录</small><ChevronDown size={16}/></summary>{receipts.map(entry => <article className="chj-batch-row" key={entry.batch+entry.item.id}>
      <header><strong>{entry.item.filename}</strong><span>{entry.result.message}</span></header><small>{entry.item.targets.map(t => t.name).join("、")} · {formatTime(entry.item.scheduled)}</small>
      {entry.result.details?.map((d,i) => <p key={i}>{d.label} · {d.status} {d.url && <a href={d.url} target="_blank" rel="noreferrer">查看作品</a>}</p>)}
      {entry.result.state === "accepted" && <button className="chj-link" disabled={!!busy} onClick={() => void handleReceipt(entry)}>查询平台状态</button>}
      {["ready","upload_failed","uploading"].includes(entry.result.state) && !busy && (sourceFiles.current.has(entry.item.id)
        ? <button className="chj-link" onClick={() => void handleReceipt(entry,sourceFiles.current.get(entry.item.id))}>继续上传并发布</button>
        : <label className="chj-file-button">选择原文件继续<input type="file" accept="video/*" onChange={e => {const f=e.target.files?.[0];e.target.value="";if(f) void handleReceipt(entry,f);}}/></label>)}
    </article>)}</details>}
  </section>;
}
