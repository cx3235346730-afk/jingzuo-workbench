import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {copyFile, mkdir, readFile, writeFile, rename, lstat} from "node:fs/promises";
import {join,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {setTimeout as sleep} from "node:timers/promises";
import {Attention} from "./browser.mjs";
import {execute,siteApi} from "./runner.mjs";

const exec=promisify(execFile);
const form=fileURLToPath(new URL("./desktop-form.py",import.meta.url));
const canvasForm=fileURLToPath(new URL("./canvas-desktop.py",import.meta.url));
const root=process.env.TK_VM_DATA;
const account=process.env.TK_SELLER_ACCOUNT;
const shop=process.env.TK_DESKTOP_SHOP_TITLE;
const desktopBatch=process.env.TK_DESKTOP_BATCH==="true";
if (!root || !isAbsolute(root) || !account || !shop) throw Error("Configure TK_VM_DATA, TK_SELLER_ACCOUNT and TK_DESKTOP_SHOP_TITLE");
const api=siteApi(process.env.TK_SITE_ORIGIN,process.env.TK_WORKER_TOKEN || "");
const key=s=>typeof s==="string" && s.trim()===s && s.length>0 && s.length<=200;
// X11 mouse, keyboard and clipboard are shared. Release the desktop between polls.
let desktopFree=Promise.resolve();
function withDesktop(operation){
  const turn=desktopFree.then(operation);
  desktopFree=turn.catch(()=>{});
  return turn;
}

async function adapter(job){
  const folder=join(root,"jobs",job.id);
  await mkdir(folder,{mode:0o700,recursive:true});
  async function read(name){
    try{return JSON.parse(await readFile(join(folder,name),"utf8"));}
    catch(e){if(e.code==="ENOENT")return null;throw e;}
  }
  async function wait(name,reason){
    for(let i=0;i<3600;i++){
      if(await read("pause.json"))throw new Attention(reason);
      const value=await read(name);
      if(value?.job===job.id)return value;
      await sleep(1000);
    }
    throw new Attention(reason);
  }
  async function receipt(){
    const r=await wait("platform.json","uncertain");
    if(!key(r.platformId))throw new Attention("uncertain");
    return r.platformId;
  }
  async function results(){
    const r=await read("exports.json");
    if(!r)return null;
    if(r.job!==job.id || r.platformId!==job.platform_id || !Array.isArray(r.ids) ||
      r.ids.length!==(job.video_preferences?.count??1) || !r.ids.every(key) || new Set(r.ids).size!==r.ids.length)
      throw new Attention("uncertain");
    return r.ids;
  }
  const path=join(folder,"desktop-form.json");
  const savedTask=await read("desktop-form.json");
  const prefs=job.video_preferences;
  const supported=["Video 1.5 Pro","Dreamina Seedance 2.0 Mini","Dreamina Seedance 2.0"].includes(job.model_name)
    && prefs && Number.isInteger(prefs.count) && prefs.count>=1 && prefs.count<=3 && !job.product && job.inputs.length===1
    && (job.model_name==="Video 1.5 Pro"?prefs.duration===5:prefs.duration>=4 && prefs.duration<=15);
  const automatic=process.env.TK_DESKTOP_AUTOMATIC==="true" && supported && (desktopBatch ||
    (job.model_name==="Dreamina Seedance 2.0 Mini" && prefs.count===1 && prefs.duration===5));
  // Jobs armed by the older creation page retain their original receipt and export mechanism.
  const native=automatic && (savedTask ? savedTask.nativeCanvas===true : desktopBatch);
  async function screen(action,...args){
    return withDesktop(async()=>{
      if(action!=="close")await api.command({op:"heartbeat",id:job.id,lease:job.lease});
      try{
        const lock=join(process.env.XDG_RUNTIME_DIR || root,"symphony-desktop.lock");
        const maxRuntime=native && action==="prepare"?290:120;
        return (await exec("flock",["-w","300",lock,"timeout",String(maxRuntime),"python3",
          native?canvasForm:form,action,path,...args],{timeout:(maxRuntime+305)*1000})).stdout.trim();
      }
      catch(e){if(e.code===22)throw new Attention("session");console.error("Desktop action failed",job.id,action,String(e.stderr??"").trim().split("\n").at(-1)?.slice(0,160));throw e;}
    });
  }
  const ref="prompt-ref-"+job.id;
  async function matchRow(){
    for(let i=0;i<3;i++){
      try{await screen("row");return ref;}catch(e){if(e instanceof Attention)throw e;await sleep(1500);}
    }
    throw new Attention("uncertain");
  }
  return {
    async finish(){if(native)await screen("close");},
    map:{accountKey:account},
    async prepare(job,files){
      const task={job:job.id,nativeCanvas:native,isolatedTab:automatic,prompt:job.prompt,product:job.product,files,model:job.model_name,preferences:job.video_preferences};
      if(automatic){
        if(!job.prompt?.trim())throw new Attention("page");
        if(!native)task.prompt=(job.prompt.trim()+"\nProduction reference "+job.id+" (do not render this reference as text).").trim();
        if(task.prompt.length>12000)throw new Attention("page");
      }
      await writeFile(path,JSON.stringify(task),{mode:0o600});
      if(native){await screen("prepare");return;}
      if(automatic){
        await screen("open");
        await screen("prepare");
        await screen("preflight");
        return;
      }
      if(process.env.TK_DESKTOP_AUTOMATIC==="true")throw new Attention("page");
      if(job.product || !job.video_preferences){
        console.log("Operator form review required",job.id);
      }else{
        try {await exec("python3",[form,"prepare",path],{timeout:90000});}
        catch {console.log("Operator form review required",job.id);}
      }
      console.log("Review visible shop, media, prompt, model, preferences and cost",job.id);
      await wait("reviewed.json","page");
    },
    async submit(){
      // Exclusive grant. A restarted worker can only reconcile this handoff.
      await writeFile(join(folder,"allow-one-click.json"),JSON.stringify({job:job.id,lease:job.lease}),{flag:"wx",mode:0o600});
      if(automatic){
        await writeFile(join(folder,"clicked.json"),JSON.stringify({job:job.id,time:Date.now()}),{flag:"wx",mode:0o600});
        await screen("submit");
        await sleep(3500);
        return native?screen("receipt"):matchRow();
      }
      console.log("Ready for one attended submission",job.id);
      return receipt();
    },
    async reconcile(){return native?screen("receipt"):automatic?matchRow():receipt();},
    async inspect(){
      if(native)return JSON.parse(await screen("observe"));
      if(automatic){const r=JSON.parse(await screen("observe"));return r.pending?{pending:true}:{ids:[r.title]};}
      if(await read("pause.json"))throw new Attention("uncertain");
      if(await read("platform-failed.json"))return {failed:true};
      const ids=await results();
      return ids?{ids}:{pending:true};
    },
    async download(job,id,dest){
      if(automatic){
        const index=job.expected_ids.indexOf(id);
        if(index<0)throw new Attention("uncertain");
        const slot=native?id.split(":").at(-1):"";
        if(native && (!/^[1-3]$/.test(slot) || id!==job.platform_id+":"+slot))throw new Attention("uncertain");
        const suffix=native?"-"+slot:"";
        const target=join(process.env.TK_DESKTOP_TRANSFER_DIR,"symphony-"+job.id+suffix+".mp4");
        const intentFile="export-intent"+suffix+".json";
        const intent=await read(intentFile);
        if(intent && (intent.job!==job.id || intent.title!==id))throw new Attention("uncertain");
        const existing=await lstat(target).catch(e=>{if(e.code==="ENOENT")return null;throw e;});
        if(existing && (!intent || !existing.isFile()))throw new Attention("uncertain");
        if(!intent)await writeFile(join(folder,intentFile),JSON.stringify({job:job.id,title:id}),{flag:"wx",mode:0o600});
        if(!existing)await screen("save",id);
        await copyFile(target,dest);return;
      }
      const ids=await results(), i=ids?.indexOf(id)??-1;
      if(i<0)throw new Attention("uncertain");
      const src=join(folder,"export-"+i+".mp4");
      if(!(await lstat(src)).isFile())throw new Attention("download");
      await copyFile(src,dest);
    },
  };
}
async function main(){
  const [mode,id,action,value,...rest]=process.argv.slice(2);
  if(mode==="check"){await exec("python3",[form,"check"]);console.log("Shop and visible Symphony page verified");return;}
  if(mode==="mark"){
    if(!/^[a-f0-9-]{36}$/i.test(id))throw Error("Invalid job");
    const folder=join(root,"jobs",id);
    const facts={job:id};
    const files={review:"reviewed",receipt:"platform",exports:"exports",pause:"pause",failed:"platform-failed"};
    if(!Object.hasOwn(files,action))throw Error("Unknown action");
    const task=JSON.parse(await readFile(join(folder,"desktop-form.json"),"utf8"));
    if(task.job!==id)throw Error("Job mismatch");
    if(action==="receipt"){if(!key(value))throw Error("Missing verified platform identifier");facts.platformId=value;}
    if(action==="exports"){if(!key(value)||!rest.length||!rest.every(key))throw Error("Expected platform identifier and result identifiers");Object.assign(facts,{platformId:value,ids:rest});}
    const path=join(folder,files[action]+".json");
    await writeFile(path+".tmp",JSON.stringify(facts),{mode:0o600});await rename(path+".tmp",path);return;
  }
  if(mode==="click"){
    if(!/^[a-f0-9-]{36}$/i.test(id))throw Error("Invalid job");
    const folder=join(root,"jobs",id), grant=JSON.parse(await readFile(join(folder,"allow-one-click.json"),"utf8"));
    if(grant.job!==id)throw Error("Job mismatch");
    // The operator reviews the visible submit arrow, then leaves the pointer over it.
    await exec("python3",[form,"check"]);
    await api.command({op:"heartbeat",id,lease:grant.lease});
    const active=await exec("xdotool",["getactivewindow","getwindowname"]);
    if(active.stdout.trim()!==shop)throw Error("Shop window changed");
    const position=await exec("xdotool",["getmouselocation","--shell"]);
    const geometry=await exec("xdotool",["getactivewindow","getwindowgeometry","--shell"]);
    const field=(text,k)=>Number(text.match(new RegExp("^"+k+"=(\\d+)$","m"))?.[1]);
    if(field(position.stdout,"X")-field(geometry.stdout,"X")!==927 || field(position.stdout,"Y")-field(geometry.stdout,"Y")!==727)
      throw Error("Place pointer on the verified submit arrow");
    await writeFile(join(folder,"clicked.json"),JSON.stringify({job:id,time:Date.now()}),{flag:"wx",mode:0o600});
    await exec("xdotool",["click","1"]);return;
  }
  if(mode==="serve"){
    const running=new Set();
    for(;;){
      try{
        if(running.size>=3){await Promise.race(running);continue;}
        const window=await exec("xdotool",["getactivewindow","getwindowname"],{timeout:3000});
        if(window.stdout.trim()!==shop){await sleep(5000);continue;}
        const {job}=await api.command({op:desktopBatch?"claimDesktop":"claim"});
        if(job){
          if(job.account!==account || !/^[a-f0-9-]{36}$/i.test(job.id))throw Error("Unexpected job");
          const work=execute(job,await adapter(job),api,join(root,"jobs"),{pollMs:15000})
            .catch(()=>console.error("Desktop task interrupted",job.id)).finally(()=>running.delete(work));
          running.add(work);
        }
      }catch{console.error("Desktop worker will recheck its lease and queue");}
      await sleep(5000);
    }
  }
  if(mode!=="once" && mode!=="leased")throw Error("Expected check, once, leased, click or mark");
  let job;
  if(mode==="once"){await exec("python3",[form,"check"]);({job}=await api.command({op:desktopBatch?"claimDesktop":"claim"}));}
  else {let raw="";for await(const chunk of process.stdin)raw+=chunk;({job}=JSON.parse(raw));}
  if(!job)return;
  if(!/^[a-f0-9-]{36}$/i.test(job.id) || job.account!==account)throw Error("Invalid lease or account");
  await execute(job,await adapter(job),api,join(root,"jobs"),{pollMs:3000});
}
main().catch(e=>{console.error("Desktop operation stopped:",e.code??e.name);process.exitCode=1;});
