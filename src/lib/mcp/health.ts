import { performance } from "node:perf_hooks";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { withBlueWhaleMcpClient } from "./client";
import { discoverMcpTools, mapAvailableCapabilities } from "./tool-discovery";

export async function checkMcpHealth() {
  const config = getVisualFlowConfig();
  if (!config.mcpConfigured) {
    return {
      connected: false,
      configured: false,
      checkedAt: new Date().toISOString(),
      latencyMs: null,
      toolCount: 0,
      tools: [],
      capabilities: [],
      message: "请在服务端配置 XPRPC_MCP_URL 和 XPRPC_API_KEY",
    };
  }

  const started = performance.now();
  try {
    return await withBlueWhaleMcpClient(async (client) => {
      const tools = await discoverMcpTools(client);
      return {
        connected: true,
        configured: true,
        checkedAt: new Date().toISOString(),
        latencyMs: Math.round(performance.now() - started),
        toolCount: tools.length,
        tools,
        capabilities: mapAvailableCapabilities(tools).map(({ capability, tool }) => ({ capability, toolName: tool?.name ?? null })),
        message: tools.length ? "市场数据服务可用" : "连接成功，但未发现可用工具",
      };
    });
  } catch {
    return {
      connected: false,
      configured: true,
      checkedAt: new Date().toISOString(),
      latencyMs: Math.round(performance.now() - started),
      toolCount: 0,
      tools: [],
      capabilities: [],
      message: "无法连接市场数据服务，请检查服务端配置或稍后重试",
    };
  }
}

