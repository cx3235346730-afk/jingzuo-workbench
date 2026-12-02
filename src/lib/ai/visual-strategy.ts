import { createOpenAI } from "@ai-sdk/openai";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { ecommerceVisualStrategistSystemPrompt } from "@/prompts/ecommerce-visual-strategist";
import { analysisReportSchema, type AnalysisReport, type ProjectInput } from "@/lib/visualflow/schemas";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { redactSensitiveText, summarizePayload } from "@/lib/visualflow/security";
export { validateFactIsolation } from "./fact-isolation";

export class ReportGenerationError extends Error {
  constructor(message: string, public readonly rawOutput: string) {
    super(message);
    this.name = "ReportGenerationError";
  }
}

type StrategyContext = {
  projectId: string;
  createdAt: string;
  input: ProjectInput;
  productFacts: AnalysisReport["productFacts"];
  mcp: AnalysisReport["mcp"];
  marketData: Record<string, unknown>;
};

function buildPrompt(context: StrategyContext, repairOutput?: string) {
  const base = {
    project: {
      id: context.projectId,
      name: context.input.name,
      productName: context.input.productName,
      platform: context.input.platform,
      siteId: context.input.siteId,
      language: context.input.outputLanguage,
      createdAt: context.createdAt,
      updatedAt: new Date().toISOString(),
    },
    productFacts: context.productFacts,
    designRequirements: context.input.design,
    forbiddenContent: context.input.forbidden,
    categoryKeywords: context.input.categoryKeywords,
    searchKeywords: context.input.searchKeywords,
    mcp: context.mcp,
    marketData: summarizePayload(context.marketData),
  };

  const repair = repairOutput
    ? `\n上一次输出未通过 Schema 校验。请修复后重新输出完整对象，不要解释。无效输出摘要：\n${redactSensitiveText(repairOutput).slice(0, 6000)}`
    : "";

  return `根据以下产品事实和真实 MCP 市场数据生成完整电商视觉策略报告。图片方案数量必须为 ${context.input.design.imageCount}，比例为 ${context.input.design.imageRatio}。如果某类 MCP 数据未提供或工具调用失败，对应字段必须标记数据不足，不能补造。\n\n${JSON.stringify(base)}${repair}`;
}

async function requestStructuredReport(context: StrategyContext, repairOutput?: string) {
  const config = getVisualFlowConfig();
  if (!config.openAiApiKey) throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 模型尚未配置", 503, false);
  const openai = createOpenAI({ apiKey: config.openAiApiKey, baseURL: config.openAiBaseUrl });

  const result = await generateText({
    model: openai(config.aiModel),
    system: ecommerceVisualStrategistSystemPrompt,
    prompt: buildPrompt(context, repairOutput),
    output: Output.object({ schema: analysisReportSchema, name: "ecommerce_visual_analysis" }),
    maxOutputTokens: 24000,
    maxRetries: 1,
    timeout: { totalMs: 240_000 },
  });

  return analysisReportSchema.parse(result.output);
}

export async function generateVisualStrategyReport(context: StrategyContext) {
  try {
    return await requestStructuredReport(context);
  } catch (firstError) {
    const raw = NoObjectGeneratedError.isInstance(firstError) ? firstError.text ?? "" : "";
    try {
      return await requestStructuredReport(context, raw || "输出未通过结构化校验");
    } catch (secondError) {
      const secondRaw = NoObjectGeneratedError.isInstance(secondError) ? secondError.text ?? raw : raw;
      throw new ReportGenerationError("结构化报告生成失败", redactSensitiveText(secondRaw).slice(0, 12000));
    }
  }
}

