import { validImageUrl } from "@/lib/visualflow/market-analysis";

const PRODUCT_IMAGE_KEYS = new Set([
  "gallery",
  "galleryimages",
  "imagegallery",
  "images",
  "itemimages",
  "itempictures",
  "mainimages",
  "pictures",
  "productimages",
]);

const IMAGE_VALUE_KEYS = new Set([
  "contenturl",
  "image",
  "imageurl",
  "original",
  "secureurl",
  "secure_url",
  "source",
  "src",
  "thumbnail",
  "url",
]);

function decodedText(value: string) {
  return value
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#x2F;/gi, "/");
}

export function buildMercadoLibreTranslateUrl(
  sourceUrl: URL,
  sourceLanguage: "es" | "pt",
) {
  const translatedHost = `${sourceUrl.hostname.replaceAll(".", "-")}.translate.goog`;
  const translatedUrl = new URL(`https://${translatedHost}${sourceUrl.pathname}`);
  translatedUrl.searchParams.set("_x_tr_sl", sourceLanguage);
  translatedUrl.searchParams.set("_x_tr_tl", "en");
  translatedUrl.searchParams.set("_x_tr_hl", "en");
  return translatedUrl;
}

export function normalizeMercadoLibreProductImageUrl(value: string) {
  const normalized = validImageUrl(decodedText(value).trim());
  if (!normalized) return "";
  const url = new URL(normalized);
  if (/frontend-assets|navigation|logo|sprite|favicon/i.test(url.pathname)) return "";
  if (!/(?:\/|_)D_(?:[A-Z0-9]+_)*\d{5,}-[A-Z]{3,4}\d+_\d{6}-(?:F|I|O|V)(?:[.-])/i.test(url.pathname)) {
    return "";
  }
  return normalized;
}

function imageIdentity(url: string) {
  const match = url.match(/(\d{5,}-[A-Z]{3,4}\d+_\d{6})-(?:F|I|O|V)(?:[.-])/i);
  return match?.[1]?.toUpperCase() ?? url;
}

function collectTextUrls(text: string, add: (url: string) => void) {
  const clean = decodedText(text);
  for (const candidate of clean.match(/https?:\/\/[^\s"'<>\\]+/gi) ?? []) {
    add(candidate.replace(/[),.;\]}]+$/, ""));
  }
}

export function extractHighResolutionMercadoLibreImages(text: string, maxItems = 40) {
  const ordered = new Map<string, string>();
  const clean = decodedText(text);
  const matches = clean.matchAll(
    /https:\/\/http2\.mlstatic\.com\/D_NQ_NP_2X_\d+-[A-Z]{3,4}\d+_\d{6}-F-[^"'<> )]+?\.(?:avif|jpe?g|png|webp)/gi,
  );

  for (const match of matches) {
    if (ordered.size >= maxItems) break;
    const url = normalizeMercadoLibreProductImageUrl(match[0]);
    if (!url) continue;
    const identity = imageIdentity(url);
    if (!ordered.has(identity)) ordered.set(identity, url);
  }

  return [...ordered.values()];
}

function normalizedKey(value: string) {
  return value.replace(/[^a-z0-9]/gi, "").toLowerCase();
}

function productGalleryRegion(html: string, galleryStart: number) {
  const divTag = /<\/?div\b[^>]*>/gi;
  divTag.lastIndex = galleryStart;
  let depth = 0;
  let foundOpeningTag = false;

  for (const match of html.matchAll(divTag)) {
    if (match.index - galleryStart > 500_000) break;
    if (/^<div\b/i.test(match[0])) {
      depth += 1;
      foundOpeningTag = true;
      continue;
    }
    if (!foundOpeningTag) continue;
    depth -= 1;
    if (depth === 0) {
      return html.slice(galleryStart, match.index + match[0].length);
    }
  }

  return html.slice(galleryStart, galleryStart + 120_000);
}

export function extractProductGalleryImages(value: unknown, maxItems = 40) {
  const ordered = new Map<string, string>();
  const seen = new Set<unknown>();

  const add = (candidate: string) => {
    if (ordered.size >= maxItems) return;
    const url = normalizeMercadoLibreProductImageUrl(candidate);
    if (!url) return;
    const identity = imageIdentity(url);
    if (!ordered.has(identity)) ordered.set(identity, url);
  };

  const walk = (node: unknown, priorityOnly = false) => {
    if (node == null || ordered.size >= maxItems) return;
    if (typeof node === "object") {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (typeof node === "string") {
      const clean = node.trim();
      if ((clean.startsWith("{") || clean.startsWith("[")) && clean.length < 1_000_000) {
        try {
          walk(JSON.parse(clean), priorityOnly);
          return;
        } catch {
          // Plain text responses are scanned below.
        }
      }
      collectTextUrls(clean, add);
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 200).forEach((child) => walk(child, priorityOnly));
      return;
    }
    if (typeof node !== "object") return;

    const entries = Object.entries(node as Record<string, unknown>);
    for (const [key, child] of entries) {
      const normalized = normalizedKey(key);
      if (PRODUCT_IMAGE_KEYS.has(normalized)) walk(child, true);
      else if (priorityOnly && IMAGE_VALUE_KEYS.has(normalized)) walk(child, true);
    }
    if (!priorityOnly) {
      for (const [, child] of entries) walk(child, false);
    }
  };

  walk(value);
  return [...ordered.values()];
}

export function extractGalleryImagesFromHtml(html: string, maxItems = 40) {
  const galleryStart = html.search(
    /<div\b[^>]*class\s*=\s*(["'])[^"']*\bui-pdp-gallery\b[^"']*\1[^>]*>/i,
  );
  if (galleryStart >= 0) {
    const galleryHtml = productGalleryRegion(html, galleryStart);
    const indexedImages = [...galleryHtml.matchAll(/<[^>]*\bdata-(?:zoom|index)\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>/gi)]
      .map((match) => {
        const tag = match[0];
        const zoom = tag.match(/\bdata-zoom\s*=\s*(["'])(.*?)\1/i)?.[2] ?? "";
        const index = Number(tag.match(/\bdata-index\s*=\s*(["'])(\d+)\1/i)?.[2]);
        return { index, url: decodedText(zoom) };
      })
      .filter((image) => image.url && Number.isInteger(image.index))
      .sort((left, right) => left.index - right.index);
    const indexed = new Map<number, string>();
    for (const image of indexedImages) {
      if (!indexed.has(image.index)) indexed.set(image.index, image.url);
    }

    const galleryImages = extractProductGalleryImages(
      [...indexed.values()],
      maxItems,
    );
    if (galleryImages.length > 0) return galleryImages;

    const unindexedGalleryImages = extractProductGalleryImages(galleryHtml, maxItems);
    if (unindexedGalleryImages.length > 0) return unindexedGalleryImages;
  }

  const highResolutionImages = extractHighResolutionMercadoLibreImages(html, maxItems);
  if (highResolutionImages.length > 0) return highResolutionImages;

  const candidates: string[] = [];
  collectTextUrls(html, (url) => candidates.push(url));
  return extractProductGalleryImages(candidates, maxItems);
}

export function extractReportedImageCount(value: unknown): number | null {
  const seen = new Set<unknown>();
  let count: number | null = null;

  const walk = (node: unknown) => {
    if (node == null || count != null) return;
    if (typeof node === "object") {
      if (seen.has(node)) return;
      seen.add(node);
    }
    if (typeof node === "string") {
      const clean = decodedText(node);
      const match = clean.match(
        /(?:图片数量|展示图数量|image\s*count|picture\s*count|cantidad\s+de\s+im[aá]genes|quantidade\s+de\s+imagens)\s*[:：]?\s*(\d{1,3})/i,
      );
      if (match) count = Number(match[1]);
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 200).forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (/^(?:image|picture)[_-]?count$/i.test(key) && Number.isFinite(Number(child))) {
        count = Number(child);
        return;
      }
      walk(child);
    }
  };

  walk(value);
  return count && count > 0 ? Math.min(count, 100) : null;
}

export function mergeProductGalleryImages(sources: unknown[], maxItems = 40) {
  return extractProductGalleryImages(sources, maxItems);
}
