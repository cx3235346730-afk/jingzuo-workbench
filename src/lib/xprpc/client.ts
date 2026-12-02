import { randomUUID } from "node:crypto";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { sanitizeForLog } from "@/lib/visualflow/security";
import { createXprpcCacheKey, readXprpcCache, writeXprpcCache } from "./cache";
import { assertXprpcCallBudget } from "./limits";
import {
  parseXprpcToolArguments,
  type XprpcToolName,
} from "./schemas";

type JsonRpcError = { code?: number; message?: string; data?: unknown };
type JsonRpcResponse = {
  id?: string | number;
  result?: unknown;
  error?: JsonRpcError;
  request_id?: string;
  requestId?: string;
};

export type XprpcCallContext = {
  actorId: string;
  bypassCache?: boolean;
};

export type XprpcResult<T = unknown> = {
  data: T;
  requestId: string | null;
  cached: boolean;
  durationMs: number;
  toolName?: XprpcToolName;
};

const cacheTtlByTool: Record<XprpcToolName, number> = {
  itemSearch: 180_000,
  itemInfo: 600_000,
  catalogInfo: 600_000,
  itemHistory: 600_000,
  keywordReverse: 600_000,
  keywordMonthSearch: 900_000,
  keywordDateSearch: 900_000,
  reviewSearch: 300_000,
  categorySearch: 900_000,
  categorySmallSearch: 900_000,
  trendStatistical: 900_000,
  trendSoldHis: 900_000,
  trendPrice: 900_000,
  trendNewItems: 900_000,
  trendBrandTopBrand: 900_000,
  trendBrandTopItem: 900_000,
  trendBrandTopSeller: 900_000,
  sellerSearch: 300_000,
  rateInfo: 60_000,
  myUsage: 20_000,
};

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function parseEventStream(text: string): unknown {
  const payloads = text
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter((line) => line && line !== "[DONE]");
  if (!payloads.length) return null;
  return JSON.parse(payloads.at(-1) ?? "null");
}

function parseResponseBody(text: string, contentType: string) {
  try {
    return JSON.parse(text) as JsonRpcResponse;
  } catch {
    if (contentType.includes("text/event-stream")) {
      try {
        return parseEventStream(text) as JsonRpcResponse;
      } catch {
        // Converted into a safe upstream error below.
      }
    }
    throw new VisualFlowError(
      "UPSTREAM_UNAVAILABLE",
      "市场数据服务返回了无法解析的内容",
      502,
      true,
    );
  }
}

function findRequestId(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const object = value as Record<string, unknown>;
  for (const key of ["request_id", "requestId", "trace_id", "traceId"]) {
    if (typeof object[key] === "string") return object[key];
  }
  for (const child of Object.values(object).slice(0, 20)) {
    const found = findRequestId(child);
    if (found) return found;
  }
  return null;
}

function mapUpstreamError(status: number, error?: JsonRpcError) {
  const message = String(error?.message ?? "").toLowerCase();
  if (status === 401 || /invalid.*key|unauthoriz|authentication/.test(message)) {
    return new VisualFlowError(
      "UPSTREAM_AUTH_ERROR",
      "市场数据服务密钥无效或已过期，请管理员检查服务器配置",
      502,
      false,
    );
  }
  if (status === 403 || /permission|forbidden|not enabled/.test(message)) {
    return new VisualFlowError(
      "UPSTREAM_PERMISSION_DENIED",
      "当前套餐不支持该站点或数据能力",
      403,
      false,
    );
  }
  if (status === 429 || /quota|exhausted|resource.*exhausted|额度/.test(message)) {
    return new VisualFlowError(
      "UPSTREAM_QUOTA_EXHAUSTED",
      "市场数据套餐额度已用完，请管理员查看套餐用量",
      429,
      false,
    );
  }
  if (status === 400 || /invalid argument|missing|required|参数/.test(message)) {
    return new VisualFlowError(
      "VALIDATION_ERROR",
      "市场数据查询参数不正确",
      400,
      false,
    );
  }
  return new VisualFlowError(
    "UPSTREAM_UNAVAILABLE",
    "市场数据源暂时不可用，请稍后重试",
    status >= 500 ? 502 : 500,
    true,
  );
}

function logCall(event: string, data: Record<string, unknown>) {
  console.info(JSON.stringify(sanitizeForLog({
    scope: "xprpc",
    event,
    at: new Date().toISOString(),
    ...data,
  })));
}

async function executeJsonRpc(
  method: "tools/list" | "tools/call",
  params: Record<string, unknown>,
  context: XprpcCallContext,
) {
  const config = getVisualFlowConfig();
  if (!config.mcpUrl || !config.mcpApiKey) {
    throw new VisualFlowError("MCP_NOT_CONFIGURED", "市场数据服务尚未配置", 503, false);
  }
  const endpoint = new URL(config.mcpUrl);
  if (endpoint.protocol !== "https:") {
    throw new VisualFlowError("MCP_NOT_CONFIGURED", "市场数据服务地址必须使用 HTTPS", 500, false);
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assertXprpcCallBudget(context.actorId);
    const startedAt = Date.now();
    const rpcId = randomUUID();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.mcpRequestTimeoutMs);
      let response: Response;
      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "X-API-Key": config.mcpApiKey,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params }),
          signal: controller.signal,
          cache: "no-store",
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const text = await response.text();
      const payload = parseResponseBody(text, response.headers.get("content-type") ?? "");
      const requestId =
        response.headers.get("x-request-id") ||
        payload.request_id ||
        payload.requestId ||
        findRequestId(payload.result);

      if (!response.ok || payload.error) {
        const mapped = mapUpstreamError(response.status, payload.error);
        logCall("error", {
          method,
          attempt: attempt + 1,
          status: response.status,
          requestId,
          durationMs: Date.now() - startedAt,
          code: mapped.code,
        });
        if (!mapped.retryable || attempt === 2) throw mapped;
        lastError = mapped;
        await sleep(attempt === 0 ? 300 : 800);
        continue;
      }

      logCall("success", {
        method,
        attempt: attempt + 1,
        requestId,
        durationMs: Date.now() - startedAt,
      });
      return {
        data: payload.result,
        requestId: requestId ?? String(payload.id ?? rpcId),
        cached: false,
        durationMs: Date.now() - startedAt,
      };
    } catch (error) {
      if (error instanceof VisualFlowError && !error.retryable) throw error;
      const mapped = error instanceof VisualFlowError
        ? error
        : error instanceof DOMException && error.name === "AbortError"
          ? new VisualFlowError(
              "UPSTREAM_TIMEOUT",
              "市场数据服务响应超时，请稍后重试",
              504,
              true,
            )
          : new VisualFlowError(
              "UPSTREAM_UNAVAILABLE",
              "市场数据源暂时不可用，请稍后重试",
              502,
              true,
            );
      lastError = mapped;
      if (attempt === 2) throw mapped;
      await sleep(attempt === 0 ? 300 : 800);
    }
  }
  throw lastError;
}

export async function listTools(context: XprpcCallContext): Promise<XprpcResult> {
  const key = createXprpcCacheKey("tools:list", {});
  if (!context.bypassCache) {
    const cached = readXprpcCache<XprpcResult>(key);
    if (cached) return { ...cached, cached: true, durationMs: 0 };
  }
  const result = await executeJsonRpc("tools/list", {}, context);
  writeXprpcCache(key, result, 300_000);
  return result;
}

export async function callTool<T = unknown>(
  toolName: XprpcToolName,
  argumentsInput: unknown,
  context: XprpcCallContext,
): Promise<XprpcResult<T>> {
  const validatedArguments = parseXprpcToolArguments(toolName, argumentsInput);
  const key = createXprpcCacheKey(`tool:${toolName}`, validatedArguments);
  if (!context.bypassCache) {
    const cached = readXprpcCache<XprpcResult<T>>(key);
    if (cached) return { ...cached, cached: true, durationMs: 0, toolName };
  }
  const result = await executeJsonRpc(
    "tools/call",
    { name: toolName, arguments: validatedArguments },
    context,
  );
  const typed = { ...result, data: result.data as T, toolName };
  writeXprpcCache(key, typed, cacheTtlByTool[toolName]);
  return typed;
}
