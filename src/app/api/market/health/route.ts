import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getMarketActor, requireMarketAdmin } from "@/lib/market/auth";
import { getMarketHealth } from "@/lib/market/service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    guardRequest(request, "market:health", 10);
    const url = new URL(request.url);
    const test = url.searchParams.get("test") === "1";
    const actor = test ? await requireMarketAdmin(request) : await getMarketActor(request);
    return apiSuccess(await getMarketHealth(actor, test));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
