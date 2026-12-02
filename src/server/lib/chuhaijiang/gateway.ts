import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport, StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { toolNames } from "@/lib/chuhaijiang/tools";
import { endpoint, oauthProvider } from "./session";

export const timedFetch: typeof fetch = (input, init) => fetch(input, {
  ...init, cache: "no-store", signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
});

export async function withGateway<T>(session: Parameters<typeof oauthProvider>[0], operation: (client: Client) => Promise<T>) {
  const client = new Client({ name: "jingzuo-workbench", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(endpoint, { authProvider: oauthProvider(session), fetch: timedFetch });
  try {
    await client.connect(transport);
    return await operation(client);
  } catch (error) {
    if (error instanceof VisualFlowError) throw error;
    if (error instanceof UnauthorizedError || (error instanceof StreamableHTTPError && error.code === 401) || !session.tokens)
      throw new VisualFlowError("UPSTREAM_AUTH_ERROR", "出海匠授权已过期，请重新连接。", 401);
    throw new VisualFlowError("MCP_CONNECTION_FAILED", "出海匠暂时未能返回结果，请检查网络。提交类任务请先检查记录再重试。", 502);
  } finally {
    if (transport.sessionId) await transport.terminateSession().catch(() => undefined);
    await client.close().catch(() => undefined);
  }
}

function decodeText(text: string) {
  try { return JSON.parse(text); } catch { return text; }
}

export async function callGateway(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 60_000 });
  const structured = result.structuredContent;
  // Chuhaijiang wraps JSON text in { result: "..." } on its OAuth endpoint.
  const wrappedText = typeof structured === "object" && structured !== null &&
    "result" in structured && Object.keys(structured).length === 1 ? structured.result : undefined;
  let data;
  if (typeof wrappedText === "string") {
    data = decodeText(wrappedText);
  } else if (structured != null) {
    data = structured;
  } else {
    const blocks = Array.isArray(result.content) ? result.content : [];
    const values = blocks.map(block => block.type === "text" ? decodeText(block.text) : block);
    data = values.length === 1 ? values[0] : values;
  }
  if (result.isError) {
    const message = typeof data === "string" ? data : data?.user_guidance ?? data?.error?.message ?? data?.message ?? JSON.stringify(data);
    throw new VisualFlowError("MCP_TOOL_FAILED", String(message).slice(0, 1500), 422);
  }
  return data;
}

export async function connectionInfo(client: Client) {
  const account = await callGateway(client, "account_info", {});
  if (!account || !["member_connector", "commercial"].includes(account.channel)) {
    throw new VisualFlowError("MCP_CONNECTION_FAILED", "账户接口未返回可识别的授权通道。", 502);
  }
  const tools = [];
  let cursor: string | undefined;
  do {
    const page = await client.listTools({ cursor });
    for (const tool of page.tools) {
      if (toolNames.has(tool.name) && (tool.name !== "amazon" || account.channel === "commercial")) {
        tools.push({ name: tool.name, schema: tool.inputSchema });
      }
    }
    cursor = page.nextCursor;
  } while (cursor);
  return { connected: true, account: { channel: account.channel, data: account.data }, tools };
}
