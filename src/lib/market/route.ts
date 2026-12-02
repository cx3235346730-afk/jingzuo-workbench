import type { z } from "zod";
import { apiErrorResponse, apiSuccess, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest, parseJson } from "@/lib/visualflow/http";
import { getMarketActor, type MarketActor } from "./auth";
import { saveMarketQuery } from "@/server/lib/market/history";
import type { MarketSource } from "./normalizers";

export async function runMarketPost<TInput, TResult extends Record<string, unknown>>(args: {
  request: Request;
  scope: string;
  queryType: string;
  schema: z.ZodType<TInput>;
  subject: (input: TInput) => string;
  siteId: (input: TInput) => string;
  handler: (actor: MarketActor, input: TInput) => Promise<TResult>;
}) {
  const startedAt = new Date().toISOString();
  let actor: MarketActor | null = null;
  let input: TInput | null = null;
  try {
    guardRequest(args.request, args.scope, 20);
    actor = await getMarketActor(args.request);
    input = await parseJson(args.request, args.schema);
    const result = await args.handler(actor, input);
    const sources = Array.isArray(result.sources)
      ? result.sources as MarketSource[]
      : result.source && typeof result.source === "object"
        ? [result.source as MarketSource]
        : [];
    void saveMarketQuery(actor, {
      queryType: args.queryType,
      siteId: args.siteId(input),
      subject: args.subject(input),
      tools: sources.map((item) => item.tool),
      callCount: sources.length,
      status: "completed",
      startedAt,
      completedAt: new Date().toISOString(),
      requestIds: sources.map((item) => item.requestId).filter((value): value is string => Boolean(value)),
      cacheHits: sources.filter((item) => item.cached).length,
      query: input as unknown as Record<string, unknown>,
      resultSummary: {
        sourceCount: sources.length,
        keys: Object.keys(result as Record<string, unknown>).filter((key) => key !== "sources"),
      },
    }).catch(() => undefined);
    return apiSuccess(result);
  } catch (error) {
    if (actor && input) {
      void saveMarketQuery(actor, {
        queryType: args.queryType,
        siteId: args.siteId(input),
        subject: args.subject(input),
        tools: [],
        callCount: 0,
        status: "failed",
        startedAt,
        completedAt: new Date().toISOString(),
        requestIds: [],
        cacheHits: 0,
        query: input as unknown as Record<string, unknown>,
        resultSummary: {
          errorCode: error instanceof VisualFlowError ? error.code : "INTERNAL_ERROR",
        },
      }).catch(() => undefined);
    }
    return apiErrorResponse(error);
  }
}
