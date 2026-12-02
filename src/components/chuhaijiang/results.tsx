import { useState } from "react";

const names: Record<string, string> = { title: "标题", name: "名称", product_name: "商品名称", product_title: "商品标题", creator_name: "达人", author_name: "作者", id: "ID", product_id: "商品 ID", creator_id: "达人 ID", price: "价格", sales: "销量", sales_30d: "近 30 天销量", sold_30d: "近 30 天销量", gmv_30d: "近 30 天成交额", gmv: "成交额", likes: "点赞", followers: "粉丝数", status: "状态", task_id: "任务 ID", message: "说明", share_url: "查看原文", url: "链接", total: "总数", data: "数据", list: "列表", items: "结果" };
const label = (key: string) => names[key] ?? key;
function scalar(value: unknown) {
  if (typeof value === "string" && /^https?:\/\//i.test(value)) return <a href={value} target="_blank" rel="noreferrer">打开链接</a>;
  if (value === true) return "是";
  if (value === false) return "否";
  return String(value ?? "—");
}
function findRows(value: unknown, depth = 0): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && depth < 4) {
    const record = value as Record<string, unknown>;
    for (const key of ["list", "items", "results", "products", "creators", "videos", "records", "accounts", "data", "result"]) {
      const rows = findRows(record[key], depth + 1);
      if (rows) return rows;
    }
  }
}
export function Results({ data }: { data: unknown }) {
  const rows = findRows(data);
  const records = rows?.filter((row): row is Record<string, unknown> => !!row && typeof row === "object" && !Array.isArray(row));
  const columns = records?.length ? [...new Set(records.flatMap(row => Object.keys(row).filter(key => row[key] != null && typeof row[key] !== "object")))].sort((a, b) => Number(b in names) - Number(a in names)).slice(0, 7) : [];
  return <section className="chj-output" aria-live="polite"><h3>执行结果{rows && <small> · 本次 {rows.length} 条</small>}</h3>
    {rows?.length === 0 ? <p>本次查询没有匹配记录。</p> : records?.length && columns.length ? <div className="chj-scroll"><table><thead><tr>{columns.map(key => <th key={key}>{label(key)}</th>)}</tr></thead><tbody>{records.map((row, index) => <tr key={index}>{columns.map(key => <td key={key}>{scalar(row[key])}</td>)}</tr>)}</tbody></table></div> :
    typeof data === "object" && data !== null ? <dl>{Object.entries(data).filter(([, v]) => typeof v !== "object").slice(0, 12).map(([key,v]) => <div key={key}><dt>{label(key)}</dt><dd>{scalar(v)}</dd></div>)}</dl> : <p>{scalar(data)}</p>}
    <details open={!!data && !rows && typeof data === "object" && !Object.values(data).some(value => value !== null && typeof value !== "object")}><summary>完整返回数据</summary><pre>{JSON.stringify(data, null, 2)}</pre></details>
  </section>;
}

export function ProfitCalculator() {
  const [values, setValues] = useState(["", "", "", "", ""]);
  const [price, cost, shipping, fees, returns] = values.map(Number);
  const valid = values.slice(0, 3).every(value => value.trim() !== "") && [price, cost, shipping, fees, returns].every(n => Number.isFinite(n) && n >= 0) && price > 0 && fees < 100;
  const net = price * (1 - fees / 100) - cost - shipping - returns;
  return <section><h3>单件利润测算</h3><p>售价与成本请使用同一币种。退货损失按每笔订单的预期金额计入。</p><div className="chj-fields">{["售价", "采购成本", "物流成本", "平台及达人费率（%）", "平均退货损失"].map((field, index) => <label key={field}>{field}<input type="number" min="0" step="any" value={values[index]} onChange={e => setValues(values.map((v, i) => i === index ? e.target.value : v))} /></label>)}</div>
    {valid && <dl aria-live="polite"><div><dt>预估单件利润</dt><dd>{net.toFixed(2)}</dd></div><div><dt>利润率</dt><dd>{(net / price * 100).toFixed(1)}%</dd></div><div><dt>保本售价</dt><dd>{((cost + shipping + returns) / (1 - fees / 100)).toFixed(2)}</dd></div></dl>}</section>;
}
