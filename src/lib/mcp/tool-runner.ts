import type { MCPClient } from "@ai-sdk/mcp";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { summarizePayload } from "@/lib/visualflow/security";
import type { ProjectInput, ToolDefinition } from "@/lib/visualflow/schemas";
import type { ToolCapability } from "./tool-discovery";

type ToolContext = {
  input: ProjectInput;
  itemId?: string;
  categoryId?: string;
  limit?: number;
};

function schemaProperties(tool: ToolDefinition) {
  const properties = tool.inputSchema.properties;
  return properties && typeof properties === "object" && !Array.isArray(properties)
    ? properties as Record<string, Record<string, unknown>>
    : {};
}

function valueForField(name: string, schema: Record<string, unknown>, context: ToolContext): unknown {
  const normalized = name.toLowerCase().replace(/[_-]/g, "");
  const keywords = context.input.searchKeywords.join(" ");
  if (/^(site|siteid|marketplace|marketplaceid|country|countryid)$/.test(normalized)) return context.input.siteId;
  if (/^(query|q|keyword|keywords|search|searchterm|term|text)$/.test(normalized)) return keywords;
  if (/category/.test(normalized) && /id/.test(normalized)) return context.categoryId || context.input.categoryKeywords;
  if (/category|categoria/.test(normalized)) return context.input.categoryKeywords || context.input.productFacts.category;
  if (/itemid|productid|listingid|mlmid/.test(normalized)) return context.itemId || context.input.productId;
  if (/^(limit|size|pagesize|count|top)$/.test(normalized)) return context.limit ?? 20;
  if (/^(offset|page)$/.test(normalized)) return normalized === "page" ? 1 : 0;
  if (/language|locale/.test(normalized)) return context.input.outputLanguage;
  if (/market|country/.test(normalized)) return context.input.targetMarket;
  if (/title|productname/.test(normalized)) return context.input.productName;

  const enumValues = Array.isArray(schema.enum) ? schema.enum : [];
  if (enumValues.length) return enumValues[0];
  if (schema.type === "boolean") return true;
  if (schema.type === "number" || schema.type === "integer") return 0;
  return undefined;
}

export function buildToolArguments(tool: ToolDefinition, context: ToolContext) {
  const properties = schemaProperties(tool);
  const required = Array.isArray(tool.inputSchema.required) ? tool.inputSchema.required.filter((item): item is string => typeof item === "string") : [];
  const args: Record<string, unknown> = {};

  for (const [name, schema] of Object.entries(properties)) {
    const value = valueForField(name, schema, context);
    if (value !== undefined && value !== "") args[name] = value;
  }

  for (const name of required) {
    if (args[name] !== undefined) continue;
    const schema = properties[name] ?? {};
    const fallback = valueForField(name, schema, context);
    if (fallback !== undefined) args[name] = fallback;
  }

  return args;
}

export async function runMcpTool(args: {
  client: MCPClient;
  tool: ToolDefinition;
  capability: ToolCapability;
  context: ToolContext;
}) {
  const config = getVisualFlowConfig();
  const input = buildToolArguments(args.tool, args.context);
  const startedAt = Date.now();

  try {
    const result = await args.client.callTool({
      name: args.tool.name,
      arguments: input,
      options: {
        signal: AbortSignal.timeout(config.mcpRequestTimeoutMs),
        timeout: config.mcpRequestTimeoutMs,
        maxTotalTimeout: config.mcpRequestTimeoutMs,
      },
    });

    return {
      toolName: args.tool.name,
      capability: args.capability,
      inputSummary: summarizePayload(input) as Record<string, unknown>,
      outputSummary: summarizePayload(result) as Record<string, unknown>,
      rawResult: result,
      status: "completed" as const,
      durationMs: Date.now() - startedAt,
    };
  } catch {
    throw new VisualFlowError("MCP_TOOL_FAILED", `市场数据能力“${args.capability}”调用失败`, 502, true);
  }
}

