import { productAnalysisSchema } from "@/lib/market/schemas";
import { analyzeMarketProduct } from "@/lib/market/service";
import { runMarketPost } from "@/lib/market/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return runMarketPost({
    request,
    scope: "market:product-analysis",
    queryType: "product-analysis",
    schema: productAnalysisSchema,
    subject: (input) => input.itemId,
    siteId: (input) => input.siteId,
    handler: analyzeMarketProduct,
  });
}
