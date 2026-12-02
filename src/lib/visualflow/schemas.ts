import { z } from "zod";

export const siteIdSchema = z.enum(["MLM", "MLB", "MLA", "MLC", "MCO"]);
export const projectStatusSchema = z.enum(["draft", "analyzing", "completed", "failed", "cancelled"]);
export const workflowStepStatusSchema = z.enum(["pending", "running", "completed", "failed", "skipped", "cancelled"]);

const textListSchema = z.array(z.string().trim().min(1)).max(50);

export const productFactsInputSchema = z.object({
  category: z.string().trim().max(120).default(""),
  color: z.string().trim().max(200).default(""),
  material: z.string().trim().max(300).default(""),
  dimensions: z.string().trim().max(300).default(""),
  weight: z.string().trim().max(120).default(""),
  quantity: z.string().trim().max(120).default(""),
  packageContents: z.string().trim().max(1000).default(""),
  accessories: z.string().trim().max(1000).default(""),
  functions: z.string().trim().max(2000).default(""),
  usage: z.string().trim().max(2000).default(""),
  targetConsumer: z.string().trim().max(1000).default(""),
  confirmedSellingPoints: z.string().trim().max(2000).default(""),
  notes: z.string().trim().max(3000).default(""),
});

export const designRequirementsSchema = z.object({
  imageCount: z.coerce.number().int().min(1).max(10).default(10),
  imageRatio: z.enum(["1:1", "4:5", "3:4", "9:16", "16:9"]).default("1:1"),
  copyLanguage: z.string().trim().min(2).max(20).default("ES-MX"),
  visualStyle: z.string().trim().max(500).default("专业、清晰、适合 Mercado Libre 墨西哥站"),
  colorDirection: z.string().trim().max(500).default(""),
  fontDirection: z.string().trim().max(500).default(""),
  targetConsumer: z.string().trim().max(1000).default(""),
  platformUsage: z.string().trim().max(500).default("Mercado Libre"),
  visualReference: z.string().trim().max(2000).default(""),
  includeGenerationPrompts: z.boolean().default(true),
  includeNegativePrompts: z.boolean().default(true),
});

export const forbiddenContentSchema = z.object({
  accessories: textListSchema.default([]),
  functions: textListSchema.default([]),
  brands: textListSchema.default([]),
  certifications: textListSchema.default([]),
  parameters: textListSchema.default([]),
  visuals: textListSchema.default([]),
  text: textListSchema.default([]),
  other: textListSchema.default([]),
});

export const projectInputSchema = z.object({
  name: z.string().trim().min(2, "项目名称至少需要 2 个字符").max(120),
  productName: z.string().trim().min(2, "产品名称至少需要 2 个字符").max(160),
  platform: z.string().trim().min(2).max(80).default("Mercado Libre"),
  siteId: siteIdSchema.default("MLM"),
  targetMarket: z.string().trim().min(2).max(120).default("墨西哥"),
  outputLanguage: z.string().trim().min(2).max(20).default("ES-MX"),
  productUrl: z.union([z.url("请输入有效商品链接"), z.literal("")]).default(""),
  productId: z.string().trim().max(120).default(""),
  categoryKeywords: z.string().trim().max(500).default(""),
  searchKeywords: textListSchema.min(1, "至少填写一个核心搜索关键词").max(20),
  productFacts: productFactsInputSchema,
  design: designRequirementsSchema,
  forbidden: forbiddenContentSchema,
  confirmations: z.object({
    factsVerified: z.literal(true, { error: "请确认产品真实资料已经核对" }),
    competitorIsolationUnderstood: z.literal(true, { error: "请确认竞品数据不会被当成当前产品参数" }),
  }),
});

export const projectUpdateSchema = projectInputSchema.partial().extend({
  status: projectStatusSchema.optional(),
});

export const fileCategorySchema = z.enum(["white", "front", "back", "side", "detail", "package", "dimensions", "scene"]);

export const toolDefinitionSchema = z.object({
  name: z.string(),
  description: z.string().default(""),
  inputSchema: z.record(z.string(), z.unknown()).default({}),
});

export const toolCallSummarySchema = z.object({
  toolName: z.string(),
  capability: z.string(),
  inputSummary: z.record(z.string(), z.unknown()),
  outputSummary: z.record(z.string(), z.unknown()),
  status: z.enum(["completed", "failed", "skipped"]),
  durationMs: z.number().int().nonnegative(),
  errorMessage: z.string().optional(),
});

const sellingPointSchema = z.object({
  name: z.string(),
  factBasis: z.string(),
  marketBasis: z.string(),
  customerAttention: z.string(),
  competitorValidation: z.string(),
  recommendedImage: z.number().int().min(1).max(10),
  risk: z.string(),
});

export const imagePlanItemSchema = z.object({
  number: z.number().int().min(1).max(10),
  name: z.string(),
  salesGoal: z.string(),
  customerPsychology: z.string(),
  sellingPoint: z.string(),
  visualFocus: z.string(),
  composition: z.string(),
  productAngle: z.string(),
  scene: z.string(),
  background: z.string(),
  lighting: z.string(),
  colorDirection: z.string(),
  fontDirection: z.string(),
  titleEs: z.string(),
  titleZh: z.string(),
  subtitleEs: z.string(),
  subtitleZh: z.string(),
  sellingCopyEs: z.array(z.string()).min(1).max(3),
  generationPrompt: z.string(),
  negativePrompt: z.string(),
  factChecks: z.array(z.string()),
  languageChecks: z.array(z.string()),
  riskLevel: z.enum(["low", "medium", "high"]).default("low"),
});

export const analysisReportSchema = z.object({
  project: z.object({
    id: z.string(),
    name: z.string(),
    productName: z.string(),
    platform: z.string(),
    siteId: siteIdSchema,
    language: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  productFacts: z.object({
    confirmed: z.array(z.string()),
    unconfirmed: z.array(z.string()),
    forbiddenClaims: z.array(z.string()),
    visualIdentity: z.array(z.string()),
  }),
  mcp: z.object({
    connected: z.boolean(),
    toolCount: z.number().int().nonnegative(),
    usedTools: z.array(z.string()),
    queriedAt: z.string(),
  }),
  category: z.object({
    primary: z.object({ id: z.string(), name: z.string(), reason: z.string() }),
    alternatives: z.array(z.object({ id: z.string(), name: z.string(), reason: z.string() })),
  }),
  market: z.object({
    summary: z.string(),
    priceRange: z.object({ low: z.number().nullable(), high: z.number().nullable(), currency: z.string() }),
    competitionLevel: z.string(),
    newItemOpportunity: z.string(),
    visualPositioning: z.string(),
    dataSufficiency: z.enum(["sufficient", "partial", "insufficient"]),
  }),
  competitors: z.array(z.object({
    itemId: z.string(),
    title: z.string(),
    url: z.string(),
    price: z.number().nullable(),
    sales30d: z.number().nullable(),
    rating: z.number().nullable(),
    reviewCount: z.number().nullable(),
    store: z.string(),
    selectionReason: z.string(),
  })).max(20),
  keywords: z.object({
    primary: z.array(z.string()),
    highIntent: z.array(z.string()),
    scenes: z.array(z.string()),
    features: z.array(z.string()),
    audiences: z.array(z.string()),
    longTail: z.array(z.string()),
    sourceNotes: z.array(z.string()),
  }),
  reviews: z.object({
    positiveThemes: z.array(z.string()),
    negativeThemes: z.array(z.string()),
    customerConcerns: z.array(z.string()),
    visualRecommendations: z.array(z.string()),
    dataSufficiency: z.enum(["sufficient", "partial", "insufficient"]),
  }),
  sellingPoints: z.object({
    primary: z.array(sellingPointSchema),
    secondary: z.array(sellingPointSchema),
    supporting: z.array(sellingPointSchema),
    riskExplanations: z.array(z.string()),
    weakPoints: z.array(z.string()),
  }),
  imagePlan: z.array(imagePlanItemSchema).min(1).max(10),
  qualityCheck: z.object({
    passed: z.array(z.string()),
    warnings: z.array(z.string()),
    blocked: z.array(z.string()),
    recommendations: z.array(z.string()),
  }),
  sources: z.array(z.object({
    type: z.enum(["product_fact", "mcp", "ai_recommendation"]),
    label: z.string(),
    toolName: z.string().optional(),
    queriedAt: z.string().optional(),
  })),
  workflowSteps: z.array(z.object({
    stepId: z.string(),
    name: z.string(),
    status: workflowStepStatusSchema,
    durationMs: z.number().int().nonnegative(),
  })),
});

export const workflowRunRequestSchema = z.object({
  projectId: z.uuid(),
});

export const retryStepRequestSchema = z.object({
  stepId: z.string().trim().min(1),
});

export type ProjectInput = z.infer<typeof projectInputSchema>;
export type ProjectUpdate = z.infer<typeof projectUpdateSchema>;
export type AnalysisReport = z.infer<typeof analysisReportSchema>;
export type WorkflowStepStatus = z.infer<typeof workflowStepStatusSchema>;
export type ToolDefinition = z.infer<typeof toolDefinitionSchema>;
export type ToolCallSummary = z.infer<typeof toolCallSummarySchema>;

