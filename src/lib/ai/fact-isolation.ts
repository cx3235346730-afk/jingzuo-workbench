import type { AnalysisReport, ProjectInput } from "@/lib/visualflow/schemas";

export function validateFactIsolation(report: AnalysisReport, input: ProjectInput) {
  const issues: string[] = [];
  const confirmedText = Object.values(input.productFacts).filter(Boolean).join(" ").toLowerCase();

  for (const group of [report.sellingPoints.primary, report.sellingPoints.secondary, report.sellingPoints.supporting]) {
    for (const point of group) {
      if (!point.factBasis.trim()) issues.push(`卖点“${point.name}”缺少产品事实依据`);
      if (/竞品参数|竞品材质|竞品配件/.test(point.factBasis)) issues.push(`卖点“${point.name}”疑似误用竞品事实`);
    }
  }

  for (const image of report.imagePlan) {
    if (!image.generationPrompt.includes("唯一事实依据")) issues.push(`第 ${image.number} 张生图提示词未声明产品图为唯一事实依据`);
    if (!image.factChecks.length) issues.push(`第 ${image.number} 张缺少产品真实性检查项`);
  }

  if (!confirmedText && report.sellingPoints.primary.length) issues.push("产品事实为空，不能生成一级卖点");
  if (report.imagePlan.length !== input.design.imageCount) issues.push(`图片方案数量应为 ${input.design.imageCount}，实际为 ${report.imagePlan.length}`);
  return issues;
}
