import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { browserDeskEnabled, tkBrowserCookie, validBrowserToken } from "@/lib/tk-browser-session";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { allowedMember, tkSession } from "./auth";
import { VisualFlowError, apiErrorResponse } from "@/lib/visualflow/api-error";
import type { TkJob } from "@/lib/tk-video";

export const bucket = "tk-seller-videos";
export const MB = 1024 * 1024;
const baseFields = "id,product,prompt,model_name,video_preferences,account,phase,resume_phase,platform_id,reason,attempts,created_at,updated_at,review,inputs,expected_ids,outputs";
export const fields = process.env.TK_DESKTOP_BATCH === "true" ? `${baseFields},desktop_lease` as const : baseFields;
export const idSchema = z.uuid();
export const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
export function invalid(message: string, status = 400): never {
  throw new VisualFlowError("VALIDATION_ERROR", message, status, false);
}
export function db() {
  const client = createSupabaseAdminClient(process.env.TK_SUPABASE_URL ? {
    supabaseUrl:process.env.TK_SUPABASE_URL, supabaseServiceRoleKey:process.env.TK_SUPABASE_SERVICE_ROLE_KEY ?? null,
  } : undefined);
  if (!client) invalid("尚未配置任务数据库与私有存储", 503);
  return client;
}
export function account() {
  const value = process.env.TK_SELLER_ACCOUNT?.trim();
  if (!value) invalid("尚未配置执行账号", 503);
  return value;
}
export function enabled() {
  return process.env.TK_SELLER_ENABLED === "true" && Boolean(process.env.TK_SELLER_ACCOUNT?.trim()) &&
    (process.env.TK_WORKER_TOKEN?.length ?? 0) >= 32;
}
export function queueEnabled() {
  return enabled() || (process.env.TK_QUEUE_ENABLED === "true" && Boolean(process.env.TK_SELLER_ACCOUNT?.trim()));
}
export async function member() {
  if (browserDeskEnabled()) {
    const jar = await cookies();
    // Keep existing members' records visible while their previous session is valid.
    if (jar.getAll().some(c => c.name === "tk-symphony-session" || c.name.startsWith("tk-symphony-session."))) {
      const session = await tkSession();
      const user = (await session?.auth.getUser())?.data.user;
      if (user && allowedMember(user.id)) return user.id;
    }
    const token = jar.get(tkBrowserCookie)?.value;
    if (!validBrowserToken(token)) invalid("请打开商家视频工作台并允许保存浏览器 Cookie。",401);
    const bytes = createHash("sha256").update("tk-desk-browser/v1/"+token).digest();
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = bytes.toString("hex");
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join("-");
  }
  const client = await tkSession();
  if (!client) invalid("商家视频登录尚未配置",503);
  const {data:{user}} = await client.auth.getUser();
  if (!user) throw new VisualFlowError("UNAUTHORIZED","请先登录后再继续",401,false);
  if (!allowedMember(user.id)) invalid("此账户没有商家视频工作台权限", 403);
  return user.id;
}

// The jobs table references auth.users. Allocate a private owner only on the
// first valid submission, never on page views or when the worker is disabled.
export async function ensureSubmissionOwner(owner: string) {
  if (!browserDeskEnabled() || allowedMember(owner)) return;
  const admin = db().auth.admin;
  const existing = await admin.getUserById(owner);
  if (existing.data.user?.app_metadata.tk_browser_owner === true) return;
  if (!existing.error || existing.error.status !== 404) invalid("无法核对浏览器任务归属",503);
  const created = await admin.createUser({
    id:owner, email:"browser-"+owner+"@symphony.invalid", password:randomBytes(32).toString("base64url"),
    app_metadata:{tk_browser_owner:true},
  });
  if (created.data.user?.id === owner) return;
  const retry = await admin.getUserById(owner);
  if (retry.data.user?.app_metadata.tk_browser_owner !== true) invalid("无法建立浏览器任务归属",503);
}
export function worker(request: Request) {
  const token = process.env.TK_WORKER_TOKEN;
  const supplied = request.headers.get("authorization") ?? "";
  if (!token || token.length < 32 || !timingSafeEqual(Buffer.from(sha("Bearer " + token)), Buffer.from(sha(supplied))))
    invalid("执行机认证失败", 401);
}
export async function guarded(run: () => Promise<Response>) {
  try {
    const response = await run();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    if (error instanceof z.ZodError || error instanceof SyntaxError) return Response.json({error:{message:"请求参数无效"}},{status:400});
    return apiErrorResponse(error);
  }
}
export async function body(request: Request, max: number) {
  if (Number(request.headers.get("content-length")) > max) invalid("文件或请求超过大小限制",413);
  const reader = request.body?.getReader();
  if (!reader) invalid("请求为空");
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const item = await reader.read();
    if (item.done) break;
    length += item.value.length;
    if (length > max) { await reader.cancel(); invalid("文件或请求超过大小限制",413); }
    chunks.push(item.value);
  }
  return Buffer.concat(chunks);
}
export async function json(request: Request) {
  return JSON.parse((await body(request,65536)).toString("utf8"));
}
export async function owned(id: string, owner: string): Promise<TkJob> {
  const {data,error} = await db().from("tk_video_jobs").select(fields).eq("id", idSchema.parse(id)).eq("owner_id",owner).maybeSingle<TkJob>();
  if (error) invalid("读取任务失败",503);
  if (!data) invalid("找不到任务",404);
  return data;
}
export async function put(path: string, data: Buffer, type: string) {
  const {error} = await db().storage.from(bucket).upload(path, data, {contentType:type,upsert:false});
  // Only the server writes this private bucket; every object name includes its digest.
  if (error && !["Duplicate","ResourceAlreadyExists"].includes(String("error" in error ? error.error : "")) &&
      !("statusCode" in error && String(error.statusCode)==="409")) invalid("写入私有存储失败",503);
}
export async function signed(path: string, download: string | false = false) {
  const {data,error} = await db().storage.from(bucket).createSignedUrl(path, 3600, {download});
  if (error || !data?.signedUrl) invalid("文件暂不可用",503);
  return data.signedUrl;
}
export async function step(id: string, lease: string, op: string, data: Record<string, unknown> = {}) {
  const result = await db().rpc("tk_step",{p_job:id,p_lease:lease,p_op:op,p_data:data});
  if (result.error) invalid("任务租约或阶段已改变，请重新核对",409);
  return result.data;
}
