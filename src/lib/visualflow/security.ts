const sensitiveKeyPattern = /(api[-_]?key|authorization|token|secret|password|cookie)/i;
const secretValuePattern = /(sk[-_][a-z0-9_-]{8,}|bearer\s+[a-z0-9._~-]{8,}|x-api-key\s*[:=]\s*\S+)/gi;

export function redactSensitiveText(value: string) {
  return value.replace(secretValuePattern, "[REDACTED]").slice(0, 1000);
}

export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (typeof value === "string") return redactSensitiveText(value).slice(0, 500);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1));
  if (typeof value !== "object") return String(value ?? "");

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .slice(0, 40)
      .map(([key, item]) => [key, sensitiveKeyPattern.test(key) ? "[REDACTED]" : sanitizeForLog(item, depth + 1)]),
  );
}

export function summarizePayload(value: unknown) {
  const sanitized = sanitizeForLog(value);
  const encoded = JSON.stringify(sanitized);
  if (encoded.length <= 4000) return sanitized;
  return { summary: encoded.slice(0, 4000), truncated: true };
}
