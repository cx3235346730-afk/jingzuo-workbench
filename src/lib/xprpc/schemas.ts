import { z } from "zod";
import { VisualFlowError } from "@/lib/visualflow/api-error";

export const marketSiteSchema = z.enum(["MLM", "MLB", "MLA", "MLC", "MCO"]);
export type MarketSiteId = z.infer<typeof marketSiteSchema>;

const pageNo = z.coerce.number().int().min(1).max(1000).default(1);
const pageSize = z.coerce.number().int().min(1).max(50).default(20);
const optionalText = z.string().trim().max(300).optional();
const optionalId = z.string().trim().min(1).max(100).optional();
const optionalInteger = z.coerce.number().int().min(0).optional();
const optionalNumber = z.coerce.number().min(0).optional();

export const itemSearchArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  title: optionalText,
  categoryId: optionalId,
  sellerId: optionalId,
  itemUrl: z.string().url().max(1000).optional(),
  itemStatus: z.enum(["active", "paused", "closed"]).optional(),
  pageNo,
  pageSize,
  priceBegin: optionalInteger,
  priceEnd: optionalInteger,
  sale30Start: optionalInteger,
  sale30End: optionalInteger,
  soldTotalBegin: optionalInteger,
  soldTotalEnd: optionalInteger,
  scoreStart: z.coerce.number().min(0).max(5).optional(),
  scoreEnd: z.coerce.number().min(0).max(5).optional(),
  commentBegin: optionalInteger,
  commentEnd: optionalInteger,
  sortKey: z.enum([
    "title",
    "price",
    "sale7",
    "sale30d",
    "sold_quantity",
    "sales_amount30",
    "available_quantity",
    "start_time",
    "brand_id",
    "bsr",
  ]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
  follow: z.coerce.number().int().min(0).max(1).optional(),
  isUsaFull: z.boolean().optional(),
  sellerType: optionalText,
  storageType: optionalText,
  startTimeAdded: optionalInteger,
  startTimeBegin: z.string().trim().max(40).optional(),
  startTimeEnd: z.string().trim().max(40).optional(),
  weightStart: optionalNumber,
  weightEnd: optionalNumber,
}).superRefine((value, context) => {
  const pairs: Array<[number | undefined, number | undefined, string]> = [
    [value.priceBegin, value.priceEnd, "价格"],
    [value.sale30Start, value.sale30End, "近 30 天销量"],
    [value.soldTotalBegin, value.soldTotalEnd, "累计销量"],
    [value.scoreStart, value.scoreEnd, "评分"],
    [value.commentBegin, value.commentEnd, "评论数"],
    [value.weightStart, value.weightEnd, "重量"],
  ];
  for (const [minimum, maximum, label] of pairs) {
    if (minimum !== undefined && maximum !== undefined && minimum > maximum) {
      context.addIssue({ code: "custom", message: `${label}最小值不能大于最大值` });
    }
  }
});

const itemInfoArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  itemId: z.string().trim().min(4).max(100),
});

const catalogInfoArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  productId: z.string().trim().min(4).max(100),
});

const itemHistoryArgumentsSchema = z.object({
  itemId: z.string().trim().min(4).max(100),
  productId: optionalId,
});

const keywordReverseArgumentsSchema = itemInfoArgumentsSchema;

const keywordMonthArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  runMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "月份格式应为 YYYY-MM"),
  searchText: optionalText,
  categoryId: optionalId,
  pageNo,
  pageSize,
});

const keywordDateArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  runDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD"),
  searchText: optionalText,
  categoryId: optionalId,
  pageNo,
  pageSize,
});

const reviewArgumentsSchema = z.object({
  itemId: z.string().trim().min(4).max(100),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

const categorySearchArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  searchText: z.string().trim().min(1).max(300),
});

const categoryTrendArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  categoryId: z.string().trim().min(1).max(100),
});

const sellerSearchArgumentsSchema = z.object({
  siteId: marketSiteSchema,
  pageNo,
  pageSize,
  levelId: optionalId,
  powerType: optionalText,
  sellerType: optionalText,
});

const rateInfoArgumentsSchema = z.object({ siteId: marketSiteSchema });
const emptyArgumentsSchema = z.object({}).strict();

export const xprpcToolSchemas = {
  itemSearch: itemSearchArgumentsSchema,
  itemInfo: itemInfoArgumentsSchema,
  catalogInfo: catalogInfoArgumentsSchema,
  itemHistory: itemHistoryArgumentsSchema,
  keywordReverse: keywordReverseArgumentsSchema,
  keywordMonthSearch: keywordMonthArgumentsSchema,
  keywordDateSearch: keywordDateArgumentsSchema,
  reviewSearch: reviewArgumentsSchema,
  categorySearch: categorySearchArgumentsSchema,
  categorySmallSearch: categorySearchArgumentsSchema,
  trendStatistical: categoryTrendArgumentsSchema,
  trendSoldHis: categoryTrendArgumentsSchema,
  trendPrice: categoryTrendArgumentsSchema,
  trendNewItems: categoryTrendArgumentsSchema,
  trendBrandTopBrand: categoryTrendArgumentsSchema,
  trendBrandTopItem: categoryTrendArgumentsSchema,
  trendBrandTopSeller: categoryTrendArgumentsSchema,
  sellerSearch: sellerSearchArgumentsSchema,
  rateInfo: rateInfoArgumentsSchema,
  myUsage: emptyArgumentsSchema,
} satisfies Record<string, z.ZodType>;

export type XprpcToolName = keyof typeof xprpcToolSchemas;

export const xprpcToolNames = Object.freeze(
  Object.keys(xprpcToolSchemas) as XprpcToolName[],
);

export function isXprpcToolName(value: string): value is XprpcToolName {
  return Object.prototype.hasOwnProperty.call(xprpcToolSchemas, value);
}

export function parseXprpcToolArguments<T extends XprpcToolName>(
  toolName: T,
  input: unknown,
): z.output<(typeof xprpcToolSchemas)[T]> {
  if (!isXprpcToolName(toolName)) {
    throw new VisualFlowError("FORBIDDEN", "该市场数据工具未获授权", 403, false);
  }
  const parsed = xprpcToolSchemas[toolName].safeParse(input);
  if (!parsed.success) {
    throw new VisualFlowError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "市场数据工具参数不正确",
      400,
      false,
    );
  }
  return parsed.data as z.output<(typeof xprpcToolSchemas)[T]>;
}
