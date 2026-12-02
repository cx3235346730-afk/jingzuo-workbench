import { apiErrorResponse } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getMarketActor } from "@/lib/market/auth";
import { callTool } from "@/lib/xprpc/client";
import { isXprpcToolName } from "@/lib/xprpc/schemas";
import { VisualFlowError } from "@/lib/visualflow/api-error";

export const runtime = "nodejs";

type LegacyRequest = {
  method?: string;
  params?: { name?: string; arguments?: unknown };
};

export async function POST(request: Request) {
  try {
    guardRequest(request, "market:legacy-mcp", 20);
    const actor = await getMarketActor(request);
    const body = await request.json() as LegacyRequest;
    if (body.method !== "tools/call" || !body.params?.name) {
      throw new VisualFlowError("VALIDATION_ERROR", "不支持的市场数据请求", 400, false);
    }
    if (!isXprpcToolName(body.params.name)) {
      throw new VisualFlowError("FORBIDDEN", "该市场数据工具未获授权", 403, false);
    }
    const result = await callTool(body.params.name, body.params.arguments ?? {}, {
      actorId: actor.id,
    });
    return Response.json({
      ok: true,
      status: 200,
      data: result.data,
      requestId: result.requestId,
      cached: result.cached,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
