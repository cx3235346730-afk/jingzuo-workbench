import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { initialResult, scheduleError, videoPublishParams, type PublishItem, type PublishReceipt, type PublishResult } from "@/lib/chuhaijiang/batch-publish";
import { callGateway } from "./gateway";

type Row = { batch: string; plan: string; result: string };
const unpack = (row: Row): PublishReceipt => ({ batch: row.batch, item: JSON.parse(row.plan), result: JSON.parse(row.result) });
export function receiptHistory(db: DatabaseSync, owner: string, office = false) {
  const rows = db.prepare("SELECT batch,plan,result FROM publish_items WHERE session_id=? AND batch IN (SELECT batch FROM publish_items WHERE session_id=? AND (batch LIKE 'office/%')=? GROUP BY batch ORDER BY MAX(created) DESC LIMIT 10) ORDER BY created DESC,rowid")
    .all(owner, owner, Number(office)) as Row[];
  return rows.map(unpack);
}
export function rememberPlan(db: DatabaseSync, owner: string, batch: string, items: PublishItem[]) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const stored = db.prepare("SELECT plan FROM publish_items WHERE session_id=? AND batch=? ORDER BY rowid").all(owner, batch);
    if (stored.length) {
      if (JSON.stringify(stored.map(row => JSON.parse(String(row.plan)))) !== JSON.stringify(items))
        throw new VisualFlowError("VALIDATION_ERROR","清单已确认，修改后请新建一批。",409);
    } else {
      const insert = db.prepare("INSERT INTO publish_items (session_id,batch,item_id,created,plan,result) VALUES (?,?,?,?,?,?)");
      const now = Date.now();
      for (const item of items) insert.run(owner, batch, item.id, now, JSON.stringify(item), JSON.stringify(initialResult));
    }
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}
export function receipt(db: DatabaseSync, owner: string, batch: string, id: string) {
  const row = db.prepare("SELECT batch,plan,result FROM publish_items WHERE session_id=? AND batch=? AND item_id=?").get(owner,batch,id) as Row | undefined;
  if (!row) throw new VisualFlowError("NOT_FOUND","发布清单不存在。",404);
  return unpack(row);
}

function change(db: DatabaseSync, owner: string, entry: PublishReceipt, attempt: string, result: PublishResult) {
  return db.prepare("UPDATE publish_items SET result=? WHERE session_id=? AND batch=? AND item_id=? AND attempt=?")
    .run(JSON.stringify(result),owner,entry.batch,entry.item.id,attempt).changes === 1;
}

function business(reply: Record<string, unknown>) {
  // The two connector channels can place the business fields one level apart.
  const outer = (reply?.data ?? reply) as Record<string, unknown>;
  const base = outer?.base_resp as { code?: number; msg?: string } | undefined;
  if (!outer || (base?.code ?? 0) !== 0 || reply.error) throw new Error(String(base?.msg || reply.user_guidance || "出海匠未能完成请求。"));
  return (outer.data ?? outer) as Record<string, unknown>;
}
function httpsUrl(raw: unknown) {
  if (typeof raw !== "string") return;
  try { const parsed = new URL(raw); if (parsed.protocol === "https:") return raw; } catch { /* Missing or invalid provider URL. */ }
}

export async function uploadVerified(client: Client, item: PublishItem, body: ReadableStream<Uint8Array>, signal: AbortSignal, fetcher = fetch) {
  const storage = business(await callGateway(client,"upload_file",{file_name:item.filename, accelerated:true}));
  const put = httpsUrl(storage.url), access = httpsUrl(storage.signed_url);
  if (!put || !access || typeof storage.os_bucket !== "string" || !storage.os_bucket || typeof storage.os_key !== "string" || !storage.os_key)
    throw new Error("出海匠未返回完整的上传地址。");
  const response = await fetcher(put, { method:"PUT", body, duplex:"half", redirect:"error", signal, headers:{"Content-Type":item.mime, "Content-Length":String(item.size)} } as RequestInit);
  if (!response.ok) throw new Error("视频上传失败。");
  const check = await fetcher(access, { headers:{Range:"bytes=0-0"}, redirect:"error", cache:"no-store", signal });
  const size = check.status === 206 ? check.headers.get("content-range")?.match(/\/(\d+)$/)?.[1] :
    check.status === 200 ? check.headers.get("content-length") : null;
  await check.body?.cancel();
  if (!size || Number(size) !== item.size) throw new Error("上传大小校验失败，请重新上传该视频。");
  return { bucket:storage.os_bucket, key:storage.os_key };
}

function details(rows: unknown, item: PublishItem, fallback: string) {
  if (!Array.isArray(rows)) return [];
  return rows.map(value => {
    const row = typeof value === "object" && value !== null ? value : { platform_account_id:value };
    const id = row.platform_account_id ?? row.account_id ?? row.id;
    const label = item.targets.find(t => t.id === Number(id))?.name || row.display_name || row.account_name || String(id ?? "平台账号");
    const status = [fallback, row.status, row.error_message || row.reason || row.message].filter(Boolean).join(" · ");
    return { label:String(label), status, url:httpsUrl(row.platform_url) };
  });
}

export async function submitVideo(db: DatabaseSync, client: Client, owner: string, batch: string, id: string, body: ReadableStream<Uint8Array>, signal: AbortSignal, fetcher = fetch) {
  const entry = receipt(db,owner,batch,id);
  if (!["ready","upload_failed","uploading"].includes(entry.result.state)) return entry;
  const attempt = randomUUID();
  const claimed = db.prepare("UPDATE publish_items SET attempt=?,result=? WHERE session_id=? AND batch=? AND item_id=? AND result=?")
    .run(attempt,JSON.stringify({state:"uploading",message:"正在上传"}),owner,batch,id,JSON.stringify(entry.result));
  if (!claimed.changes) return receipt(db,owner,batch,id);
  let submitting = false;
  try {
    const checkTime = () => { const error = scheduleError(entry.item.scheduled); if (error) throw new Error(error); };
    checkTime();
    const {bucket,key} = await uploadVerified(client,entry.item,body,signal,fetcher);
    checkTime();
    signal.throwIfAborted();
    if (!change(db,owner,entry,attempt,{state:"submitting",message:"已发出提交请求，等待平台回执"})) return receipt(db,owner,batch,id);
    submitting = true;
    const res = business(await callGateway(client,"social_publish",{ action:"upload_and_publish", params:videoPublishParams(entry.item,bucket,key) }));
    const session = res.session_token;
    const skipped = details(res.skipped_accounts,entry.item,"未受理");
    const result: PublishResult = typeof session === "string" && session ? {state:"accepted",session,message:"已提交，等待平台处理",details:skipped} :
      {state:"unknown",message:"未取得发布回执，请在出海匠核对。",details:skipped};
    change(db,owner,entry,attempt,result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "处理失败";
    change(db,owner,entry,attempt,{state:submitting ? "unknown" : "upload_failed",message:submitting ? "提交结果待核对，请到出海匠确认。"+msg : msg});
  }
  return receipt(db,owner,batch,id);
}

export async function refreshReceipt(db: DatabaseSync, client: Client, owner: string, batch: string, id: string) {
  const entry = receipt(db,owner,batch,id);
  if (entry.result.state !== "accepted" || !entry.result.session) return entry;
  const data = business(await callGateway(client,"social_publish",{action:"session",params:{session_token:entry.result.session}}));
  const session = (data.session ?? data) as Record<string,unknown>;
  const state = String(session.status);
  const terminal = ["completed","completed_with_errors","failed","cancelled"].includes(state);
  const skipped = (entry.result.details ?? []).filter(d => d.status.startsWith("未受理"));
  const outcomes = details(session.publications ?? data.publications,entry.item,"");
  const hasErrors = skipped.length > 0 || outcomes.some(d => /failed|cancelled|error/i.test(d.status));
  const result: PublishResult = { ...entry.result, details:[...skipped,...outcomes],
    state: terminal ? (state === "completed" && !hasErrors ? "completed" : "failed") : "accepted",
    message: terminal ? state === "completed" && !hasErrors ? "平台已完成处理" : "平台处理结束，请核对各账号结果" : "已提交，平台仍在处理" };
  db.prepare("UPDATE publish_items SET result=? WHERE session_id=? AND batch=? AND item_id=? AND result=?")
    .run(JSON.stringify(result),owner,batch,id,JSON.stringify(entry.result));
  return receipt(db,owner,batch,id);
}
