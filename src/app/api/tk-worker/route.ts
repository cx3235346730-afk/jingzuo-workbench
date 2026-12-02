import { z } from "zod";
import { account, body, db, enabled, guarded, idSchema, invalid, json, MB, put, sha, signed, step, worker } from "@/server/lib/tk-video/service";
import type { TkInput } from "@/lib/tk-video";

export const runtime = "nodejs";
const key = z.string().trim().min(1).max(200);
const reasons = {
  session: "请在执行机的同一浏览器中确认店铺并完成人工验证。",
  uncertain: "无法唯一核对提交结果，请在商家后台核对商品和作品编号。",
  page: "商家页面或输入与已核实流程不一致，请检查执行机。",
  download: "成片下载或解码失败，恢复后将继续下载。",
  upload: "成片回传失败，恢复后将继续上传本地文件。",
  platform: "商家后台已明确显示此任务生成失败。",
};
const command = z.discriminatedUnion("op",[
  z.object({op:z.literal("claim")}),
  z.object({op:z.literal("claimDesktop")}),
  ...(["heartbeat","arm","downloaded","inputs"] as const).map(op => z.object({op:z.literal(op),id:idSchema,lease:idSchema})),
  z.object({op:z.literal("receipt"),id:idSchema,lease:idSchema,platformId:key}),
  z.object({op:z.literal("manifest"),id:idSchema,lease:idSchema,ids:z.array(key).nonempty()}),
  z.object({op:z.literal("pause"),id:idSchema,lease:idSchema,reason:z.enum(["session","uncertain","page","download","upload"])}),
  z.object({op:z.literal("failed"),id:idSchema,lease:idSchema}),
]);
export function POST(request: Request) {
  return guarded(async () => {
    worker(request);
    const cmd = command.parse(await json(request));
    if (cmd.op==="claim" || cmd.op==="claimDesktop") {
      if (!enabled() || (cmd.op === "claimDesktop") !== (process.env.TK_DESKTOP_BATCH === "true")) return Response.json({job:null});
      const {data:job,error} = await db().rpc(cmd.op==="claimDesktop" ? "tk_desktop_claim" : "tk_claim",{p_account:account()});
      if (error) invalid("无法领取任务",503);
      return Response.json({job:job?.id ? job : null});
    }
    if (cmd.op==="inputs") {
      const job = await step(cmd.id,cmd.lease,"heartbeat");
      const inputs = await Promise.all((job.inputs as TkInput[]).map(async input => ({...input,url:await signed(input.path)})));
      return Response.json({inputs});
    }
    const data: Record<string,unknown> = {};
    if (cmd.op==="pause") data.reason = reasons[cmd.reason];
    if (cmd.op==="failed") data.reason = reasons.platform;
    if (cmd.op==="receipt") data.platformId = cmd.platformId;
    if (cmd.op==="manifest") data.ids = cmd.ids;
    const job = await step(cmd.id,cmd.lease,cmd.op,data);
    return Response.json({phase:job.phase});
  });
}
export function PUT(request: Request) {
  return guarded(async () => {
    worker(request);
    const id = idSchema.parse(request.headers.get("x-job-id"));
    const lease = idSchema.parse(request.headers.get("x-job-lease"));
    const index = z.string().regex(/^\d+$/).transform(Number).parse(request.headers.get("x-result-index"));
    const digest = z.string().regex(/^[0-9a-f]{64}$/).parse(request.headers.get("x-content-sha256"));
    const job = await step(id,lease,"heartbeat");
    const resultId = job.expected_ids[index];
    if (!resultId || job.phase!=="uploading") invalid("任务当前无法接收该成片",409);
    const buffer = await body(request,128*MB);
    if (buffer.length<12 || buffer.toString("ascii",4,8)!=="ftyp" || sha(buffer)!==digest) invalid("成片格式或校验和无效",422);
    const path = job.owner_id+"/"+id+"/outputs/"+index+"-"+digest+".mp4";
    await put(path,buffer,"video/mp4");
    const record = await step(id,lease,"stored",{id:resultId,path,bytes:buffer.length,sha256:digest});
    return Response.json({phase:record.phase});
  });
}
