import { z } from "zod";
import { VisualFlowError } from "./api-error";
import { assertRateLimit, getRequestIdentity } from "./rate-limit";

export async function parseJson<T>(request: Request, schema: z.ZodType<T>) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new VisualFlowError("VALIDATION_ERROR", "请求内容不是有效 JSON", 400, false);
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new VisualFlowError("VALIDATION_ERROR", result.error.issues[0]?.message ?? "请求参数不完整", 400, false);
  }
  return result.data;
}

export function guardRequest(request: Request, scope: string, limit = 30, windowMs = 60_000) {
  assertRateLimit(`${scope}:${getRequestIdentity(request)}`, limit, windowMs);
}
