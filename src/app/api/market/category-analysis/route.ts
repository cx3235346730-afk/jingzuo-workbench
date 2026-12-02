import { categoryAnalysisSchema } from "@/lib/market/schemas";
import { analyzeMarketCategory } from "@/lib/market/service";
import { runMarketPost } from "@/lib/market/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return runMarketPost({
    request,
    scope: "market:category-analysis",
    queryType: "category-analysis",
    schema: categoryAnalysisSchema,
    subject: (input) => input.categoryId,
    siteId: (input) => input.siteId,
    handler: analyzeMarketCategory,
  });
}
