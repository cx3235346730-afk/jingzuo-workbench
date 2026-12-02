import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";

export async function createBlueWhaleMcpClient(): Promise<MCPClient> {
  const config = getVisualFlowConfig();
  if (!config.mcpUrl || !config.mcpApiKey) {
    throw new VisualFlowError("MCP_NOT_CONFIGURED", "市场数据 MCP 尚未配置", 503, false);
  }

  const clientPromise = createMCPClient({
    clientName: "visualflow-ai",
    version: "1.0.0",
    maxRetries: 1,
    transport: {
      type: "http",
      url: config.mcpUrl,
      headers: { "X-API-Key": config.mcpApiKey },
      redirect: "follow",
    },
    onUncaughtError: () => {
      // Deliberately omit upstream details to avoid leaking authentication data.
    },
  });

  const timeout = new Promise<never>((_, reject) => {
    const id = setTimeout(() => reject(new VisualFlowError("MCP_CONNECTION_FAILED", "市场数据服务连接超时", 504, true)), config.mcpRequestTimeoutMs);
    id.unref?.();
  });

  try {
    return await Promise.race([clientPromise, timeout]);
  } catch (error) {
    void clientPromise.then((client) => client.close()).catch(() => undefined);
    if (error instanceof VisualFlowError) throw error;
    throw new VisualFlowError("MCP_CONNECTION_FAILED", "无法连接市场数据服务", 502, true);
  }
}

export async function withBlueWhaleMcpClient<T>(operation: (client: MCPClient) => Promise<T>) {
  const client = await createBlueWhaleMcpClient();
  try {
    return await operation(client);
  } finally {
    await client.close().catch(() => undefined);
  }
}

