import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path?: string[] }> };

async function proxy(request: NextRequest, context: Context) {
  const host = request.headers.get("host") ?? request.nextUrl.host;
  let hostname: string;
  try { hostname = new URL("http://" + host).hostname; } catch {
    return new Response("Not found", { status: 404 });
  }
  if (process.env.NODE_ENV !== "development" || !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    return new Response("Not found", { status: 404 });
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== `${request.nextUrl.protocol}//${host}`) {
    return Response.json({ error: "不接受跨站请求。" }, { status: 403 });
  }
  const { path: segments = [] } = await context.params;
  if (segments.some((segment) => !/^[a-zA-Z0-9._-]+$/.test(segment) || segment === "." || segment === "..")) {
    return new Response("Not found", { status: 404 });
  }
  const target = new URL("http://127.0.0.1:47831/" + segments.join("/"));
  target.search = request.nextUrl.search;
  const headers = new Headers();
  for (const key of ["content-type", "x-file-name"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  try {
    const mutation = request.method !== "GET" && request.method !== "HEAD";
    const declaredSize = Number(request.headers.get("content-length") ?? 0);
    if (declaredSize > 20 * 1024 * 1024) {
      return Response.json({ error: "图片不能超过 20 MB。" }, { status: 413 });
    }
    // Use a bounded stream instead of buffering uploads in the website process.
    let size = 0;
    const body = mutation && request.body
      ? request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          size += chunk.byteLength;
          if (size > 20 * 1024 * 1024) throw new Error("Upload exceeds 20 MiB.");
          controller.enqueue(chunk);
        },
      }))
      : undefined;
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
      ...(body ? { duplex: "half" as const } : {}),
    };
    const response = await fetch(target, options);
    const outputHeaders = new Headers();
    for (const key of ["content-type", "content-length", "content-disposition", "content-security-policy", "x-content-type-options"]) {
      const value = response.headers.get(key);
      if (value) outputHeaders.set(key, value);
    }
    outputHeaders.set("Cache-Control", "no-store");
    if (response.headers.get("content-type")?.startsWith("text/html")) {
      const html = await response.text();
      // Root-relative links are unnecessary: assets resolve inside this route.
      const prefixed = html.replace("<head>", '<head>\n  <base href="/upscale/">');
      outputHeaders.delete("content-length");
      outputHeaders.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'");
      return new Response(prefixed, { status: response.status, headers: outputHeaders });
    }
    return new Response(response.body, { status: response.status, headers: outputHeaders });
  } catch {
    return Response.json({ error: "本机放大服务未连接，请先运行 tools/upscayl-local/start.bat。" }, { status: 503 });
  }
}

export { proxy as GET, proxy as POST, proxy as DELETE };
