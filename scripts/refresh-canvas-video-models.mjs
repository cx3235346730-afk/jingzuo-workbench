import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

// Calls only the website's metadata endpoint, which uses the official LibTV CLI.
// It never submits a node, analysis, optimization, retry or generation request.
export async function refreshCanvasVideoModels({ origin = "http://127.0.0.1:3006", fetchImpl = fetch } = {}) {
  const base = new URL(origin);
  if (!['http:', 'https:'].includes(base.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error("只允许刷新本机网站的模型参数。");
  const request = async model => {
    const url = new URL('/api/canvas/models', base);
    url.searchParams.set('kind', 'video');
    url.searchParams.set('refresh', '1');
    if (model) url.searchParams.set('model', model);
    const response = await fetchImpl(url, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(35_000) });
    if (!response.ok) throw new Error(`模型参数读取失败（HTTP ${response.status}）。`);
    return response.json();
  };
  const catalog = await request();
  if (!Array.isArray(catalog.models) || !catalog.models.length || catalog.models.some(model => typeof model.modelKey !== 'string' || !model.modelKey.trim())) throw new Error("视频模型目录为空或格式无效。");
  const keys = [...new Set(catalog.models.map(model => model.modelKey))];
  const failed = [];
  for (const key of keys) {
    try {
      const result = await request(key);
      if (!result.schema?.properties || typeof result.schema.properties !== 'object' || Array.isArray(result.schema.properties)) throw new Error("模型参数响应缺少有效 schema。");
    } catch (error) {
      failed.push({ model: key, error: error instanceof Error ? error.message : '模型参数读取失败。' });
    }
  }
  return { refreshedAt: new Date().toISOString(), total: keys.length, refreshed: keys.length - failed.length, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { origin: { type: 'string', default: 'http://127.0.0.1:3006' } } });
    const summary = await refreshCanvasVideoModels({ origin: values.origin });
    console.log(JSON.stringify(summary));
    if (summary.failed.length) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : '刷新失败，请检查本地网站和 LibTV 授权。');
    process.exitCode = 1;
  }
}
