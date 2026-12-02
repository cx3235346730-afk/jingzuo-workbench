import { z } from "zod";
import { getMarketActor } from "@/lib/market/auth";
import { callTool } from "@/lib/xprpc/client";
import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { itemIdFromUrl, validProductUrl } from "@/lib/visualflow/market-analysis";
import {
  buildMercadoLibreTranslateUrl,
  extractGalleryImagesFromHtml,
  extractProductGalleryImages,
  extractReportedImageCount,
  mergeProductGalleryImages,
} from "@/lib/workflow/product-gallery";

export const runtime = "nodejs";

const requestSchema = z.object({
  url: z.string().url("请输入有效的商品链接").max(2048),
});

const marketplaceSites = [
  { pattern: /mercadolibre\.com\.mx$/i, siteId: "MLM", host: "www.mercadolibre.com.mx", language: "es" },
  { pattern: /mercadolivre\.com\.br$/i, siteId: "MLB", host: "www.mercadolivre.com.br", language: "pt" },
  { pattern: /mercadolibre\.com\.ar$/i, siteId: "MLA", host: "www.mercadolibre.com.ar", language: "es" },
  { pattern: /mercadolibre\.cl$/i, siteId: "MLC", host: "www.mercadolibre.cl", language: "es" },
  { pattern: /mercadolibre\.com\.co$/i, siteId: "MCO", host: "www.mercadolibre.com.co", language: "es" },
] as const;

function marketplaceIdentity(rawUrl: string) {
  const safeUrl = validProductUrl(rawUrl);
  if (!safeUrl) {
    throw new VisualFlowError("VALIDATION_ERROR", "请输入包含商品编号的美客多商品链接", 400, false);
  }
  const url = new URL(safeUrl);
  const marketplace = marketplaceSites.find(({ pattern }) => pattern.test(url.hostname));
  if (!marketplace) {
    throw new VisualFlowError("VALIDATION_ERROR", "暂不支持该美客多站点", 400, false);
  }
  const siteId = marketplace.siteId;
  const itemId = itemIdFromUrl(safeUrl, siteId);
  if (!itemId) {
    throw new VisualFlowError("VALIDATION_ERROR", "商品链接中缺少有效的商品编号", 400, false);
  }
  const resourceType: "catalog" | "item" = /\/p\/ML[ABCM]\d+/i.test(url.pathname)
    ? "catalog"
    : "item";
  return { itemId, marketplace, resourceType, siteId, url };
}

function isAllowedMarketplaceUrl(url: URL) {
  return marketplaceSites.some(({ pattern }) => pattern.test(url.hostname));
}

async function fetchWithTimeout(url: URL, init: RequestInit, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchOfficialResource(resourceId: string, resourceType: "catalog" | "item") {
  const endpoint = new URL(
    `https://api.mercadolibre.com/${resourceType === "catalog" ? "products" : "items"}/${encodeURIComponent(resourceId)}`,
  );
  if (resourceType === "item") endpoint.searchParams.set("include_attributes", "all");
  const token = process.env.MERCADOLIBRE_ACCESS_TOKEN?.trim();
  const response = await fetchWithTimeout(endpoint, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) return null;
  return response.json() as Promise<unknown>;
}

async function fetchMarketplaceHtml(initialUrl: URL) {
  const headerVariants: HeadersInit[] = [
    {
      Accept: "text/html",
      "Accept-Language": "es-MX,es;q=0.9",
      "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    },
    {
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "es-MX,es;q=0.9",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    },
  ];

  let bestHtml = "";
  let bestCount = 0;

  for (const headers of headerVariants) {
    let currentUrl = initialUrl;
    for (let redirect = 0; redirect < 3; redirect += 1) {
      const response = await fetchWithTimeout(currentUrl, {
        cache: "no-store",
        redirect: "manual",
        headers,
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) break;
        const nextUrl = new URL(location, currentUrl);
        if (!isAllowedMarketplaceUrl(nextUrl)) break;
        currentUrl = nextUrl;
        continue;
      }
      if (!response.ok) break;
      const html = await response.text();
      if (html.length > 3_000_000) break;
      const imageCount = extractGalleryImagesFromHtml(html, 80).length;
      if (imageCount > bestCount) {
        bestHtml = html;
        bestCount = imageCount;
      } else if (!bestHtml && (html.includes("ui-pdp-gallery") || html.includes("D_NQ_NP_2X"))) {
        bestHtml = html;
      }
      break;
    }
  }
  return bestHtml;
}

async function fetchTranslatedMarketplaceHtml(
  sourceUrl: URL,
  marketplace: (typeof marketplaceSites)[number],
) {
  const translatedUrl = buildMercadoLibreTranslateUrl(sourceUrl, marketplace.language);

  const response = await fetchWithTimeout(
    translatedUrl,
    {
      cache: "no-store",
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
      },
    },
    20_000,
  );
  if (!response.ok) return "";
  const html = await response.text();
  return html.length <= 3_000_000 ? html : html.slice(0, 3_000_000);
}

export async function POST(request: Request) {
  try {
    guardRequest(request, "workflow:product-gallery", 12);
    const actor = await getMarketActor(request);
    const body = await parseJson(request, requestSchema);
    const { itemId, marketplace, resourceType, siteId, url } = marketplaceIdentity(body.url);

    const [marketResult, officialResult, translatedHtmlResult, htmlResult] = await Promise.allSettled([
      resourceType === "catalog"
        ? callTool("catalogInfo", { siteId, productId: itemId }, { actorId: actor.id })
        : callTool("itemInfo", { siteId, itemId }, { actorId: actor.id }),
      fetchOfficialResource(itemId, resourceType),
      fetchTranslatedMarketplaceHtml(url, marketplace),
      fetchMarketplaceHtml(url),
    ]);

    const marketData = marketResult.status === "fulfilled" ? marketResult.value.data : null;
    const officialData = officialResult.status === "fulfilled" ? officialResult.value : null;
    const translatedHtml =
      translatedHtmlResult.status === "fulfilled" ? translatedHtmlResult.value : "";
    const html = htmlResult.status === "fulfilled" ? htmlResult.value : "";
    const translatedImages = extractGalleryImagesFromHtml(translatedHtml, 60);
    const officialImages = extractProductGalleryImages(officialData, 60);
    const pageImages = extractGalleryImagesFromHtml(html, 60);
    const marketImages = extractProductGalleryImages(marketData, 60);
    const images = mergeProductGalleryImages(
      [pageImages, translatedImages, officialImages, marketImages],
      60,
    );

    if (images.length === 0) {
      throw new VisualFlowError(
        "NO_DATA",
        "该商品没有返回可用的展示图，请检查链接或稍后重试",
        404,
        true,
      );
    }

    const reportedCount = extractReportedImageCount(marketData);
    const expectedCount = Math.max(
      translatedImages.length,
      officialImages.length,
      reportedCount ?? 0,
      images.length,
    );
    const complete = images.length >= expectedCount;
    const source =
      pageImages.length > 0
        ? "商品页面"
        : translatedImages.length > 0
          ? "商品高清画廊"
          : officialImages.length > 0
            ? "官方商品图库"
            : "市场数据";

    return apiSuccess({
      itemId,
      siteId,
      images,
      imageCount: images.length,
      expectedCount,
      complete,
      message: complete
        ? `已从${source}抓取 ${images.length} 张展示图`
        : `商品预计有 ${expectedCount} 张展示图，当前抓取到 ${images.length} 张`,
      requestId: marketResult.status === "fulfilled" ? marketResult.value.requestId : null,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
