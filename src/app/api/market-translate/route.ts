export const runtime = "edge";

type TranslateRequest = {
  text?: string;
  texts?: string[];
  siteId?: string;
  target?: string;
  source?: string;
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

function extractTranslation(payload: unknown) {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) return "";
  return payload[0]
    .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
    .join("")
    .trim();
}

async function translateText(text: string, source: string, target: string) {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", source);
  url.searchParams.set("tl", target);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", text);

  const response = await fetch(url.toString(), {
    headers: { accept: "application/json,text/plain,*/*" },
    signal: AbortSignal.timeout(8000),
  });
  const payload = await response.json();
  const translated = extractTranslation(payload);

  if (!response.ok || !translated) throw new Error("自动翻译失败。");
  return translated;
}

export async function POST(request: Request) {
  let body: TranslateRequest;

  try {
    body = (await request.json()) as TranslateRequest;
  } catch {
    return json({ ok: false, error: "请求内容不是有效 JSON。" }, 400);
  }

  const texts = (Array.isArray(body.texts) ? body.texts : body.text ? [body.text] : [])
    .map((text) => text.trim())
    .filter(Boolean)
    .slice(0, 40);
  if (!texts.length) {
    return json({ ok: false, error: "请输入要翻译的内容。" }, 400);
  }

  const requestedTarget = body.target?.trim();
  const target = requestedTarget === "zh-CN" ? "zh-CN" : body.siteId === "MLB" ? "pt" : "es";
  const source = target === "zh-CN" ? "auto" : body.source?.trim() || "zh-CN";

  try {
    const translations = await Promise.all(
      texts.map((text) => translateText(text, source, target).catch(() => text)),
    );

    return json({
      ok: true,
      translated: translations[0],
      translations,
      target,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "自动翻译失败。";
    return json({ ok: false, error: message }, 502);
  }
}
