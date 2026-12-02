import { designBriefSchema } from "@/lib/market/schemas";
import {
  analyzeMarketCategory,
  analyzeMarketKeyword,
  analyzeMarketProduct,
  searchMarketProducts,
} from "@/lib/market/service";
import { runMarketPost } from "@/lib/market/route";
import { generateMarketDesignBrief } from "@/lib/ai/market-design-brief";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return runMarketPost({
    request,
    scope: "market:design-brief",
    queryType: "design-brief",
    schema: designBriefSchema,
    subject: (input) => input.itemId || input.keyword || input.categoryId || "",
    siteId: (input) => input.siteId,
    handler: async (actor, input) => {
      const currentMonth = new Date().toISOString().slice(0, 7);
      const marketData = input.itemId
        ? await analyzeMarketProduct(actor, { siteId: input.siteId, itemId: input.itemId })
        : input.categoryId
          ? await analyzeMarketCategory(actor, {
              siteId: input.siteId,
              categoryId: input.categoryId,
              timeRange: "90d",
            })
          : {
              search: await searchMarketProducts(actor, {
                siteId: input.siteId,
                keyword: input.keyword || "",
                activeOnly: true,
                sortField: "sales30d",
                page: 1,
                pageSize: 10,
              }),
              keyword: await analyzeMarketKeyword(actor, {
                siteId: input.siteId,
                keyword: input.keyword || "",
                mode: "month",
                month: currentMonth,
              }),
            };
      const sources = "sources" in marketData
        ? marketData.sources
        : [marketData.search.source, ...marketData.keyword.sources];
      return generateMarketDesignBrief({ input, marketData, sources });
    },
  });
}
