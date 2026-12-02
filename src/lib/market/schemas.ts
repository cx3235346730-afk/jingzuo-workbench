import { z } from "zod";
import { marketSiteSchema } from "@/lib/xprpc/schemas";

export const productSearchSchema = z.object({
  siteId: marketSiteSchema.default("MLM"),
  keyword: z.string().trim().min(1, "请输入商品关键词").max(300),
  categoryId: z.string().trim().max(100).optional(),
  priceMin: z.coerce.number().min(0).optional(),
  priceMax: z.coerce.number().min(0).optional(),
  minimumRating: z.coerce.number().min(0).max(5).optional(),
  minimumReviews: z.coerce.number().int().min(0).optional(),
  minimumSales30d: z.coerce.number().int().min(0).optional(),
  minimumSales7d: z.coerce.number().int().min(0).optional(),
  minimumTotalSales: z.coerce.number().int().min(0).optional(),
  activeOnly: z.boolean().default(true),
  sortField: z.enum(["sales7d", "sales30d", "totalSales", "price", "rating", "newest"]).default("sales30d"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  debug: z.boolean().optional(),
}).superRefine((value, context) => {
  if (value.priceMin !== undefined && value.priceMax !== undefined && value.priceMin > value.priceMax) {
    context.addIssue({ code: "custom", message: "最低价格不能大于最高价格", path: ["priceMin"] });
  }
});

export const productAnalysisSchema = z.object({
  siteId: marketSiteSchema.default("MLM"),
  itemId: z.string().trim().min(4, "请输入有效商品 ID").max(100),
});

export const categoryAnalysisSchema = z.object({
  siteId: marketSiteSchema.default("MLM"),
  categoryId: z.string().trim().min(1, "请输入类目 ID").max(100),
  timeRange: z.enum(["30d", "90d", "12m", "all"]).default("90d"),
});

export const keywordAnalysisSchema = z.object({
  siteId: marketSiteSchema.default("MLM"),
  keyword: z.string().trim().min(1, "请输入关键词").max(300),
  mode: z.enum(["month", "date"]).default("month"),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  itemId: z.string().trim().max(100).optional(),
}).superRefine((value, context) => {
  if (value.mode === "month" && !value.month) {
    context.addIssue({ code: "custom", message: "请选择查询月份", path: ["month"] });
  }
  if (value.mode === "date" && !value.date) {
    context.addIssue({ code: "custom", message: "请选择查询日期", path: ["date"] });
  }
});

export const designBriefSchema = z.object({
  siteId: marketSiteSchema.default("MLM"),
  itemId: z.string().trim().max(100).optional(),
  keyword: z.string().trim().max(300).optional(),
  categoryId: z.string().trim().max(100).optional(),
  productImages: z.array(z.string().url().max(2000)).max(10).default([]),
  salePrice: z.coerce.number().min(0).optional(),
  targetConsumer: z.string().trim().max(500).optional(),
  imageCount: z.coerce.number().int().min(1).max(10).default(10),
  visualStyle: z.string().trim().max(500).optional(),
}).superRefine((value, context) => {
  if (!value.itemId && !value.keyword && !value.categoryId) {
    context.addIssue({
      code: "custom",
      message: "商品 ID、关键词或类目 ID 至少填写一项",
      path: ["keyword"],
    });
  }
});

export const historyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type ProductSearchInput = z.infer<typeof productSearchSchema>;
export type ProductAnalysisInput = z.infer<typeof productAnalysisSchema>;
export type CategoryAnalysisInput = z.infer<typeof categoryAnalysisSchema>;
export type KeywordAnalysisInput = z.infer<typeof keywordAnalysisSchema>;
export type DesignBriefInput = z.infer<typeof designBriefSchema>;
