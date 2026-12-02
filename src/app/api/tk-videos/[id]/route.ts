import { z } from "zod";
import { db, guarded, invalid, json, member, owned, signed } from "@/server/lib/tk-video/service";
type Context = {params: Promise<{id: string}>};
export function GET(request: Request, context: Context) {
  return guarded(async () => {
    const job = await owned((await context.params).id,await member());
    const query = new URL(request.url).searchParams;
    if (query.has("input") || query.has("result")) {
      const input = query.has("input") ? job.inputs[z.coerce.number().int().nonnegative().parse(query.get("input"))] : null;
      const id = query.get("result") ?? "";
      const result = job.expected_ids.includes(id) && Object.hasOwn(job.outputs,id) ? job.outputs[id] : null;
      const file = input ?? result;
      if (!file) invalid("文件不存在",404);
      const url = await signed(file.path,query.has("download") ? (input?.name ?? "video-"+(job.expected_ids.indexOf(id)+1)+".mp4") : false);
      if (!process.env.TK_SUPABASE_URL) return new Response(null,{status:307,headers:{Location:url}});
      const range = request.headers.get("range");
      const response = await fetch(url,{cache:"no-store",redirect:"error",signal:request.signal,
        headers:range ? {Range:range} : {}});
      if (!response.ok && response.status !== 416) invalid("无法读取任务文件",502);
      const headers = new Headers();
      for (const name of ["content-type","content-length","content-range","accept-ranges","content-disposition"]) {
        const value = response.headers.get(name);
        if (value) headers.set(name,value);
      }
      return new Response(response.body,{status:response.status,headers});
    }
    const {data,error} = await db().from("tk_video_events").select("id,phase,message,created_at").eq("job_id",job.id).order("id",{ascending:false}).limit(100);
    if (error) invalid("无法读取任务日志",503);
    return Response.json({job,events:data});
  });
}
export function POST(request: Request, context: Context) {
  return guarded(async () => {
    const owner = await member();
    const job = await owned((await context.params).id,owner);
    const action = z.discriminatedUnion("op",[
      z.object({op:z.literal("resume"),platform:z.string().trim().min(1).max(200).optional()}),
      z.object({op:z.literal("closeUnsubmitted"),confirmed:z.literal(true)}),
      z.object({op:z.literal("review"),value:z.enum(["accepted","rejected","pending"])}),
    ]).parse(await json(request));
    if (action.op==="resume") {
      const {error} = await db().rpc("tk_resume",{p_job:job.id,p_owner:owner,p_platform:action.platform ?? null});
      if (error) invalid("任务当前无法恢复，请刷新后核对",409);
    } else if (action.op==="closeUnsubmitted") {
      const {error} = await db().rpc("tk_close_unsubmitted",{p_job:job.id,p_owner:owner});
      if (error) invalid("当前状态不允许结束排队，请刷新后核对",409);
    } else {
      if (job.phase!=="completed") invalid("成片回传后才能验收",409);
      const {error} = await db().from("tk_video_jobs").update({review:action.value}).eq("id",job.id).eq("owner_id",owner).eq("phase","completed");
      if (error) invalid("验收状态保存失败",503);
    }
    return Response.json({ok:true});
  });
}
