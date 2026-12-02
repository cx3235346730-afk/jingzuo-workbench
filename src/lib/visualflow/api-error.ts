import { redactSensitiveText } from "./security";

export type ApiErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "SUPABASE_NOT_CONFIGURED"
  | "AI_NOT_CONFIGURED"
  | "MCP_NOT_CONFIGURED"
  | "MCP_CONNECTION_FAILED"
  | "MCP_TOOL_FAILED"
  | "UPSTREAM_AUTH_ERROR"
  | "UPSTREAM_PERMISSION_DENIED"
  | "UPSTREAM_QUOTA_EXHAUSTED"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "NO_DATA"
  | "FILTER_CONFLICT"
  | "WORKFLOW_FAILED"
  | "UPLOAD_INVALID"
  | "INTERNAL_ERROR";

export class VisualFlowError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;
  public readonly retryable: boolean;

  constructor(
    code: ApiErrorCode,
    message: string,
    status = 500,
    retryable = false,
  ) {
    super(message);
    this.name = "VisualFlowError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export function apiErrorResponse(error: unknown) {
  const safe = error instanceof VisualFlowError
    ? error
    : new VisualFlowError("INTERNAL_ERROR", "服务暂时不可用，请稍后重试", 500, true);

  return Response.json(
    {
      success: false,
      error: {
        code: safe.code,
        message: redactSensitiveText(safe.message),
        retryable: safe.retryable,
      },
    },
    { status: safe.status },
  );
}

export function apiSuccess<T>(data: T, init?: ResponseInit) {
  return Response.json({ success: true, data }, init);
}
