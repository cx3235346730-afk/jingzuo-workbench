import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
import { NextRequest, NextResponse } from "next/server";
import { getMarketActor } from "@/lib/market/auth";
import { consumeState, endpoint, forgetSession, issueOfficeCode, oauthProvider, officeFlowCookie, readSession, webOrigin } from "@/server/lib/chuhaijiang/session";
import { officeHostOrigin } from "@/lib/chuhaijiang/office";
import { timedFetch } from "@/server/lib/chuhaijiang/gateway";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  let outcome = "expired";
  let officeCode: string | undefined;
  let officeFlow = false;
  try {
    const actor = await getMarketActor(request);
    const owner = actor.user?.id ?? "local";
    const state = params.get("state");
    const officeSession = webOrigin(request) === officeHostOrigin ? readSession(request, owner, officeFlowCookie) : undefined;
    officeFlow = !!state && officeSession?.state === state;
    const session = officeFlow ? officeSession : readSession(request, owner);
    const code = params.get("code");
    if (session && state && consumeState(session, state)) {
      outcome = "cancelled";
      if (code && !params.has("error")) {
        const provider = oauthProvider(session);
        const result = await auth(provider, { serverUrl: endpoint, authorizationCode: code, fetchFn: timedFetch });
        await provider.invalidateCredentials?.("verifier");
        outcome = result === "AUTHORIZED" ? "ok" : "failed";
        if (officeFlow && outcome === "ok") officeCode = issueOfficeCode(session);
      }
      if (officeFlow && !officeCode) forgetSession(session);
    }
  } catch { outcome = "failed"; }
  if (officeFlow) {
    const message = officeCode ? `<h1>办公室电脑授权码</h1><p><strong>${officeCode}</strong></p><p>请在需要连接的办公室电脑上输入此码。10 分钟内有效，只能使用一次。</p>` :
      "<h1>本次设备授权未完成</h1><p>可以返回工作台重新授权。</p>";
    const result = new NextResponse(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>办公室电脑授权</title><main style="max-width:36rem;margin:12vh auto;padding:1rem;font:18px/1.6 system-ui"><section>${message}</section><a href="/chuhaijiang">返回主机工作台</a></main></html>`, {
      headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"private, no-store", "Referrer-Policy":"no-referrer", "Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" },
    });
    result.cookies.set(officeFlowCookie, "", { path: "/callback", maxAge: 0 });
    return result;
  }
  return new NextResponse(null, { status: 303, headers: {
    Location: "/?view=chuhaijiang&workspace=1&chj_auth=" + outcome,
    "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
  } });
}
