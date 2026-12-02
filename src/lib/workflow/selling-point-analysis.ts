import { z } from "zod";

const sellingPointSchema = z.object({
  title: z.string().trim().min(2).max(40),
  description: z.string().trim().min(4).max(180),
  evidenceImageIndexes: z.array(z.number().int().min(1).max(20)).min(1).max(6),
});

export const sellingPointAnalysisSchema = z.object({
  summary: z.string().trim().min(12).max(500),
  sellingPoints: z.array(sellingPointSchema).min(3).max(6),
  caveat: z.string().trim().min(4).max(240),
});

export type SellingPointAnalysis = z.infer<typeof sellingPointAnalysisSchema>;

export function parseSellingPointAnalysis(text: string) {
  const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("模型未返回有效 JSON");
  return sellingPointAnalysisSchema.parse(JSON.parse(clean.slice(start, end + 1)));
}
