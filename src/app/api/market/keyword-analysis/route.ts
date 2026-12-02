import { keywordAnalysisSchema } from "@/lib/market/schemas";
import { analyzeMarketKeyword } from "@/lib/market/service";
import { runMarketPost } from "@/lib/market/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return runMarketPost({
    request,
    scope: "market:keyword-analysis",
    queryType: "keyword-analysis",
    schema: keywordAnalysisSchema,
    subject: (input) => input.keyword,
    siteId: (input) => input.siteId,
    handler: analyzeMarketKeyword,
  });
}
