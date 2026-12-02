import { apiErrorResponse, VisualFlowError } from "@/lib/visualflow/api-error";
import { guardRequest } from "@/lib/visualflow/http";
import { getProject } from "@/lib/visualflow/repository";
import type { AnalysisReport } from "@/lib/visualflow/schemas";
import { requireUser } from "@/lib/supabase/server";

type Context = { params: Promise<{ id: string }> };

function reportToMarkdown(report: AnalysisReport) {
  const lines = [
    `# ${report.project.name}`,
    "",
    `- 产品：${report.project.productName}`,
    `- 平台：${report.project.platform} / ${report.project.siteId}`,
    `- 输出语言：${report.project.language}`,
    `- MCP 工具：${report.mcp.usedTools.join(", ") || "无"}`,
    "",
    "## 产品事实",
    ...report.productFacts.confirmed.map((item) => `- ${item}`),
    "",
    "## 市场结论",
    report.market.summary,
    "",
    "## 关键词",
    `核心：${report.keywords.primary.join("、")}`,
    `高意图：${report.keywords.highIntent.join("、")}`,
    "",
    "## 图片方案",
  ];

  for (const item of report.imagePlan) {
    lines.push(
      "",
      `### ${item.number}. ${item.name}`,
      `- 销售目标：${item.salesGoal}`,
      `- 视觉重点：${item.visualFocus}`,
      `- 构图：${item.composition}`,
      `- 西语标题：${item.titleEs}`,
      `- 中文对照：${item.titleZh}`,
      `- 西语副标题：${item.subtitleEs}`,
      `- 生图提示词：${item.generationPrompt}`,
      `- 负向提示词：${item.negativePrompt}`,
    );
  }

  lines.push("", "## 质量检查", ...report.qualityCheck.warnings.map((item) => `- 警告：${item}`), ...report.qualityCheck.blocked.map((item) => `- 阻断：${item}`));
  return lines.join("\n");
}

export async function GET(request: Request, context: Context) {
  try {
    guardRequest(request, "projects:export", 20);
    const user = await requireUser();
    const { id } = await context.params;
    const project = await getProject(user, id);
    if (!project.result_data) throw new VisualFlowError("NOT_FOUND", "项目尚无可导出的分析报告", 404, false);
    const format = new URL(request.url).searchParams.get("format") ?? "json";
    const filename = `visualflow-${project.id}`;
    if (format === "markdown" || format === "md") {
      return new Response(reportToMarkdown(project.result_data), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}.md"`,
        },
      });
    }
    if (format !== "json") throw new VisualFlowError("VALIDATION_ERROR", "仅支持 JSON 或 Markdown 导出", 400, false);
    return new Response(JSON.stringify(project.result_data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.json"`,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
