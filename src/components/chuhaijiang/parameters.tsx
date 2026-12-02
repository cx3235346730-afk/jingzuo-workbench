"use client";

import type { ToolSchema } from "@/lib/chuhaijiang/tools";

export const fieldLabels: Record<string, string> = {
  country: "目标市场", entity: "查询对象", keyword: "关键词", action: "操作", type: "任务类型", category: "类目",
  filters: "筛选条件", limit: "每次返回数量", offset: "跳过条数", sort: "排序方式", relation: "关联内容", id: "对象 ID",
  page: "页码", page_size: "每页数量", params: "任务参数", start_date: "开始日期", end_date: "结束日期",
  task_id: "任务 ID", prompt: "创作要求", model: "模型", file_name: "文件名", platform_account_id: "账号 ID",
  title: "标题", text: "正文", name: "名称", image_url: "图片地址", video_url: "视频地址", marketplace: "Amazon 站点",
};
export const countries: Record<string, string> = { us:"美国", gb:"英国", mx:"墨西哥", br:"巴西", de:"德国", es:"西班牙", fr:"法国", it:"意大利", jp:"日本", id:"印度尼西亚", my:"马来西亚", ph:"菲律宾", sg:"新加坡", th:"泰国", vn:"越南" };
const labels: Record<string, string> = { products:"商品", creators:"达人", videos:"视频", sellers:"店铺", ads:"广告", lives:"直播", creatives:"广告素材", reviews:"评价", similar:"相似对象", list:"列表", detail:"详情", products_top_selling:"商品销量榜", products_most_promoted:"商品热推榜", products_new_arrivals:"商品新品榜", creators_growth:"达人涨粉榜", sellers_top_selling:"店铺销量榜" };
export const optionLabel = (key: string, value: unknown) => (key === "country" ? countries : labels)[String(value)] ?? String(value);

function merge(left: ToolSchema, right: ToolSchema): ToolSchema {
  return { ...left, ...right, properties: { ...left.properties, ...right.properties }, required: [...new Set([...(left.required ?? []), ...(right.required ?? [])])] };
}
function choices(schema: ToolSchema) {
  return (schema.oneOf ?? schema.anyOf ?? []).filter(part => part.type !== "null");
}
function fixed(schema: ToolSchema) {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum?.length === 1) return schema.enum[0];
}
export function resolvedSchema(schema: ToolSchema, value: Record<string, unknown>): ToolSchema {
  let base = (schema.allOf ?? []).reduce(merge, schema);
  const options = choices(base);
  if (!options.length) return base;
  if (options.length === 1) return merge(base, options[0]);
  const discriminator = ["action", "type", "entity"].find(key =>
    options.every(option => fixed(option.properties?.[key] ?? {}) !== undefined));
  if (!discriminator) return base;
  const branch = options.find(option => fixed(option.properties?.[discriminator] ?? {}) === value[discriminator]);
  if (branch) base = merge(base, branch);
  return { ...base, properties: { ...base.properties,
    [discriminator]: { type: "string", enum: options.map(option => fixed(option.properties?.[discriminator] ?? {})) } },
    required: [...new Set([discriminator, ...(base.required ?? [])])] };
}

export function Parameters({ schema, value, onChange, depth = 0 }: {
  schema: ToolSchema; value: Record<string, unknown>; onChange: (next: Record<string, unknown>) => void; depth?: number;
}) {
  const resolved = resolvedSchema(schema, value);
  const fields = Object.entries(resolved.properties ?? {});
  function update(key: string, next: unknown) {
    const draft = { ...value };
    if (next === undefined || next === "") delete draft[key]; else draft[key] = next;
    if (["action", "type", "entity"].includes(key) && choices(schema).length) {
      const allowed = resolvedSchema(schema, draft).properties ?? {};
      for (const field of Object.keys(draft)) if (!(field in allowed) || field === "params" || field === "filters") delete draft[field];
    }
    onChange(draft);
  }
  function field([key, raw]: [string, ToolSchema]) {
    const variants = choices(raw);
    const spec = variants.length === 1 ? merge(raw, variants[0]) : raw;
    const required = resolved.required?.includes(key);
    const label = fieldLabels[key] ?? spec.title ?? key;
    const name = label + (required ? " *" : "");
    if ((spec.type === "object" || spec.properties) && spec.properties && depth < 2) {
      return <fieldset key={key}><legend>{name}</legend><Parameters schema={spec} value={(value[key] as Record<string, unknown>) ?? {}} onChange={item => update(key, Object.keys(item).length ? item : undefined)} depth={depth + 1} /></fieldset>;
    }
    const current = value[key];
    if (spec.enum || spec.const !== undefined) {
      const options = spec.enum ?? [spec.const];
      return <label key={key}>{name}<select required={required} value={String(current ?? "")} onChange={e => update(key, options.find(item => String(item) === e.target.value))}>
        <option value="">请选择</option>{options.map(item => <option key={String(item)} value={String(item)}>{optionLabel(key, item)}</option>)}</select></label>;
    }
    if (spec.type === "boolean") return <label key={key}>{name}<select required={required} value={String(current ?? "")} onChange={e => update(key, e.target.value === "" ? undefined : e.target.value === "true")}><option value="">使用默认值</option><option value="true">是</option><option value="false">否</option></select></label>;
    if (spec.type === "number" || spec.type === "integer") return <label key={key}>{name}<input type="number" step={spec.type === "integer" ? 1 : "any"} min={spec.minimum} max={spec.maximum} required={required} value={String(current ?? "")} onChange={e => update(key, e.target.value === "" ? undefined : Number(e.target.value))} /></label>;
    if (spec.type === "string") return <label key={key}>{name}<input required={required} minLength={spec.minLength} maxLength={spec.maxLength} value={String(current ?? "")} title={spec.description} onChange={e => update(key, e.target.value)} /></label>;
    return <label key={key}>{name}<textarea aria-label={name} required={required} defaultValue={current === undefined ? "" : JSON.stringify(current, null, 2)} placeholder={spec.type === "array" ? '["…"]' : '{ }'} onChange={e => {
      const input = e.currentTarget; try { const parsed: unknown = input.value.trim() ? JSON.parse(input.value) : undefined; input.setCustomValidity(""); update(key, parsed); } catch { input.setCustomValidity("请输入有效 JSON"); }
    }} /></label>;
  }
  const basic = fields.filter(([key]) => resolved.required?.includes(key) || ["entity", "country", "keyword", "action", "type", "params"].includes(key));
  const optional = fields.filter(entry => !basic.includes(entry));
  return <><div className="chj-fields">{basic.map(field)}</div>{optional.length > 0 && <details><summary>更多参数</summary><div className="chj-fields">{optional.map(field)}</div></details>}</>;
}
