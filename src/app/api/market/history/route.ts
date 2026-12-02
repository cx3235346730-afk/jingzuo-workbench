import { apiErrorResponse, apiSuccess } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getMarketActor } from "@/lib/market/auth";
import { historyQuerySchema } from "@/lib/market/schemas";
import { listMarketQueries } from "@/server/lib/market/history";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    guardRequest(request, "market:history", 30);
    const actor = await getMarketActor(request);
    const url = new URL(request.url);
    const input = historyQuerySchema.parse({
      page: url.searchParams.get("page") ?? 1,
      pageSize: url.searchParams.get("pageSize") ?? 20,
    });
    return apiSuccess(await listMarketQueries(actor, input.page, input.pageSize));
  } catch (error) {
    return apiErrorResponse(error);
  }
}
