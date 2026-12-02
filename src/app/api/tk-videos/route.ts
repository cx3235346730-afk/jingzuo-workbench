import { z } from "zod";
import { symphonyModels, symphonyPreferences } from "@/lib/canvas-symphony";
import type { TkInput } from "@/lib/tk-video";
import { MB, account, body, db, enabled, queueEnabled, ensureSubmissionOwner, guarded, idSchema, invalid, member, put, sha } from "@/server/lib/tk-video/service";

export const runtime = "nodejs";
export function GET(request: Request) {
  return guarded(async () => {
    const owner = await member();
    const page = z.coerce.number().int().min(0).max(100000).parse(new URL(request.url).searchParams.get("page") ?? 0);
    const {data,error} = await db().from("tk_video_jobs").select("id,product,phase,reason,created_at")
      .eq("owner_id",owner).order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*30,page*30+29);
    if (error) invalid("无法读取任务列表，请核对数据库迁移",503);
    return Response.json({jobs:data, enabled:queueEnabled(), executionEnabled:enabled()});
  });
}
function imageType(bytes: Buffer) {
  if (bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) return "image/png";
  if (bytes.subarray(0,3).equals(Buffer.from("ffd8ff","hex"))) return "image/jpeg";
  if (bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP") return "image/webp";
  invalid("首版支持 JPG、PNG 和 WebP 参考图片");
}
export function POST(request: Request) {
  return guarded(async () => {
    const owner = await member();
    if (!queueEnabled()) invalid("尚未启用已核实的商家页面流程",503);
    const bytes = await body(request,32*MB);
    const form = await new Response(new Uint8Array(bytes),{headers:{"Content-Type":request.headers.get("content-type") ?? ""}}).formData().catch(() => invalid("表单格式无效"));
    const id = idSchema.parse(form.get("id"));
    const product = z.string().trim().max(300).parse(form.get("product") ?? "");
    const prompt = z.string().trim().max(12000).parse(form.get("prompt") ?? "");
    const modelName = form.get("modelName");
    if (modelName !== null && !symphonyModels.some(model => model.modelName === modelName)) invalid("未知的 Symphony 模型");
    const rawPreferences = form.get("videoPreferences");
    let preferences: ReturnType<typeof symphonyPreferences> | undefined;
    if (rawPreferences !== null) {
      const model = symphonyModels.find(item => item.modelName === modelName);
      if (!model || typeof rawPreferences !== "string") invalid("视频偏好缺少有效的 Symphony 模型");
      const input = z.object({ count:z.number().int(), duration:z.number().int(), resolution:z.literal("720p"), ratio:z.literal("9:16"), audio:z.literal(true) }).parse(JSON.parse(rawPreferences));
      try { preferences = symphonyPreferences(model.modelKey, input); }
      catch { invalid("视频数量或时长超出模型支持范围"); }
    }
    const files = form.getAll("file");
    if (!product && !prompt && !files.length) invalid("请添加参考图片或填写制作要求");
    if (files.length>10) invalid("每个任务最多上传 10 张参考图片");
    const inputs: TkInput[] = [];
    const uploads = [];
    for (const file of files) {
      if (typeof file === "string" || !file.size || file.size>10*MB) invalid("单张参考图片须在 10 MB 以内");
      const buffer = Buffer.from(await file.arrayBuffer());
      const type = imageType(buffer);
      const hash = sha(buffer);
      const path = owner+"/"+id+"/inputs/"+hash;
      inputs.push({name:file.name.slice(0,180),path,bytes:buffer.length,type,sha256:hash});
      uploads.push({path,buffer,type});
    }
    const fingerprint = sha(JSON.stringify([account(),product,prompt,inputs,...(modelName ? [modelName] : []),...(preferences ? [preferences] : [])]));
    const existing = async () => {
      const {data,error} = await db().from("tk_video_jobs").select("fingerprint").eq("id",id).eq("owner_id",owner).maybeSingle();
      if (error) invalid("无法核对任务",503);
      if (data && data.fingerprint!==fingerprint) invalid("提交编号已用于不同的任务",409);
      return Boolean(data);
    };
    if (await existing()) return Response.json({id, executionEnabled:enabled()});
    if (process.env.TK_DESKTOP_BATCH === "true" && modelName && (!["Dreamina Seedance 2.0","Dreamina Seedance 2.0 Mini","Video 1.5 Pro"].includes(String(modelName))
        || !preferences || !prompt || files.length !== 1 || product)) {
      invalid("A 店支持 Seedance 2.0、Seedance 2.0 Mini 和 Video 1.5 Pro。请连接一张参考图并填写提示词。",422);
    }
    const immediate = process.env.TK_DESKTOP_BATCH === "true";
    if (immediate) {
      const {data,error} = await db().rpc("tk_desktop_reserve",{
        p_id:id, p_owner:owner, p_account:account(), p_fingerprint:fingerprint,
      });
      if (error) invalid("无法确认 Symphony 执行机是否空闲，请稍后再试。",503);
      if (data === "full") invalid("Symphony 的 3 个执行位置已占满，请等一个位置空出后再提交。",429);
      if (data === "session") invalid("A 店需要在紫鸟中完成人工验证。",409);
      if (data === "offline") invalid("Symphony 执行机未就绪，请在 A 店画布打开后再提交。",409);
      if (data !== "ok") invalid("任务编号已用于另一项提交。",409);
    }
    await ensureSubmissionOwner(owner);
    for (const file of uploads) await put(file.path,file.buffer,file.type);
    const row = {id,owner_id:owner,account:account(),product,prompt,inputs,fingerprint,model_name:modelName,video_preferences:preferences,...(immediate ? {desktop_lease:true} : {})};
    const {error}=await db().from("tk_video_jobs").insert(row);
    if (error && !(error.code==="23505" && await existing())) invalid("任务保存失败，请用相同提交编号重试",503);
    return Response.json({id, immediate, executionEnabled:enabled()},{status:201});
  });
}
