import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { guardRequest } from "@/lib/visualflow/http";
import { checkImageMcpAuth } from "@/server/lib/mcp/image-auth";
import { createImageMcpServer } from "@/server/lib/mcp/image-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "MCP-Protocol-Version, MCP-Session-Id",
};

function containsToolCall(payload: unknown) {
  const messages = Array.isArray(payload) ? payload : [payload];
  return messages.some(
    (message) => message && typeof message === "object" && "method" in message && message.method === "tools/call",
  );
}

function withCors(response: Response) {
  const headers = new Headers(response.headers);
  Object.entries(corsHeaders).forEach(([name, value]) => headers.set(name, value));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function handleMcpRequest(request: Request) {
  const auth = checkImageMcpAuth(request);
  if (!auth.ok) {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (auth.status === 401) headers.set("WWW-Authenticate", 'Bearer realm="image-mcp"');
    return withCors(
      new Response(JSON.stringify({ error: auth.code, message: auth.message }), {
        status: auth.status,
        headers,
      }),
    );
  }

  if (request.method === "POST") {
    const payload = await request.clone().json().catch(() => null);
    if (containsToolCall(payload)) {
      const limit = Math.max(1, Number.parseInt(process.env.IMAGE_MCP_CALLS_PER_MINUTE ?? "6", 10) || 6);
      guardRequest(request, "image:mcp", limit);
    }
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
    sessionIdGenerator: undefined,
  });
  const server = createImageMcpServer();
  await server.connect(transport);
  return withCors(await transport.handleRequest(request));
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}
