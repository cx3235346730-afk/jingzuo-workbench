import { z } from "zod";
import {
  buildAmazonSellingPointAnalysisInstructions,
  buildVisualSellingPointAnalysisInstructions,
  VISUAL_WORKBENCH_PRODUCT_ANALYSIS_INSTRUCTIONS,
} from "@/lib/image/visual-workbench";
import { getMarketActor } from "@/lib/market/auth";
import {
  extractReviewInsights,
  flattenMarketText,
  normalizeSearchProducts,
} from "@/lib/market/normalizers";
import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { redactSensitiveText } from "@/lib/visualflow/security";
import type { SiteId } from "@/lib/visualflow/market-analysis";
import { callTool, type XprpcResult } from "@/lib/xprpc/client";
import { buildLocalVisualSkillFallback } from "@/server/lib/image/local-visual-analysis";
import { dispatchChat, MAX_REQUEST_BYTES } from "@/server/lib/providers";
import { ChatHttpError } from "@/server/lib/providers/openai";
import type { ChatWireMessage } from "@/server/lib/providers/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 240;

const imageReferenceSchema = z.string().max(8_000_000).refine(
  (value) => /^data:image\/(?:png|jpe?g|webp|avif);base64,/i.test(value) || /^\/(?:workspace-assets|generated-images|images)\//.test(value),
  "产品图片格式不受支持",
);

const requestSchema = z.object({
  productImages: z.array(imageReferenceSchema).min(1, "请至少上传 1 张产品图片").max(8),
  platform: z.string().trim().min(1).max(80),
  platformKey: z.string().trim().max(80).optional(),
  outputLanguage: z.string().trim().min(1).max(80),
  languageCode: z.string().trim().min(1).max(20),
  creativeRequirement: z.string().trim().max(3000).default(""),
});

const visualAnalysisItemSchema = z.string().trim().min(1).max(1000);

const visualAnalysisSchema = z.object({
  facts: z.array(visualAnalysisItemSchema).min(1).max(24),
  composition: z.array(visualAnalysisItemSchema).max(16),
  subject: z.array(visualAnalysisItemSchema).min(1).max(24),
  materials: z.array(visualAnalysisItemSchema).max(16),
  lighting: z.array(visualAnalysisItemSchema).max(16),
  colors: z.array(visualAnalysisItemSchema).max(16),
  visibleText: z.array(visualAnalysisItemSchema).max(24),
  brandElements: z.array(visualAnalysisItemSchema).max(16),
  mustPreserve: z.array(visualAnalysisItemSchema).min(1).max(24),
  uncertainties: z.array(visualAnalysisItemSchema).max(24),
});

const productIdentitySchema = z.object({
  productName: z.string().trim().min(1).max(300),
  categoryName: z.string().trim().min(1).max(300),
  categorySearchTerm: z.string().trim().min(1).max(300),
  broadCategorySearchTerm: z.string().trim().min(1).max(300).optional(),
  productSearchTerm: z.string().trim().min(1).max(500),
  visibleFacts: z.array(z.string().trim().min(1).max(1000)).min(1).max(24),
  uncertainFacts: z.array(z.string().trim().min(1).max(1000)).max(24).default([]),
  visualAnalysis: visualAnalysisSchema,
});

const sellingPointSchema = z.object({
  order: z.number().int().min(1).max(10),
  title: z.string().trim().min(1),
  mcpEvidence: z.string().trim().min(1),
});

const analysisSchema = z.object({
  sellingPoints: z.array(sellingPointSchema).length(10),
});

type ProductIdentity = z.infer<typeof productIdentitySchema>;

function extractJson(text: string) {
  const normalized = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = normalized.indexOf("{");
  const end = normalized.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("模型没有返回有效 JSON");
  return JSON.parse(normalized.slice(start, end + 1)) as unknown;
}

function summarizeResult(result: XprpcResult | null, maximum: number) {
  if (!result) return "市场数据服务暂不可用。";
  return flattenMarketText(result.data).slice(0, maximum);
}

async function optionalMarketTool<T>(toolName: string, operation: () => Promise<XprpcResult<T>>) {
  try {
    return await operation();
  } catch (error) {
    console.warn(JSON.stringify({
      scope: "main-image-market-analysis",
      event: "market-tool-fallback",
      toolName,
      code: error instanceof VisualFlowError ? error.code : "UPSTREAM_UNAVAILABLE",
    }));
    return null;
  }
}

function marketSiteForLanguage(languageCode: string) {
  return languageCode === "pt-BR" ? "MLB" as const : "MLM" as const;
}

function imageParts(images: string[]) {
  return images.map((url) => ({
    type: "image_url" as const,
    image_url: { url },
  }));
}

function mergeSearchProducts(...groups: Array<ReturnType<typeof normalizeSearchProducts>>) {
  const seen = new Set<string>();
  return groups.flat().filter((product) => {
    const key = product.itemId || product.url || product.title.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function identifyProduct(
  input: z.infer<typeof requestSchema>,
  siteId: "MLM" | "MLB",
  signal: AbortSignal,
): Promise<ProductIdentity> {
  const marketLanguage = siteId === "MLB" ? "巴西葡萄牙语" : "墨西哥西班牙语";
  const messages: ChatWireMessage[] = [
    {
      role: "system",
      content: [
        "你是跨境电商商品识别与检索词专家。",
        VISUAL_WORKBENCH_PRODUCT_ANALYSIS_INSTRUCTIONS,
        "只依据上传产品图片和用户明确提供的信息识别商品；看不清或无法确认的内容必须放入 uncertainFacts。",
        "不得虚构规格、材质、功能、配件、认证、品牌或性能数字。",
        `categorySearchTerm 和 productSearchTerm 必须使用${marketLanguage}，用于 Mercado Libre MCP 市场检索。`,
        `broadCategorySearchTerm 也必须使用${marketLanguage}，只保留 1-3 个代表上一级大品类的核心品类词；去掉品牌、颜色、材质、尺寸、款式、功能修饰和适用人群。例如具体产品词过窄时，应能用它检索到足量的大品类商品。`,
        "只返回 JSON，不要 Markdown。",
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: [
            `目标平台：${input.platform}`,
            `用户补充要求：${input.creativeRequirement || "未填写"}`,
            "请返回 productName、categoryName、categorySearchTerm、broadCategorySearchTerm、productSearchTerm、visibleFacts、uncertainFacts、visualAnalysis。",
            "visualAnalysis 必须包含 facts、composition、subject、materials、lighting、colors、visibleText、brandElements、mustPreserve、uncertainties 十个字符串数组；看不清的文字不要补全，无法确认的信息放入 uncertainties。",
          ].join("\n"),
        },
        ...imageParts(input.productImages),
      ],
    },
  ];

  const result = await dispatchChat(messages, signal, 120_000, "low", 3000);
  let value: unknown;
  try {
    value = extractJson(result.text);
  } catch {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 未能可靠识别商品，请补充商品名称后重新分析", 502, true);
  }
  const parsed = productIdentitySchema.safeParse(value);
  if (!parsed.success) {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 未能可靠识别商品，请补充商品名称后重新分析", 502, true);
  }
  return parsed.data;
}

async function generateSellingPointAnalysis(args: {
  input: z.infer<typeof requestSchema>;
  identity: ProductIdentity;
  siteId: "MLM" | "MLB";
  categorySummary: string;
  broadCategorySearchTerm: string;
  exactProducts: ReturnType<typeof normalizeSearchProducts>;
  broadCategoryProducts: ReturnType<typeof normalizeSearchProducts>;
  products: ReturnType<typeof normalizeSearchProducts>;
  searchSummary: string;
  broadCategorySearchSummary: string;
  reviewInsights: ReturnType<typeof extractReviewInsights>;
  reviewSummary: string;
  keywordSummary: string;
  marketEvidenceAvailable: boolean;
  signal: AbortSignal;
}) {
  const evidencePayload = JSON.stringify({
    targetPlatform: args.input.platform,
    userRequirement: args.input.creativeRequirement || "未填写",
    currentProductFacts: args.identity,
    mcpMarketEvidence: {
      source: args.marketEvidenceAvailable ? `XPRPC · Mercado Libre ${args.siteId}` : "visual-design-workbench Skill profile",
      evidenceBoundary: args.marketEvidenceAvailable
        ? "MCP 数据来自同类市场样本，不是当前产品的规格证明。"
        : "市场数据暂不可用；只允许依据上传图片、用户明确要求与 AI 视觉分析，不得声称存在竞品或市场证据。",
      searchScopes: {
        exactProduct: {
          searchTerm: args.identity.productSearchTerm,
          products: args.exactProducts.slice(0, 10),
          rawSummary: args.searchSummary,
        },
        broadCategory: {
          searchTerm: args.broadCategorySearchTerm,
          categoryMatches: args.categorySummary,
          products: args.broadCategoryProducts.slice(0, 10),
          rawSummary: args.broadCategorySearchSummary,
        },
      },
      combinedTopProducts: args.products.slice(0, 10),
      reviewInsights: args.reviewInsights,
      reviewSamples: args.reviewSummary,
      trafficKeywords: args.keywordSummary,
    },
  });
  const messages: ChatWireMessage[] = [
    {
      role: "system",
      content: buildVisualSellingPointAnalysisInstructions(args.marketEvidenceAvailable),
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `请只分析 10 个产品卖点。证据如下：${evidencePayload}\n返回格式：{"sellingPoints":[{"order":1,"title":"卖点标题","mcpEvidence":"MCP 依据及为什么是卖点"}]}`,
        },
        ...imageParts(args.input.productImages.slice(0, 4)),
      ],
    },
  ];

  const result = await dispatchChat(messages, args.signal, 180_000, "low", 5000);
  let value: unknown;
  try {
    value = extractJson(result.text);
  } catch {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 返回的卖点分析不是有效 JSON，请重新分析", 502, true);
  }
  const parsed = analysisSchema.safeParse(value);
  if (!parsed.success || !parsed.data.sellingPoints.every((item, index) => item.order === index + 1)) {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 返回的 10 个卖点不完整，请重新分析", 502, true);
  }
  return parsed.data;
}

async function generateAmazonSellingPointAnalysis(args: {
  input: z.infer<typeof requestSchema>;
  identity: ProductIdentity;
  signal: AbortSignal;
}) {
  const evidencePayload = JSON.stringify({
    targetPlatform: "Amazon",
    userRequirement: args.input.creativeRequirement || "未填写",
    currentProductFacts: args.identity,
  });
  const messages: ChatWireMessage[] = [
    {
      role: "system",
      content: buildAmazonSellingPointAnalysisInstructions(),
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `请只分析 10 个产品卖点。证据如下：${evidencePayload}\n返回格式：{"sellingPoints":[{"order":1,"title":"卖点标题","mcpEvidence":"AI视觉与亚马逊展示依据及排序理由"}]}`,
        },
        ...imageParts(args.input.productImages.slice(0, 4)),
      ],
    },
  ];

  const result = await dispatchChat(messages, args.signal, 180_000, "low", 5000);
  let value: unknown;
  try {
    value = extractJson(result.text);
  } catch {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 返回的卖点分析不是有效 JSON，请重新分析", 502, true);
  }
  const parsed = analysisSchema.safeParse(value);
  if (!parsed.success || !parsed.data.sellingPoints.every((item, index) => item.order === index + 1)) {
    throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 返回的 10 个卖点不完整，请重新分析", 502, true);
  }
  return parsed.data;
}

export async function POST(request: Request) {
  let fallbackInput: z.infer<typeof requestSchema> | null = null;
  try {
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_REQUEST_BYTES) {
      throw new VisualFlowError("UPLOAD_INVALID", "产品图片总大小超过 24MB，请压缩后重试", 413, false);
    }
    guardRequest(request, "main-image:market-analysis", 8, 60_000);
    const actor = await getMarketActor(request);
    const inputResult = requestSchema.safeParse(await request.json());
    if (!inputResult.success) {
      throw new VisualFlowError("VALIDATION_ERROR", inputResult.error.issues[0]?.message ?? "请求参数不完整", 400, false);
    }
    const input = inputResult.data;
    fallbackInput = input;
    const siteId = marketSiteForLanguage(input.languageCode);
    const identity = await identifyProduct(input, siteId, request.signal);
    const broadCategorySearchTerm = identity.broadCategorySearchTerm || identity.categorySearchTerm;

    // Amazon 流程：无亚马逊市场数据源，走纯 AI 视觉分析 + 亚马逊展示逻辑排序，跳过全部 Mercado Libre MCP 调用。
    const isAmazonAnalysis = input.platformKey === "amazon" || /^amazon$/i.test(input.platform);
    if (isAmazonAnalysis) {
      const analysis = await generateAmazonSellingPointAnalysis({ input, identity, signal: request.signal });
      return apiSuccess({
        ...analysis,
        productVisualAnalysis: identity.visualAnalysis,
        marketSource: {
          provider: "AI 视觉分析（亚马逊展示逻辑）",
          benchmark: "仅基于上传图片与用户要求",
          toolsUsed: [],
          competitorCount: 0,
          reviewSampleCount: 0,
          generatedAt: new Date().toISOString(),
          degraded: false,
        },
      });
    }

    const [categoryResult, exactSearchResult, broadCategorySearchResult] = await Promise.all([
      optionalMarketTool("categorySmallSearch", () => callTool("categorySmallSearch", {
        siteId,
        searchText: broadCategorySearchTerm,
      }, { actorId: actor.id })),
      optionalMarketTool("itemSearch:exact-product", () => callTool("itemSearch", {
        siteId,
        title: identity.productSearchTerm.slice(0, 300),
        itemStatus: "active",
        pageNo: 1,
        pageSize: 20,
        sortKey: "sale30d",
        sortOrder: "desc",
      }, { actorId: actor.id })),
      optionalMarketTool("itemSearch:broad-category", () => callTool("itemSearch", {
        siteId,
        title: broadCategorySearchTerm.slice(0, 300),
        itemStatus: "active",
        pageNo: 1,
        pageSize: 20,
        sortKey: "sale30d",
        sortOrder: "desc",
      }, { actorId: actor.id })),
    ]);

    const exactProducts = normalizeSearchProducts(exactSearchResult?.data ?? null, siteId as SiteId).slice(0, 10);
    const broadCategoryProducts = normalizeSearchProducts(broadCategorySearchResult?.data ?? null, siteId as SiteId).slice(0, 10);
    const products = mergeSearchProducts(exactProducts.slice(0, 6), broadCategoryProducts.slice(0, 6)).slice(0, 10);

    const exactReferenceId = exactProducts.find((item) => item.itemId)?.itemId || products.find((item) => item.itemId)?.itemId || "";
    const broadCategoryReferenceId = broadCategoryProducts.find((item) => item.itemId && item.itemId !== exactReferenceId)?.itemId || "";
    const reviewRequests: Array<{ scope: "精准同类" | "大品类"; page: number; promise: Promise<XprpcResult | null> }> = [];
    if (exactReferenceId) {
      reviewRequests.push(
        { scope: "精准同类", page: 1, promise: optionalMarketTool("reviewSearch:exact:p1", () => callTool("reviewSearch", { itemId: exactReferenceId, page: 1 }, { actorId: actor.id })) },
        { scope: "精准同类", page: 2, promise: optionalMarketTool("reviewSearch:exact:p2", () => callTool("reviewSearch", { itemId: exactReferenceId, page: 2 }, { actorId: actor.id })) },
      );
    }
    if (broadCategoryReferenceId) {
      reviewRequests.push({ scope: "大品类", page: 1, promise: optionalMarketTool("reviewSearch:broad:p1", () => callTool("reviewSearch", { itemId: broadCategoryReferenceId, page: 1 }, { actorId: actor.id })) });
    }
    const keywordRequests: Array<{ scope: "精准同类" | "大品类"; promise: Promise<XprpcResult | null> }> = [];
    if (exactReferenceId) {
      keywordRequests.push({ scope: "精准同类", promise: optionalMarketTool("keywordReverse:exact", () => callTool("keywordReverse", { siteId, itemId: exactReferenceId }, { actorId: actor.id })) });
    }
    if (broadCategoryReferenceId) {
      keywordRequests.push({ scope: "大品类", promise: optionalMarketTool("keywordReverse:broad", () => callTool("keywordReverse", { siteId, itemId: broadCategoryReferenceId }, { actorId: actor.id })) });
    }
    const [reviewEntries, keywordEntries] = await Promise.all([
      Promise.all(reviewRequests.map(async (entry) => ({ ...entry, result: await entry.promise }))),
      Promise.all(keywordRequests.map(async (entry) => ({ ...entry, result: await entry.promise }))),
    ]);
    const reviewResults = reviewEntries.map((entry) => entry.result).filter((result): result is XprpcResult => Boolean(result));
    const reviewInsights = extractReviewInsights(reviewResults.map((result) => result.data));
    const reviewSummary = reviewEntries
      .filter((entry): entry is typeof entry & { result: XprpcResult } => Boolean(entry.result))
      .map((entry) => `[${entry.scope}评论 · 第 ${entry.page} 页]\n${summarizeResult(entry.result, 6000)}`)
      .join("\n\n")
      .slice(0, 18_000) || "市场评论服务暂不可用。";
    const availableKeywordEntries = keywordEntries.filter((entry): entry is typeof entry & { result: XprpcResult } => Boolean(entry.result));
    const keywordSummary = availableKeywordEntries.length
      ? availableKeywordEntries.map((entry) => `[${entry.scope}流量词]\n${summarizeResult(entry.result, 5000)}`).join("\n\n").slice(0, 10_000)
      : "市场流量词服务暂不可用。";
    const marketEvidenceAvailable = Boolean(categoryResult || exactSearchResult || broadCategorySearchResult || reviewResults.length || availableKeywordEntries.length);
    const analysis = await generateSellingPointAnalysis({
      input,
      identity,
      siteId,
      categorySummary: summarizeResult(categoryResult, 3500),
      broadCategorySearchTerm,
      exactProducts,
      broadCategoryProducts,
      products,
      searchSummary: summarizeResult(exactSearchResult, 4000),
      broadCategorySearchSummary: summarizeResult(broadCategorySearchResult, 4000),
      reviewInsights,
      reviewSummary,
      keywordSummary,
      marketEvidenceAvailable,
      signal: request.signal,
    });

    return apiSuccess({
      ...analysis,
      productVisualAnalysis: identity.visualAnalysis,
      marketSource: {
        provider: marketEvidenceAvailable ? "XPRPC + AI Skill profile" : "AI Skill profile",
        benchmark: marketEvidenceAvailable
          ? siteId === "MLB" ? "Mercado Libre 巴西站" : "Mercado Libre 墨西哥站"
          : "仅基于上传图片与用户要求",
        broadCategorySearchTerm,
        toolsUsed: [
          ...(categoryResult ? ["categorySmallSearch"] : []),
          ...(exactSearchResult ? ["itemSearch:exact-product"] : []),
          ...(broadCategorySearchResult ? ["itemSearch:broad-category"] : []),
          ...reviewEntries.filter((entry) => entry.result).map((entry) => `reviewSearch:${entry.scope}:p${entry.page}`),
          ...keywordEntries.filter((entry) => entry.result).map((entry) => `keywordReverse:${entry.scope}`),
        ],
        competitorCount: products.length,
        reviewSampleCount: reviewInsights.sampleCount,
        generatedAt: new Date().toISOString(),
        degraded: !marketEvidenceAvailable,
        notice: marketEvidenceAvailable ? "" : "市场数据暂不可用，已自动切换为 visual-design-workbench Skill profile 的纯 AI 视觉分析。",
      },
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return apiErrorResponse(new VisualFlowError("VALIDATION_ERROR", "请求内容不是有效 JSON", 400, false));
    }
    if (error instanceof ChatHttpError) {
      if (fallbackInput) {
        try {
          console.warn(JSON.stringify({
            scope: "main-image-market-analysis",
            event: "local-skill-fallback",
            upstreamStatus: error.status,
          }));
          return apiSuccess(await buildLocalVisualSkillFallback(fallbackInput.productImages, fallbackInput.creativeRequirement));
        } catch (fallbackError) {
          console.error(JSON.stringify({
            scope: "main-image-market-analysis",
            event: "local-skill-fallback-failed",
            message: fallbackError instanceof Error ? fallbackError.message : "unknown",
          }));
        }
      }
      const timedOut = /超时|timeout/i.test(error.message);
      return apiErrorResponse(new VisualFlowError(
        timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_UNAVAILABLE",
        redactSensitiveText(error.message),
        timedOut ? 504 : 502,
        true,
      ));
    }
    if (error instanceof VisualFlowError && error.code === "AI_NOT_CONFIGURED" && fallbackInput) {
      try {
        return apiSuccess(await buildLocalVisualSkillFallback(fallbackInput.productImages, fallbackInput.creativeRequirement));
      } catch {
        return apiErrorResponse(error);
      }
    }
    return apiErrorResponse(error);
  }
}
