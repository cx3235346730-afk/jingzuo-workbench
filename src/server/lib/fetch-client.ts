import { isTemporarilyUnavailable, getRawError } from "./errors";

export type ParsedBody = { raw: string; data: Record<string, unknown> | null };

export async function readResponseBody(response: Response): Promise<ParsedBody> {
  const text = await response.text();
  if (!text) return { raw: "", data: null };
  try {
    const parsed = JSON.parse(text) as unknown;
    return { raw: text, data: parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null };
  } catch {
    return { raw: text, data: null };
  }
}

/**
 * Fetch with one automatic retry on 5xx / "temporarily unavailable" gateway
 * responses. Non-retryable failures (4xx with a real error body) return
 * immediately so we never amplify a quota or auth failure into two calls.
 */
export async function fetchJsonWithRetry(
  url: string,
  init: RequestInit,
  { timeoutMs }: { timeoutMs: number },
): Promise<{ response: Response; responseBody: ParsedBody }> {
  let lastResponse: Response | null = null;
  let lastBody: ParsedBody | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...init,
        cache: "no-store",
        signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
      });
      const responseBody = await readResponseBody(response);
      lastResponse = response;
      lastBody = responseBody;

      const looksTransient = response.status >= 500 || isTemporarilyUnavailable(getRawError(responseBody.data ?? {}));
      if (response.ok || !looksTransient) {
        return { response, responseBody };
      }
    } catch (error) {
      lastError = error;
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      if (timedOut) throw error; // timeouts are not worth retrying within the same call
    }

    if (attempt < 1) await new Promise((resolve) => setTimeout(resolve, 900));
  }

  if (!lastResponse || !lastBody) {
    throw lastError instanceof Error ? lastError : new Error("上游模型暂时无法连接");
  }

  return { response: lastResponse, responseBody: lastBody };
}
