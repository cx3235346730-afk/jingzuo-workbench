import { type NextRequest } from "next/server";
import { z } from "zod";
import { getMarketActor } from "@/lib/market/auth";
import { planSchema, scheduleError, type PublishReceipt } from "@/lib/chuhaijiang/batch-publish";
import { apiErrorResponse, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { withGateway, callGateway } from "@/server/lib/chuhaijiang/gateway";
import { connectionDatabase, readSession, webOrigin } from "@/server/lib/chuhaijiang/session";
import { receiptHistory, refreshReceipt, rememberPlan, submitVideo } from "@/server/lib/chuhaijiang/batch-publish";
import { publishDirectory } from "@/server/lib/chuhaijiang/publish-directory";
import { isOfficeRequest, requireSharedConnection } from "@/server/lib/chuhaijiang/office-sharing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const uuid = z.string().uuid();
const actions = z.discriminatedUnion("action", [
  z.object({action:z.literal("products"),account:z.number().int().positive(),source:z.enum(["shop","showcase"]).default("showcase"),keyword:z.string().max(200),cursor:z.string().max(2048)}),
  z.object({action:z.literal("confirm"), confirmed:z.literal(true), plan:planSchema}),
  z.object({action:z.literal("status"), batch:uuid, id:uuid}),
]);
const json = (value: unknown) => Response.json(value,{headers:{"Cache-Control":"private, no-store"}});

async function sessionFor(request: NextRequest) {
  if (request.method !== "GET" && request.headers.get("origin") !== webOrigin(request))
    throw new VisualFlowError("FORBIDDEN","请从当前工作台提交请求。",403);
  const office = isOfficeRequest(request);
  const session = office ? requireSharedConnection(true) : readSession(request,(await getMarketActor(request)).user?.id ?? "local");
  if (!session?.tokens) throw new VisualFlowError("UPSTREAM_AUTH_ERROR","请先连接出海匠账号。",401);
  guardRequest(request,"chj-batch:"+session.id+":"+request.method,120);
  return { session, office };
}

function browserReceipt(entry: PublishReceipt, office: boolean) {
  if (!office) return entry;
  return { ...entry, batch: entry.batch.slice("office/".length), result: { ...entry.result, session: undefined } };
}

export async function GET(request: NextRequest) {
  try {
    const {session, office} = await sessionFor(request);
    if (request.nextUrl.searchParams.get("view") === "accounts") return json(await withGateway(session, publishDirectory));
    return json(receiptHistory(connectionDatabase(),session.id,office).map(row => browserReceipt(row,office)));
  }
  catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const {session, office} = await sessionFor(request);
    const input = await parseJson(request,actions);
    if (input.action === "products") {
      const reply = await withGateway(session,client => callGateway(client,"social_tools",{action:"shop_products",params:{
        account_id:input.account,data_source:input.source,page_size:20,title_keyword:input.keyword || undefined,page_token:input.cursor || undefined,
      }}));
      const data = reply?.data?.data ?? reply?.data ?? reply;
      if (data?.base_resp?.code || !Array.isArray(data?.products)) throw new VisualFlowError("MCP_TOOL_FAILED",data?.base_resp?.msg || "橱窗商品读取失败。",502);
      const products = z.array(z.object({id:z.string().min(1),title:z.string().nullish(),images:z.unknown(),added_status:z.string().nullish()})).parse(data.products);
      return json({
        products:products.map(p => ({
          id:p.id, title:p.title ?? "",
          showcaseStatus:p.added_status,
          image:Array.isArray(p.images) ? p.images.find(image=>typeof image?.url==="string" && image.url)?.url : undefined,
        })),
        cursor:data.next_page_token || "",
        total:typeof data.total_count==="number" ? data.total_count : null,
      });
    }
    const db = connectionDatabase();
    const prefix = office ? "office/" : "";
    if (input.action === "status") return json(browserReceipt(await withGateway(session,client => refreshReceipt(db,client,session.id,prefix+input.batch,input.id)),office));
    for (const item of input.plan.items) {
      const error = scheduleError(item.scheduled);
      if (error) throw new VisualFlowError("VALIDATION_ERROR",item.filename+" · "+error,400);
    }
    const account = await withGateway(session,client => callGateway(client,"account_info",{}));
    if (!["commercial","member_connector"].includes(account?.channel))
      throw new VisualFlowError("UPSTREAM_AUTH_ERROR","无法确认出海匠授权，请重新连接。",401);
    rememberPlan(db,session.id,prefix+input.plan.id,input.plan.items);
    return json({confirmed:true});
  } catch (error) { return apiErrorResponse(error); }
}

export async function PUT(request: NextRequest) {
  try {
    const {session, office} = await sessionFor(request);
    const batch = uuid.safeParse(request.nextUrl.searchParams.get("batch"));
    const id = uuid.safeParse(request.nextUrl.searchParams.get("id"));
    if (!batch.success || !id.success || !request.body) throw new VisualFlowError("VALIDATION_ERROR","缺少已确认的清单或视频文件。",400);
    const body = request.body;
    const key = office ? "office/"+batch.data : batch.data;
    return json(browserReceipt(await withGateway(session,client => submitVideo(connectionDatabase(),client,session.id,key,id.data,body,request.signal)),office));
  } catch (error) { return apiErrorResponse(error); }
}
