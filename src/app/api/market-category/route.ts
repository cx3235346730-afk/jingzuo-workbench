export const runtime = "edge";

type CategoryRequest = {
  keyword?: string;
  siteId?: string;
};

type DiscoveryCategory = {
  category_id?: string;
  category_name?: string;
  domain_name?: string;
};

const allowedSites = new Set(["MLM", "MLB", "MLA", "MLC"]);

export async function POST(request: Request) {
  let body: CategoryRequest;
  try {
    body = (await request.json()) as CategoryRequest;
  } catch {
    return Response.json({ ok: false, error: "请求内容不是有效 JSON。" }, { status: 400 });
  }

  const keyword = body.keyword?.trim();
  const siteId = body.siteId?.trim().toUpperCase();
  if (!keyword || !siteId || !allowedSites.has(siteId)) {
    return Response.json({ ok: false, error: "缺少关键词或站点不受支持。" }, { status: 400 });
  }

  const url = new URL(`https://api.mercadolibre.com/sites/${siteId}/domain_discovery/search`);
  url.searchParams.set("q", keyword);
  url.searchParams.set("limit", "3");

  try {
    const response = await fetch(url.toString(), {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    const data = (await response.json()) as DiscoveryCategory[];
    if (!response.ok || !Array.isArray(data)) {
      return Response.json({ ok: false, error: "无法识别相关产品范围。" }, { status: 502 });
    }

    return Response.json({
      ok: true,
      categories: data
        .filter((item) => item.category_id)
        .map((item) => ({
          id: item.category_id,
          name: item.category_name || item.domain_name || "",
        })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "相关产品识别失败。";
    return Response.json({ ok: false, error: message }, { status: 502 });
  }
}
