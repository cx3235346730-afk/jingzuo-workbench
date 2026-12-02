import { z } from "zod";
import { dispatchChat } from "@/server/lib/providers";
import type { DesignBriefInput } from "@/lib/market/schemas";
import type { MarketSource } from "@/lib/market/normalizers";
import { VisualFlowError } from "@/lib/visualflow/api-error";

const imagePlanSchema = z.object({
  number: z.number().int().min(1).max(10),
  purpose: z.string(),
  composition: z.string(),
  scene: z.string(),
  sellingPoint: z.string(),
  titleEs: z.string(),
  subtitleEs: z.string(),
  props: z.array(z.string()),
  avoid: z.array(z.string()),
});

export const marketDesignBriefOutputSchema = z.object({
  objectiveData: z.object({
    marketDemandSummary: z.string(),
    priceRange: z.string(),
    competitors: z.array(z.string()),
    positiveSellingPoints: z.array(z.string()),
    reviewPainPoints: z.array(z.string()),
    keywords: z.array(z.string()),
    dataGaps: z.array(z.string()),
  }),
  analysisConclusions: z.object({
    targetConsumers: z.array(z.string()),
    differentiationOpportunities: z.array(z.string()),
    purchaseConcerns: z.array(z.string()),
  }),
  creativeRecommendations: z.object({
    visualPositioning: z.string(),
    primaryColors: z.array(z.string()),
    secondaryColors: z.array(z.string()),
    photographyScenes: z.array(z.string()),
    modelTypes: z.array(z.string()),
    props: z.array(z.string()),
    imagePlan: z.array(imagePlanSchema).min(1).max(10),
  }),
  compliance: z.object({
    misleadingClaimsToAvoid: z.array(z.string()),
    notes: z.array(z.string()),
  }),
});

export type MarketDesignBrief = z.infer<typeof marketDesignBriefOutputSchema> & {
  sources: MarketSource[];
  generatedAt: string;
};

function extractJson(text: string) {
  const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("模型未返回 JSON");
  return JSON.parse(clean.slice(start, end + 1)) as unknown;
}

const systemPrompt = `你是美客多电商市场研究与视觉策划专家。
必须严格区分：
A. objectiveData：只能复述输入中的 MCP 客观数据。缺失就写入 dataGaps，禁止补造。
B. analysisConclusions：明确属于基于数据的分析结论。
C. creativeRecommendations：明确属于 AI 创意建议。
没有竞品图片时，不得声称分析过字体、颜色、构图或摄影风格。
西班牙语文案使用自然的拉美电商表达，避免绝对化、医疗、认证、最低价等无依据承诺。
只返回 JSON，不要 Markdown、解释或思考过程。`;

export async function generateMarketDesignBrief(args: {
  input: DesignBriefInput;
  marketData: Record<string, unknown>;
  sources: MarketSource[];
  signal?: AbortSignal;
}): Promise<MarketDesignBrief> {
  const prompt = `请生成 ${args.input.imageCount} 张图片的完整视觉 Brief。
用户输入：${JSON.stringify(args.input)}
MCP 市场数据：${JSON.stringify(args.marketData)}
输出必须符合以下顶层结构：objectiveData、analysisConclusions、creativeRecommendations、compliance。
creativeRecommendations.imagePlan 必须正好 ${args.input.imageCount} 项。`;

  const imageParts = args.input.productImages.map((url) => ({
    type: "image_url" as const,
    image_url: { url },
  }));
  const messages = [
    { role: "system" as const, content: systemPrompt },
    {
      role: "user" as const,
      content: [{ type: "text" as const, text: prompt }, ...imageParts],
    },
  ];

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await dispatchChat(
      attempt === 0
        ? messages
        : [
            ...messages,
            {
              role: "user" as const,
              content: "上一次输出未通过 JSON Schema 校验。请只返回修复后的完整 JSON。",
            },
          ],
      args.signal,
    );
    try {
      const parsed = marketDesignBriefOutputSchema.parse(extractJson(result.text));
      if (parsed.creativeRecommendations.imagePlan.length !== args.input.imageCount) {
        throw new Error("图片规划数量不正确");
      }
      return { ...parsed, sources: args.sources, generatedAt: new Date().toISOString() };
    } catch {
      if (attempt === 1) {
        throw new VisualFlowError(
          "AI_NOT_CONFIGURED",
          "AI 未能生成完整的结构化视觉 Brief，请稍后重试",
          502,
          true,
        );
      }
    }
  }
  throw new VisualFlowError("INTERNAL_ERROR", "视觉 Brief 生成失败", 500, true);
}
