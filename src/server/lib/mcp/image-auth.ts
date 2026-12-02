import { timingSafeEqual } from "node:crypto";

export type ImageMcpAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; code: "UNAUTHORIZED" | "NOT_CONFIGURED"; message: string };

function isLoopbackHostname(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

function extractPresentedKey(request: Request) {
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice(7).trim();
  }
  return request.headers.get("x-api-key")?.trim() ?? "";
}

function keysMatch(expected: string, presented: string) {
  const expectedBytes = Buffer.from(expected);
  const presentedBytes = Buffer.from(presented);
  return expectedBytes.length === presentedBytes.length && timingSafeEqual(expectedBytes, presentedBytes);
}

export function checkImageMcpAuth(
  request: Request,
  options: { configuredKey?: string; nodeEnv?: string } = {},
): ImageMcpAuthResult {
  const configuredKey = (options.configuredKey ?? process.env.IMAGE_MCP_API_KEY ?? "").trim();
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;

  if (!configuredKey) {
    const hostname = new URL(request.url).hostname;
    if (nodeEnv !== "production" && isLoopbackHostname(hostname)) {
      return { ok: true };
    }
    return {
      ok: false,
      status: 503,
      code: "NOT_CONFIGURED",
      message: "IMAGE_MCP_API_KEY is required outside local development.",
    };
  }

  const presentedKey = extractPresentedKey(request);
  if (presentedKey && keysMatch(configuredKey, presentedKey)) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 401,
    code: "UNAUTHORIZED",
    message: "A valid MCP bearer token is required.",
  };
}
