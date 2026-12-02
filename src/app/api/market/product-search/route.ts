import { productSearchSchema } from "@/lib/market/schemas";
import { searchMarketProducts } from "@/lib/market/service";
import { runMarketPost } from "@/lib/market/route";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return runMarketPost({
    request,
    scope: "market:product-search",
    queryType: "product-search",
    schema: productSearchSchema,
    subject: (input) => input.keyword,
    siteId: (input) => input.siteId,
    handler: searchMarketProducts,
  });
}
