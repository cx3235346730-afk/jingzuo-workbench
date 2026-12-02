import { getCanvasDurationLimit, getCanvasFields, normalizeCanvasDuration, normalizeCanvasParams, type CanvasField, type CanvasParam, type CanvasReference, type ModelSchema } from "./canvas-models";
import { parseCanvasPreviewRatio } from "./canvas-preview-ratio";

export type CanvasVideoFieldKind = "ratio" | "quality" | "duration" | "audio" | "count" | "other";

export function getCanvasVideoFieldKind(field: CanvasField): CanvasVideoFieldKind {
  const name = `${field.key} ${field.label}`;
  if (field.isDuration) return "duration";
  if (/ratio|比例|画幅/i.test(name)) return "ratio";
  if (/resolution|quality|清晰度|分辨率|画质|品质/i.test(name)) return "quality";
  if (/enable.?sound|generate.?audio|生成音频|生成声音/i.test(name)) return "audio";
  if (/count|数量/i.test(name)) return "count";
  return "other";
}

/** Resolve provider-specific wire values after applying quality-dependent constraints. */
export function defaultCanvasVideoParams(schema: ModelSchema, mode: string, refs: CanvasReference[]) {
  let params = normalizeCanvasParams(schema, mode, {}, refs);
  if (schema.config && "symphonyEnabled" in schema.config) return params;
  for (let pass = 0; pass < 3; pass++) {
    for (const field of getCanvasFields(schema, mode, params, refs)) {
      const kind = getCanvasVideoFieldKind(field);
      if (kind === "ratio") {
        const option = field.options.find(item => (parseCanvasPreviewRatio(item.value) ?? parseCanvasPreviewRatio(item.label)) === "9 / 16");
        if (option) params[field.key] = option.value;
      } else if (kind === "quality") {
        const ranked = field.options.map(option => {
          const text = `${option.label} ${String(option.value)}`.toLowerCase();
          const match = text.match(/(\d+(?:\.\d+)?)\s*(k|p)/);
          const score = match ? Number(match[1]) * (match[2] === "k" ? 1000 : 1) : /低|low|standard|标清/.test(text) ? 1 : /中|medium|hd|高清/.test(text) ? 2 : /高|high|ultra/.test(text) ? 3 : undefined;
          return { option, score };
        }).filter((item): item is { option: typeof field.options[number]; score: number } => item.score !== undefined);
        ranked.sort((a, b) => a.score - b.score);
        if (ranked.length) params[field.key] = ranked[0].option.value;
      } else if (kind === "duration" && !/reference|source|参考|素材|片段/i.test(`${field.key} ${field.label}`)) {
        const numeric = field.options.map(option => ({ option, seconds: Number(String(option.value).match(/^(\d+(?:\.\d+)?)\s*(?:s|秒)?$/i)?.[1] ?? String(option.label).match(/^(\d+(?:\.\d+)?)\s*(?:s|秒)?$/i)?.[1]) })).filter(item => Number.isFinite(item.seconds) && item.seconds > 0).sort((a, b) => b.seconds - a.seconds);
        if (numeric.length) params[field.key] = numeric[0].option.value;
        else if (!field.options.length && getCanvasDurationLimit(field) !== undefined) params[field.key] = normalizeCanvasDuration(field, getCanvasDurationLimit(field)!);
      }
    }
    params = normalizeCanvasParams(schema, mode, params, refs);
  }
  return params;
}

type SavedSettings = {
  kind: string; modelKey?: string; videoModel?: string; generationParams?: Record<string, CanvasParam>;
  videoDuration?: string; videoRatio?: string; videoQuality?: string;
};

export function savedCanvasModelKey(data: SavedSettings) {
  return data.modelKey || (data.kind === "video" ? data.videoModel : undefined);
}

/** Older video drafts store display values (such as "15s") outside the model parameters. */
export function savedCanvasParams(data: SavedSettings, schema: ModelSchema, mode: string, refs: CanvasReference[]) {
  if (data.generationParams || data.kind !== "video") return data.generationParams ?? {};
  const params: Record<string, CanvasParam> = {};
  for (const field of getCanvasFields(schema, mode, {}, refs)) {
    const kind = getCanvasVideoFieldKind(field);
    const raw = kind === "ratio" ? data.videoRatio : kind === "duration" ? data.videoDuration : kind === "quality" ? data.videoQuality : undefined;
    if (!raw) continue;
    const normalize = (value: unknown) => {
      const text = String(value).trim().toLowerCase();
      return kind === "duration" ? text.replace(/\s*(?:s|秒)$/, "") : text;
    };
    const value = normalize(raw);
    const option = field.options.find(item => normalize(item.value) === value || normalize(item.label) === value);
    if (option) params[field.key] = option.value;
    else if (!field.options.length && kind === "duration" && value && Number.isFinite(Number(value))) params[field.key] = Number(value);
    else if (!field.options.length && kind !== "duration") params[field.key] = raw;
  }
  return params;
}

export function getCanvasVideoFieldOptions(field: CanvasField) {
  if (field.options.length) return field.options;
  if (field.component !== "switch") return [];
  if (typeof field.default === "number") return [{ value: 1, label: "开启" }, { value: 0, label: "关闭" }];
  if (field.default === undefined || typeof field.default === "boolean") return [{ value: true, label: "开启" }, { value: false, label: "关闭" }];
  return [];
}

export function getCanvasVideoDurationDomain(field: CanvasField) {
  if (!field.isDuration) return undefined;
  if (field.options.length) {
    const options = field.options.map(option => ({ ...option, seconds: Number(option.value) }));
    // Auto/reference-driven values are choices, not invented numeric durations.
    if (options.some(option => !["number", "string"].includes(typeof option.value) || !Number.isFinite(option.seconds) || option.seconds <= 0)) return undefined;
    options.sort((a, b) => a.seconds - b.seconds);
    return { min: options[0].seconds, max: options.at(-1)!.seconds, step: 1, options };
  }
  const max = getCanvasDurationLimit(field);
  if (field.min === undefined || max === undefined || field.min > max) return undefined;
  return { min: field.min, max, step: field.step && field.step > 0 ? field.step : 1, options: [] };
}

export function normalizeCanvasVideoDuration(field: CanvasField, input: number): CanvasParam {
  const domain = getCanvasVideoDurationDomain(field);
  if (!domain) return field.default ?? input;
  const fallback = Number(field.default ?? domain.min);
  const value = Number.isFinite(input) ? input : Number.isFinite(fallback) ? fallback : domain.min;
  if (domain.options.length) return domain.options.reduce((best, option) => Math.abs(option.seconds - value) < Math.abs(best.seconds - value) ? option : best).value;
  return normalizeCanvasDuration(field, value);
}
