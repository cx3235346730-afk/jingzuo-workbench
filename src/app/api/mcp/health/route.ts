import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { checkMcpHealth } from "@/lib/mcp/health";
import { getCurrentUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    guardRequest(request, "mcp:health", 12);
    const auth = await getCurrentUser();
    if (auth.configured && !auth.user) throw new VisualFlowError("UNAUTHORIZED", "请先登录", 401, false);
    return apiSuccess(await checkMcpHealth());
  } catch (error) {
    return apiErrorResponse(error);
  }
}
