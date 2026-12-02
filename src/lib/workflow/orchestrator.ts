import type { User } from "@supabase/supabase-js";
import type { MCPClient } from "@ai-sdk/mcp";
import { createBlueWhaleMcpClient } from "@/lib/mcp/client";
import { discoverMcpTools, matchToolCapability, type ToolCapability } from "@/lib/mcp/tool-discovery";
import { runMcpTool } from "@/lib/mcp/tool-runner";
import { generateVisualStrategyReport, ReportGenerationError } from "@/lib/ai/visual-strategy";
import { validateFactIsolation } from "@/lib/ai/fact-isolation";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { sanitizeForLog, summarizePayload } from "@/lib/visualflow/security";
import { analysisReportSchema, type AnalysisReport, type ToolDefinition, type WorkflowStepStatus } from "@/lib/visualflow/schemas";
import {
  getWorkflowRun,
  saveProjectProgress,
  saveToolCall,
  saveWorkflowStep,
  updateRun,
  type ProjectRow,
  type WorkflowRunRow,
} from "@/lib/visualflow/repository";

export const workflowStepDefinitions = [
  ["step-0", "连接检测"],
  ["step-1", "产品事实锁定"],
  ["step-2", "类目定位"],
  ["step-3", "竞品搜索"],
  ["step-4", "竞品深度分析"],
  ["step-5", "关键词分析"],
  ["step-6", "评论洞察"],
  ["step-7", "市场和价格趋势"],
  ["step-8", "卖点优先级"],
  ["step-9", "10 张图片方案"],
  ["step-10", "ES-MX 文案"],
  ["step-11", "生图提示词"],
  ["step-12", "最终质量检查"],
] as const;

export type WorkflowEvent = {
  type: "status" | "step" | "tool" | "complete" | "error";
  runId: string;
  projectId: string;
  stepId?: string;
  stepName?: string;
  status?: WorkflowStepStatus | "running" | "completed" | "failed" | "cancelled";
  progress: number;
  message: string;
  data?: unknown;
};

type Emit = (event: WorkflowEvent) => void | Promise<void>;
type StepSnapshot = { stepId: string; name: string; status: WorkflowStepStatus; durationMs: number };

function buildProductFacts(project: ProjectRow): AnalysisReport["productFacts"] {
  const facts = project.input_data.productFacts;
  const labels: Record<keyof typeof facts, string> = {
    category: "产品品类",
    color: "产品颜色",
    material: "产品材质",
    dimensions: "产品尺寸",
    weight: "产品重量",
    quantity: "产品数量",
    packageContents: "包装内容",
    accessories: "配件",
    functions: "功能",
    usage: "使用方式",
    targetConsumer: "目标消费者",
    confirmedSellingPoints: "已确认卖点",
    notes: "补充说明",
  };
  const confirmed = Object.entries(facts)
    .filter((entry): entry is [keyof typeof facts, string] => Boolean(entry[1]?.trim()))
    .map(([key, value]) => `${labels[key]}：${value.trim()}`);
  const unconfirmed = Object.entries(facts)
    .filter((entry) => !entry[1]?.trim())
    .map(([key]) => `${labels[key as keyof typeof facts]}尚未确认`);
  const forbiddenClaims = Object.entries(project.input_data.forbidden)
    .flatMap(([group, values]) => values.map((value) => `${group}：${value}`));
  const visualIdentity = [facts.color, facts.material, facts.quantity, facts.packageContents, facts.accessories]
    .filter(Boolean)
    .map((value) => value.trim());
  return { confirmed, unconfirmed, forbiddenClaims, visualIdentity };
}

function extractItemIds(value: unknown, results = new Set<string>(), depth = 0) {
  if (depth > 7 || results.size >= 20) return [...results];
  if (Array.isArray(value)) {
    value.forEach((item) => extractItemIds(item, results, depth + 1));
    return [...results];
  }
  if (!value || typeof value !== "object") return [...results];

  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "string" && /(item|product|listing|mlm).*id|^id$/i.test(key) && /^[A-Z]{2,4}-?\d+$/i.test(item)) results.add(item);
    else extractItemIds(item, results, depth + 1);
  }
  return [...results];
}

export async function executeVisualFlowWorkflow(args: {
  user: User;
  project: ProjectRow;
  run: WorkflowRunRow;
  emit: Emit;
}) {
  const { user, project, run, emit } = args;
  const config = getVisualFlowConfig();
  const snapshots: StepSnapshot[] = [];
  let completedSteps = 0;
  let client: MCPClient | null = null;
  let tools: ToolDefinition[] = [];
  const marketData: Record<string, unknown> = {};
  let productFacts = buildProductFacts(project);
  const usedTools = new Set<string>();
  let toolCallCount = 0;

  const progress = () => Math.round((completedSteps / workflowStepDefinitions.length) * 100);
  const send = (event: Omit<WorkflowEvent, "runId" | "projectId" | "progress"> & { progress?: number }) => emit({
    runId: run.id,
    projectId: project.id,
    progress: event.progress ?? progress(),
    ...event,
  });

  const assertNotCancelled = async () => {
    const latest = await getWorkflowRun(user, run.id);
    if (latest.status === "cancelled") throw new VisualFlowError("WORKFLOW_FAILED", "工作流已取消", 409, false);
  };

  const startStep = async (stepId: string, name: string) => {
    await assertNotCancelled();
    const startedAt = new Date().toISOString();
    await saveWorkflowStep({ runId: run.id, projectId: project.id, stepId, stepName: name, status: "running", startedAt });
    await saveProjectProgress(project.id, { status: "analyzing", current_step: stepId, progress: progress(), error_message: null });
    await send({ type: "step", stepId, stepName: name, status: "running", message: `正在${name}` });
    return { startedAt, startedMs: Date.now() };
  };

  const finishStep = async (stepId: string, name: string, state: { startedAt: string; startedMs: number }, output: unknown, status: WorkflowStepStatus = "completed") => {
    const durationMs = Date.now() - state.startedMs;
    if (status === "completed" || status === "skipped") completedSteps += 1;
    snapshots.push({ stepId, name, status, durationMs });
    await saveWorkflowStep({
      runId: run.id,
      projectId: project.id,
      stepId,
      stepName: name,
      status,
      startedAt: state.startedAt,
      completedAt: new Date().toISOString(),
      durationMs,
      outputData: summarizePayload(output),
    });
    await updateRun(run.id, { completed_steps: completedSteps, status: "running", started_at: run.started_at ?? state.startedAt });
    await saveProjectProgress(project.id, { current_step: stepId, progress: progress() });
    await send({ type: "step", stepId, stepName: name, status, message: status === "skipped" ? `${name}：数据能力不可用，已标记数据不足` : `${name}已完成`, data: summarizePayload(output) });
  };

  const failStep = async (stepId: string, name: string, state: { startedAt: string; startedMs: number }, error: unknown) => {
    const durationMs = Date.now() - state.startedMs;
    const message = error instanceof Error ? error.message : `${name}失败`;
    snapshots.push({ stepId, name, status: "failed", durationMs });
    await saveWorkflowStep({
      runId: run.id,
      projectId: project.id,
      stepId,
      stepName: name,
      status: "failed",
      startedAt: state.startedAt,
      completedAt: new Date().toISOString(),
      durationMs,
      errorMessage: message,
      outputData: error instanceof ReportGenerationError ? { rawOutput: error.rawOutput } : {},
    });
    await send({ type: "error", stepId, stepName: name, status: "failed", message });
  };

  const callCapability = async (stepId: string, capability: ToolCapability, context: { itemId?: string; categoryId?: string; limit?: number } = {}) => {
    if (!client || toolCallCount >= config.workflowMaxToolCalls) return null;
    const tool = matchToolCapability(tools, capability);
    if (!tool) return null;
    toolCallCount += 1;
    const result = await runMcpTool({ client, tool, capability, context: { input: project.input_data, ...context } });
    usedTools.add(result.toolName);
    await saveToolCall({
      userId: user.id,
      runId: run.id,
      stepId,
      projectId: project.id,
      toolName: result.toolName,
      inputSummary: result.inputSummary,
      outputSummary: result.outputSummary,
      status: result.status,
      durationMs: result.durationMs,
    });
    await send({ type: "tool", stepId, status: "running", message: `已调用市场数据能力：${capability}`, data: { toolName: result.toolName, durationMs: result.durationMs } });
    return result;
  };

  await updateRun(run.id, { status: "running", started_at: new Date().toISOString() });
  await saveProjectProgress(project.id, { status: "analyzing", current_step: "step-0", progress: 0, error_message: null });
  await send({ type: "status", status: "running", message: "分析工作流已启动", progress: 0 });

  try {
    const step0 = await startStep("step-0", "连接检测");
    try {
      if (!config.aiConfigured) throw new VisualFlowError("AI_NOT_CONFIGURED", "AI 模型尚未配置", 503, false);
      if (!config.mcpConfigured) throw new VisualFlowError("MCP_NOT_CONFIGURED", "市场数据 MCP 尚未配置", 503, false);
      client = await createBlueWhaleMcpClient();
      tools = await discoverMcpTools(client);
      if (!tools.length) throw new VisualFlowError("MCP_CONNECTION_FAILED", "市场数据服务未返回可用工具", 502, true);
      await finishStep("step-0", "连接检测", step0, { toolCount: tools.length, model: config.aiModel });
    } catch (error) {
      await failStep("step-0", "连接检测", step0, error);
      throw error;
    }

    const step1 = await startStep("step-1", "产品事实锁定");
    productFacts = buildProductFacts(project);
    await finishStep("step-1", "产品事实锁定", step1, productFacts);

    const runMarketStep = async (stepId: string, name: string, work: () => Promise<unknown>) => {
      const state = await startStep(stepId, name);
      try {
        const output = await work();
        const missing = output === null || (Array.isArray(output) && !output.length);
        marketData[stepId] = missing ? { dataSufficiency: "insufficient" } : sanitizeForLog(output);
        await finishStep(stepId, name, state, marketData[stepId], missing ? "skipped" : "completed");
        return output;
      } catch (error) {
        await failStep(stepId, name, state, error);
        marketData[stepId] = { status: "failed", message: error instanceof Error ? error.message : `${name}失败` };
        completedSteps += 1;
        await updateRun(run.id, { completed_steps: completedSteps, status: "running" });
        await saveProjectProgress(project.id, { current_step: stepId, progress: progress() });
        return null;
      }
    };

    await runMarketStep("step-2", "类目定位", () => callCapability("step-2", "category_search", { limit: 10 }));
    const productResult = await runMarketStep("step-3", "竞品搜索", () => callCapability("step-3", "product_search", { limit: 20 }));
    const itemIds = extractItemIds(productResult).slice(0, 5);

    await runMarketStep("step-4", "竞品深度分析", async () => {
      const outputs = [];
      for (const itemId of itemIds.slice(0, 5)) {
        const detail = await callCapability("step-4", "product_detail", { itemId });
        if (detail) outputs.push(detail.outputSummary);
      }
      for (const itemId of itemIds.slice(0, 3)) {
        const sales = await callCapability("step-4", "sales_history", { itemId });
        if (sales) outputs.push(sales.outputSummary);
      }
      return outputs.length ? outputs : null;
    });

    await runMarketStep("step-5", "关键词分析", () => callCapability("step-5", "keyword_analysis", { itemId: itemIds[0], limit: 30 }));
    await runMarketStep("step-6", "评论洞察", async () => {
      const outputs = [];
      for (const itemId of itemIds.slice(0, 3)) {
        const reviews = await callCapability("step-6", "reviews", { itemId, limit: 50 });
        if (reviews) outputs.push(reviews.outputSummary);
      }
      return outputs.length ? outputs : null;
    });
    await runMarketStep("step-7", "市场和价格趋势", async () => {
      const outputs = [];
      for (const capability of ["market_stats", "price_distribution", "new_items"] as ToolCapability[]) {
        const result = await callCapability("step-7", capability, { limit: 20 });
        if (result) outputs.push(result.outputSummary);
      }
      return outputs.length ? outputs : null;
    });

    const step8 = await startStep("step-8", "卖点优先级");
    let report: AnalysisReport;
    try {
      report = await generateVisualStrategyReport({
        projectId: project.id,
        createdAt: project.created_at,
        input: project.input_data,
        productFacts,
        mcp: {
          connected: true,
          toolCount: tools.length,
          usedTools: [...usedTools],
          queriedAt: new Date().toISOString(),
        },
        marketData,
      });
      await finishStep("step-8", "卖点优先级", step8, report.sellingPoints);
    } catch (error) {
      await failStep("step-8", "卖点优先级", step8, error);
      throw error;
    }

    for (const [stepId, name, output] of [
      ["step-9", "10 张图片方案", report.imagePlan],
      ["step-10", "ES-MX 文案", report.imagePlan.map((item) => ({ number: item.number, titleEs: item.titleEs, subtitleEs: item.subtitleEs, sellingCopyEs: item.sellingCopyEs }))],
      ["step-11", "生图提示词", report.imagePlan.map((item) => ({ number: item.number, generationPrompt: item.generationPrompt, negativePrompt: item.negativePrompt }))],
    ] as const) {
      const state = await startStep(stepId, name);
      await finishStep(stepId, name, state, output);
    }

    const step12 = await startStep("step-12", "最终质量检查");
    const isolationIssues = validateFactIsolation(report, project.input_data);
    report = analysisReportSchema.parse({
      ...report,
      project: {
        id: project.id,
        name: project.name,
        productName: project.product_name,
        platform: project.platform,
        siteId: project.input_data.siteId,
        language: project.output_language,
        createdAt: project.created_at,
        updatedAt: new Date().toISOString(),
      },
      productFacts,
      mcp: {
        connected: true,
        toolCount: tools.length,
        usedTools: [...usedTools],
        queriedAt: new Date().toISOString(),
      },
      qualityCheck: {
        ...report.qualityCheck,
        blocked: [...new Set([...report.qualityCheck.blocked, ...isolationIssues])],
      },
      workflowSteps: [...snapshots, { stepId: "step-12", name: "最终质量检查", status: "completed", durationMs: Date.now() - step12.startedMs }],
    });
    await finishStep("step-12", "最终质量检查", step12, report.qualityCheck);

    await saveProjectProgress(project.id, {
      status: "completed",
      current_step: "step-12",
      progress: 100,
      result_data: report,
      error_message: null,
    });
    await updateRun(run.id, { status: "completed", completed_steps: workflowStepDefinitions.length, completed_at: new Date().toISOString(), error_message: null });
    await send({ type: "complete", status: "completed", message: "分析完成，报告已保存", progress: 100, data: { reportUrl: `/projects/${project.id}` } });
    return report;
  } catch (error) {
    const cancelled = error instanceof VisualFlowError && error.message.includes("取消");
    const message = error instanceof Error ? error.message : "分析工作流失败";
    await saveProjectProgress(project.id, { status: cancelled ? "cancelled" : "failed", error_message: message });
    await updateRun(run.id, { status: cancelled ? "cancelled" : "failed", completed_at: new Date().toISOString(), error_message: message });
    await send({ type: "error", status: cancelled ? "cancelled" : "failed", message, progress: progress() });
    throw error;
  } finally {
    if (client) await client.close().catch(() => undefined);
  }
}
