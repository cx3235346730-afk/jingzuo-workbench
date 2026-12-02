import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMarketActor } from "@/lib/market/auth";
import { apiErrorResponse, VisualFlowError } from "@/lib/visualflow/api-error";
import { recentVideos } from "@/server/lib/chuhaijiang/recent-videos";
import { reportAccounts, dailyReport } from "@/server/lib/chuhaijiang/report";
import { moveDay } from "@/lib/chuhaijiang/daily-report";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { needsReview, toolNames } from "@/lib/chuhaijiang/tools";
import { callGateway, connectionInfo, timedFetch, withGateway } from "@/server/lib/chuhaijiang/gateway";
import { cookieName, endpoint, forgetSession, lifetime, oauthProvider, officeFlowCookie, readSession, redeemOfficeCode, startSession, webOrigin } from "@/server/lib/chuhaijiang/session";
import { officeHostOrigin, officeOrigin } from "@/lib/chuhaijiang/office";
import { configureOfficeShare, isOfficeRequest, requireSharedConnection, sharedConnection } from "@/server/lib/chuhaijiang/office-sharing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const bodySchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("connect") }), z.object({ operation: z.literal("disconnect") }),
  z.object({ operation: z.literal("officeAuthorize") }),
  z.object({ operation: z.literal("officeShare"), scope: z.enum(["off","reports","publish"]) }),
  z.object({ operation: z.literal("officeRedeem"), code: z.string().trim().min(1).max(40) }),
  z.object({ operation:z.literal("recentVideos"), days:z.union([z.literal(7),z.literal(30),z.literal(90)]), page:z.number().int().min(1).max(10000), sort:z.enum(["display_time","views","orders"]), until:z.number().int().positive() }),
  z.object({ operation:z.literal("reportAccounts"), keyword:z.string().max(160), page:z.number().int().min(1).max(1000) }),
  z.object({ operation:z.literal("dailyReport"), account:z.number().int().positive(), zone:z.enum(["Asia/Shanghai","America/Mexico_City","America/Los_Angeles","America/New_York","UTC"]), date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
    try { return moveDay(value,0) === value; } catch { return false; }
  }, "请选择有效日期") }),
  z.object({ operation: z.literal("call"), name: z.string(), args: z.record(z.string(), z.unknown()), confirmed: z.boolean().optional() }),
]);
const json = (value: unknown) => NextResponse.json(value, { headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: NextRequest) {
  try {
    guardRequest(request, "chuhaijiang:status");
    if (isOfficeRequest(request)) {
      const session = sharedConnection();
      if (!session) return json({ connected: false });
      const account = await withGateway(session, client => callGateway(client, "account_info", {}));
      if (!["commercial","member_connector"].includes(account?.channel)) throw new VisualFlowError("UPSTREAM_AUTH_ERROR", "请在主机重新连接出海匠。", 401);
      return json({ connected: true, account: { channel: account.channel }, sharedScope: session.scope });
    }
    const actor = await getMarketActor(request);
    const session = readSession(request, actor.user?.id ?? "local");
    if (!session?.tokens) return json({ connected: false });
    const result = await withGateway(session, connectionInfo);
    const share = webOrigin(request) === officeHostOrigin ? sharedConnection() : undefined;
    return json({ ...result, sharedScope: share?.id === session.id ? share.scope : undefined });
  } catch (error) { return apiErrorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const origin = webOrigin(request);
    if (request.headers.get("origin") !== origin) throw new VisualFlowError("FORBIDDEN", "请从当前工作台提交请求。", 403);
    guardRequest(request, "chuhaijiang:action");
    const body = await parseJson(request, bodySchema);
    const shared = isOfficeRequest(request);
    if (shared && !["recentVideos","reportAccounts","dailyReport"].includes(body.operation))
      throw new VisualFlowError("FORBIDDEN", "此操作仅能在主机工作台进行。", 403);
    const owner = shared ? "office" : (await getMarketActor(request)).user?.id ?? "local";
    const session = shared ? requireSharedConnection() : readSession(request, owner);
    if (body.operation === "officeShare") {
      if (origin !== officeHostOrigin || !session?.tokens) throw new VisualFlowError("FORBIDDEN", "请在已连接的主机工作台管理共享。", 403);
      configureOfficeShare(session, body.scope);
      return json({ scope: body.scope });
    }
    if (body.operation === "officeRedeem") {
      if (origin !== officeOrigin || session?.tokens) throw new VisualFlowError("VALIDATION_ERROR", "请在待连接的办公室电脑上输入授权码。", 400);
      const token = redeemOfficeCode(body.code, owner);
      if (!token) throw new VisualFlowError("VALIDATION_ERROR", "授权码有误、已用过或已过期，请核对或在主机上重新授权。", 400);
      const response = json({ paired: true });
      response.cookies.set(cookieName, token, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: lifetime });
      return response;
    }
    if (body.operation === "connect" || body.operation === "officeAuthorize") {
      const officeSetup = body.operation === "officeAuthorize";
      if (officeSetup && origin !== officeHostOrigin) throw new VisualFlowError("FORBIDDEN", "请在办公室主机上为新电脑授权。", 403);
      if (origin === officeOrigin) throw new VisualFlowError("VALIDATION_ERROR", "请使用主机生成的办公室授权码。", 400);
      if (!origin.startsWith("https://") && !["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname))
        throw new VisualFlowError("VALIDATION_ERROR", "请用本机 127.0.0.1 地址或 HTTPS 站点进行授权。", 400);
      const fresh = startSession(origin, owner);
      let url: URL | undefined;
      try {
        await auth(oauthProvider(fresh.session, value => { url = value; }), { serverUrl: endpoint, fetchFn: timedFetch });
        if (!url || url.origin !== "https://openapi.gateway.chuhaijiang.com") throw new Error("Missing authorization URL");
      } catch {
        forgetSession(fresh.session);
        throw new VisualFlowError("MCP_CONNECTION_FAILED", "未能打开出海匠官方授权，请检查网络和网站回调地址。", 502);
      }
      if (session && !officeSetup) forgetSession(session);
      const response = json({ url: url.toString() });
      response.cookies.set(officeSetup ? officeFlowCookie : cookieName, fresh.token, {
        httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path: officeSetup ? "/callback" : "/", maxAge: officeSetup ? 600 : lifetime,
      });
      return response;
    }
    if (body.operation === "disconnect") {
      if (session) forgetSession(session);
      const response = json({ connected: false });
      response.cookies.set(cookieName, "", { path: "/", maxAge: 0 });
      return response;
    }
    if (!session?.tokens) throw new VisualFlowError("UPSTREAM_AUTH_ERROR", "请先连接出海匠账号。", 401);
    if (body.operation === "recentVideos") return json(await withGateway(session, client => recentVideos(client,body.days,body.page,body.sort,body.until)));
    if (body.operation === "reportAccounts") return json(await withGateway(session, client => reportAccounts(client, body.keyword, body.page)));
    if (body.operation === "dailyReport") return json(await withGateway(session, client => dailyReport(client, body.account, body.date, body.zone)));
    if (!toolNames.has(body.name)) throw new VisualFlowError("VALIDATION_ERROR", "未知的出海匠工具。", 400);
    if (needsReview(body.name, body.args) && !body.confirmed) throw new VisualFlowError("VALIDATION_ERROR", "请先核对并确认本次操作。", 400);
    return json(await withGateway(session, async client => {
      if (body.name === "amazon" || body.name === "ai_generate" || (body.name === "canvas" && body.args.action === "generate")) {
        const account = await callGateway(client, "account_info", {});
        if (body.name === "amazon" && account?.channel !== "commercial")
          throw new VisualFlowError("FORBIDDEN", "Amazon 数据查询需要商业通道。", 403);
      }
      return { result: await callGateway(client, body.name, body.args) };
    }));
  } catch (error) { return apiErrorResponse(error); }
}
