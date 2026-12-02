import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Attention } from "./browser.mjs";

const exec = promisify(execFile);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export async function verifyVideo(path) {
  const size = (await stat(path)).size;
  if (size < 12 || size > 128*1024*1024) throw new Attention("download");
  const {stdout} = await exec(process.env.TK_FFPROBE || "ffprobe",
    ["-v","error","-select_streams","v:0","-show_entries","stream=codec_name,width,height:format=duration","-of","json",path],
    {windowsHide:true,timeout:30000});
  const info = JSON.parse(stdout);
  if (!["h264","av1","vp9"].includes(info.streams?.[0]?.codec_name) || !info.streams[0].width || !(Number(info.format?.duration)>0))
    throw new Attention("download");
  await exec(process.env.TK_FFMPEG || "ffmpeg",["-nostdin","-v","error","-xerror","-i",path,"-map","0:v:0","-f","null","-"],
    {windowsHide:true,timeout:300000});
  if ((await readFile(path)).toString("ascii",4,8)!=="ftyp") throw new Attention("download");
}
export function siteApi(origin,token) {
  const url = new URL(origin);
  if (url.protocol!=="https:" || url.username || url.password || url.pathname!=="/" || url.search || url.hash || token.length<32)
    throw new Error("需要有效的 HTTPS 网站地址和独立执行机密钥");
  const endpoint = new URL("/api/tk-worker",url);
  async function send(init) {
    const response = await fetch(endpoint,{...init,redirect:"error",signal:AbortSignal.timeout(100000),
      headers:{...init.headers,authorization:"Bearer "+token}});
    if (!response.ok) throw new Error("网站接口 HTTP "+response.status);
    return response.json();
  }
  return {
    command: (data) => send({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}),
    put: (job,index,bytes) => send({method:"PUT",headers:{"content-type":"video/mp4","x-job-id":job.id,
      "x-job-lease":job.lease,"x-result-index":String(index),"x-content-sha256":hash(bytes)},body:bytes}),
  };
}
export async function execute(job, browser, api, dir, {verify=verifyVideo,pollMs=20000}={}) {
  if (!/^[0-9a-f-]{36}$/i.test(job.id)) throw new Error("任务编号无效");
  const folder = join(dir,job.id);
  await mkdir(folder,{recursive:true,mode:0o700});
  const command = (op,data={}) => api.command({id:job.id,lease:job.lease,op,...data});
  let phase = job.phase;
  let lost = false;
  let ticking = false;
  const heartbeat = setInterval(async () => {
    if (ticking || lost) return;
    ticking=true;
    try { await command("heartbeat"); } catch { lost=true; } finally { ticking=false; }
  },20000);
  const guard = () => { if (lost) throw new Error("租约失联"); };
  async function stage(op,data) {
    guard();
    const result=await command(op,data);
    phase=result.phase;
  }
  const fileFor = i => join(folder,"video-"+i+".mp4");
  async function localOrDownload(i) {
    guard();
    const dest=fileFor(i);
    try { await verify(dest); return dest; } catch { /* Interrupted and missing files are fetched again by stable result id. */ }
    const partial=join(folder,"video-"+i+"."+job.lease+".partial");
    await browser.download(job,job.expected_ids[i],partial);
    await verify(partial);
    guard();
    await rename(partial,dest);
    return dest;
  }
  try {
    if (job.account!==browser.map.accountKey) throw new Attention("session");
    if (phase==="preparing") {
      const files=[];
      for (const [i,input] of (await command("inputs")).inputs.entries()) {
        if (new URL(input.url).protocol!=="https:") throw new Attention("page");
        const res=await fetch(input.url,{redirect:"error",signal:AbortSignal.timeout(60000)});
        if (!res.ok) throw new Attention("page");
        const bytes=Buffer.from(await res.arrayBuffer());
        if (bytes.length!==input.bytes || hash(bytes)!==input.sha256) throw new Attention("page");
        const extension={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[input.type];
        if (!extension) throw new Attention("page");
        const path=join(folder,"input-"+i+"."+extension);
        await writeFile(path,bytes,{mode:0o600}); files.push(path);
      }
      await browser.prepare(job,files);
      await stage("arm");
      guard();
      try {
        job.platform_id=await browser.submit(job);
      } catch (error) {
        if (error instanceof Attention && error.reason==="session") throw error;
        guard();
        job.platform_id=await browser.reconcile(job);
      }
      const receipt=join(folder,"receipt.json");
      await writeFile(receipt+"."+job.lease,JSON.stringify({id:job.id,platform:job.platform_id}),{mode:0o600});
      await rename(receipt+"."+job.lease,receipt);
      await stage("receipt",{platformId:job.platform_id});
    } else if (phase==="reconcile") {
      const saved=await readFile(join(folder,"receipt.json"),"utf8").catch(error=>{
        if (error.code==="ENOENT") return "";
        throw error;
      });
      if (saved) {
        const record=JSON.parse(saved);
        if (record.id!==job.id || typeof record.platform!=="string") throw new Attention("uncertain");
        job.platform_id=record.platform;
      }
      job.platform_id=await browser.reconcile(job);
      await stage("receipt",{platformId:job.platform_id});
    }
    while (phase==="generating") {
      guard();
      const state=await browser.inspect(job);
      if (state.failed) { await stage("failed"); await browser.finish?.().catch(()=>{}); return; }
      if (state.pending) { await sleep(pollMs); continue; }
      job.expected_ids=state.ids;
      await stage("manifest",{ids:state.ids});
    }
    if (phase==="downloading") {
      for (let i=0;i<job.expected_ids.length;i++) await localOrDownload(i);
      await stage("downloaded");
    }
    if (phase==="uploading") {
      for (const [i,id] of job.expected_ids.entries()) {
        if (Object.hasOwn(job.outputs,id)) continue;
        const file=await localOrDownload(i);
        guard();
        phase=(await api.put(job,i,await readFile(file))).phase;
      }
    }
    if (phase==="completed") await browser.finish?.().catch(()=>{});
  } catch (error) {
    if (lost) return;
    const reason=error instanceof Attention ? error.reason :
      ({reconcile:"uncertain",downloading:"download",uploading:"upload"}[phase] || "page");
    // Capture only a specifically inspected, non-sensitive diagnostic region.
    if (reason!=="session" && browser.map.selectors?.diagnosticRegion)
      await browser.at("diagnosticRegion").screenshot({path:join(folder,"fault-"+Date.now()+".png"),timeout:3000}).catch(()=>{});
    await command("pause",{reason}).catch(()=>{});
  } finally { clearInterval(heartbeat); }
}
