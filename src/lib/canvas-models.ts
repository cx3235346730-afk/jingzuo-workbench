import { isCanvasGeminiModel } from "./canvas-gemini";

export const generatorKinds = ["text", "image", "video", "audio", "script", "storyboard"] as const;
export type GeneratorKind = typeof generatorKinds[number];
export type CanvasGeneratorKind = GeneratorKind | "video-clip";
export type CanvasParam = string | number | boolean | null | Record<string, unknown> | unknown[];
export type ModelOption = { modelKey: string; modelName: string; description?: string; supportModality?: string };
export const gptCanvasModelPrefix = "backend-gpt:model:";

export function selectedCanvasModel(models: ModelOption[], savedKey?: string) {
  return models.find(model => model.modelKey === savedKey)
    ?? (isCanvasGeminiModel(savedKey) || savedKey?.startsWith(gptCanvasModelPrefix) ? undefined : models[0]);
}

export type ModelSchema = { properties?: Record<string, unknown>; config?: Record<string, unknown>; rules?: unknown[]; settingsRules?: unknown[] };
export type CanvasField = { key: string; label: string; advanced: boolean; component: string; options: { value: CanvasParam; label: string }[]; default?: CanvasParam; min?: number; max?: number; step?: number; maxLength?: number; tips?: string; isDuration?: boolean };
export type CanvasTextReference = { id: string; name: string; text: string };
export type CanvasReference = { id: string; name: string; mimeType: string; source: string };
export type ShotRow = { id: string; shotNumber: number; durationSeconds: number; plotDescription: string; imageGenerationPrompt: string; videoMotionPrompt: string; dialogue: string; [key: string]: unknown };
export type TimelineClip = { id: string; sourceNodeId: string; type: "video" | "audio"; startTime: number; duration: number; sourceOffset: number; sourceDuration?: number; decibel?: number };
export const modeLabels: Record<string, string> = { text2video: "文生视频", singleImage2video: "单图生视频", frames2video: "首尾帧", image2video: "多图参考", video2video: "参考视频", videoExtend2video: "视频续写", videoEdit2video: "视频编辑", audio2video: "音频驱动", mixed2video: "全能参考", text2image: "文生图", image2image: "图生图", text2text: "文本创作", image2text: "图片理解", video2text: "视频理解", text2audio: "文本转音频", text2music: "器乐配乐", image2audio: "图片转音频", audio2audio: "音频参考", "script-generate": "脚本生成" };
export function object(value: unknown): Record<string, unknown> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function configKeys(value: unknown, mode: string): string[] { const list = Array.isArray(value) ? value : object(value)[mode]; return Array.isArray(list) ? list.flatMap(key => typeof key === "string" ? [key] : configKeys(object(key).fields, mode)) : []; }
function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
export function normalizeCanvasDuration(field: CanvasField, input: number): number {
  const fallback = finiteNumber(field.default) ?? field.min ?? 0;
  const min = field.min ?? 0;
  const step = field.step && field.step > 0 ? field.step : 1;
  const maximum = field.max ?? Infinity;
  const max = Number.isFinite(maximum) ? min + Math.floor((maximum - min) / step + 1e-9) * step : maximum;
  const value = Math.min(max, Math.max(min, Number.isFinite(input) ? input : fallback));
  return Number(Math.min(max, min + Math.round((value - min) / step) * step).toFixed(6));
}
export function getCanvasDurationLimit(field: CanvasField): number | undefined {
  if (!field.isDuration) return undefined;
  const values = field.options.flatMap(option => { const value = finiteNumber(option.value); return value !== undefined && value > 0 ? [value] : []; });
  return values.length ? Math.max(...values) : field.max !== undefined && field.max > 0 ? normalizeCanvasDuration(field, field.max) : undefined;
}
export function getCanvasModes(schema: ModelSchema, kind: GeneratorKind): string[] {
  const items = object(object(schema.properties?.modeType).items);
  const modes = Object.keys(items).filter(key => !Array.isArray(items[key]) || Number(items[key][1]) > 0 || key.startsWith("text"));
  const generate = object(schema.config?.generateTypes);
  const pure = kind === "video" ? "text2video" : kind === "image" ? "text2image" : kind === "text" ? "text2text" : kind === "audio" ? ("text2music" in items ? "text2music" : "text2audio") : "script-generate";
  if ((kind !== "video" || typeof generate.text === "number") && !modes.includes(pure)) modes.unshift(pure);
  return modes.length ? modes : [pure];
}
export function inferCanvasMode(schema: ModelSchema, kind: GeneratorKind, refs: CanvasReference[]) {
  const modes = getCanvasModes(schema, kind);
  if (!refs.length) return modes[0];
  const image = refs.filter(ref => ref.mimeType.startsWith("image/")).length;
  const video = refs.filter(ref => ref.mimeType.startsWith("video/")).length;
  const audio = refs.filter(ref => ref.mimeType.startsWith("audio/")).length;
  const candidates = video ? [...(image || audio ? ["mixed2video"] : []), "video2text", "video2video", "videoEdit2video", "videoExtend2video", "mixed2video"] : audio ? [...(image ? ["mixed2video"] : []), "audio2audio", "audio2video", "mixed2video"] : [...(image === 1 ? ["singleImage2video"] : []), "image2image", "image2text", "image2audio", "image2video", "frames2video", "mixed2video"];
  const items = object(object(schema.properties?.modeType).items);
  return candidates.find(mode => {
    if (!modes.includes(mode)) return false;
    const bounds = items[mode]; const count = mode.startsWith("mixed") ? refs.length : mode.startsWith("video") ? video : mode.startsWith("audio") ? audio : image;
    return !Array.isArray(bounds) || count >= Number(bounds[0]) && count <= Number(bounds[1]);
  }) ?? modes.find(mode => !mode.startsWith("text")) ?? modes[0];
}
export function getCanvasFields(schema: ModelSchema, mode: string, params: Record<string, CanvasParam> = {}, refs: CanvasReference[] = []): CanvasField[] {
  const props = schema.properties ?? {};
  const basic = configKeys(schema.config?.settings, mode);
  const advanced = configKeys(schema.config?.advancedSettings, mode);
  const keys = [...new Set([...basic, ...advanced, ...(props.count ? ["count"] : [])])];
  const overrides: Record<string, Record<string, unknown>> = {};
  for (const value of schema.settingsRules ?? []) {
    const rule = object(value); const when = object(rule.when); const input = object(rule.inputWhen);
    const matches = Object.entries(when).every(([key, value]) => (key === "modeType" ? mode : params[key]) === value) && Object.entries(input).every(([key, value]) => { const count = refs.filter(ref => ref.mimeType.startsWith(`${key.replace("List", "")}/`)).length; return value === "notEmpty" ? count > 0 : value === "empty" ? count === 0 : true; });
    if (matches) for (const [key, override] of Object.entries(object(rule.override))) overrides[key] = { ...overrides[key], ...object(override) };
  }
  return keys.map(key => {
    const raw: Record<string, unknown> = key === "count" && Array.isArray(props.count) ? { enum: props.count, displayName: "生成数量", default: props.count[0] } : key === "enablePromptOptimization" ? { component: "switch", displayName: "提示词优化", default: false } : object(props[key]);
    // Some models change duration/quality bounds with the selected resolution or mode.
    const override = object(object(raw)[mode]);
    const dependent = Object.values(params).map(value => object(raw[String(value)])).find(value => Object.keys(value).length);
    const field: Record<string, unknown> = { ...raw, ...override, ...dependent, ...overrides[key] };
    const options = Array.isArray(field.enum) ? field.enum.map(value => {
      const item = object(value); return { value: (item.value ?? value) as CanvasParam, label: String(item.displayName ?? item.label ?? item.value ?? value) };
    }) : [];
    return { key, label: String(field.displayName ?? key), advanced: advanced.includes(key), component: String(field.component ?? (options.length ? "select" : "input")), options, default: (field.component === "voiceCard" ? object(field.default).voiceId : field.default) as CanvasParam | undefined, min: finiteNumber(field.min), max: finiteNumber(field.max), step: finiteNumber(field.step), maxLength: typeof field.maxLength === "number" && field.maxLength > 0 ? field.maxLength : undefined, tips: typeof field.tips === "string" ? field.tips : undefined, isDuration: field.originalField === "duration" || /duration/i.test(key) || /时长|duration/i.test(String(field.displayName ?? "")) };
  });
}
export function normalizeCanvasParams(schema: ModelSchema, mode: string, params: Record<string, CanvasParam>, refs: CanvasReference[] = []) {
  const normalize = (input: Record<string, CanvasParam>) => {
    const normalized: Record<string, CanvasParam> = {};
    for (const field of getCanvasFields(schema, mode, input, refs)) {
      let value = input[field.key] ?? field.default;
      if (field.options.length && !field.options.some(option => JSON.stringify(option.value) === JSON.stringify(value))) value = field.options.find(option => JSON.stringify(option.value) === JSON.stringify(field.default))?.value ?? field.options[0].value;
      if (field.isDuration && !field.options.length && (field.min !== undefined || typeof field.default === "number")) value = normalizeCanvasDuration(field, finiteNumber(value) ?? NaN);
      else if (typeof value === "number") value = Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, value));
      if (value !== undefined) normalized[field.key] = value;
    }
    return normalized;
  };
  // Re-evaluate bounds after resolution and other controlling defaults resolve.
  return normalize(normalize(params));
}
export function validateCanvasInputs(schema: ModelSchema, kind: GeneratorKind, mode: string, prompt: string, refs: CanvasReference[]) {
  if (!getCanvasModes(schema, kind).includes(mode)) return "所选模型不支持此生成模式。";
  const counts = { image: refs.filter(r => r.mimeType.startsWith("image/")).length, video: refs.filter(r => r.mimeType.startsWith("video/")).length, audio: refs.filter(r => r.mimeType.startsWith("audio/")).length };
  const bounds = object(object(schema.properties?.modeType).items)[mode];
  const total = mode.startsWith("mixed") ? refs.length : mode.startsWith("video") ? counts.video : mode.startsWith("audio") ? counts.audio : mode.startsWith("text") || mode === "script-generate" ? 0 : counts.image;
  if (Array.isArray(bounds) && (total < Number(bounds[0]) || total > Number(bounds[1]))) return `${modeLabels[mode] ?? mode}需要 ${bounds[0]}–${bounds[1]} 个参考素材，当前为 ${total} 个。`;
  if (mode.startsWith("text") && refs.length) return "当前是纯文本生成模式，请切换参考模式或移除媒体参考。";
  if ((mode.startsWith("image") || mode === "frames2video" || mode === "singleImage2video") && (counts.video || counts.audio)) return "此模式只接受图片参考，请切换全能参考或移除其他素材。";
  if (mode.startsWith("video") && counts.audio) return "此模式不接受音频参考，请切换全能参考。";
  const mixed = { ...object(schema.properties?.mixed2videoConfig), ...object(object(schema.properties?.modeType)[`${mode}Config`]) };
  if (mode === "mixed2video" || mode === "videoEdit2video") for (const type of ["image", "video", "audio"] as const) {
    const max = mixed[`${type}Max`]; if (typeof max === "number" && counts[type] > max) return `${type === "image" ? "图片" : type === "video" ? "视频" : "音频"}参考最多 ${max} 个。`;
  }
  if (counts.video && typeof mixed.imageMaxWithVideo === "number" && counts.image > mixed.imageMaxWithVideo) return `包含视频时最多可引用 ${mixed.imageMaxWithVideo} 张图片。`;
  const present: Record<string, boolean> = { prompt: Boolean(prompt.trim()), image: counts.image > 0, video: counts.video > 0, audio: counts.audio > 0, media: refs.length > 0 };
  const rules = schema.rules ?? [{ require: kind === "audio" || kind === "text" || kind === "script" || kind === "storyboard" ? ["prompt"] : ["prompt", "media"], mode: "any" }];
  for (const value of rules) {
    const rule = object(value);
    if (Array.isArray(rule.forModeTypes) && rule.forModeTypes.length && !rule.forModeTypes.includes(mode)) continue;
    if (Array.isArray(rule.whenHas) && !rule.whenHas.every(key => present[String(key)])) continue;
    if (!Array.isArray(rule.require) || !rule.require.length) continue;
    const checks = rule.require.map(key => present[String(key)] ?? false);
    if (!(rule.mode === "any" ? checks.some(Boolean) : checks.every(Boolean))) return String(rule.message ?? "请补充提示词及当前模型要求的参考素材。");
  }
  // tool_spec prompt.maxLength describes an input UI, not a verified service
  // limit. Preserve the full prompt and let generation report model limits.
  return "";
}
export function canvasCliParams(schema: ModelSchema, mode: string, params: Record<string, CanvasParam>, refs: CanvasReference[] = []) {
  const values = normalizeCanvasParams(schema, mode, params, refs);
  return Object.entries(values).map(([key, value]) => [String(object(schema.properties?.[key]).originalField ?? key), value] as const);
}
export function normalizeShotRows(rows: unknown): ShotRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 100).map((value, index) => {
    const row = object(value); return { ...row, id: String(row.id ?? row.hiddenUuid ?? `shot-${index + 1}`), shotNumber: index + 1, durationSeconds: Math.min(15, Math.max(1, Number(row.durationSeconds) || 5)), plotDescription: String(row.plotDescription ?? ""), imageGenerationPrompt: String(row.imageGenerationPrompt ?? ""), videoMotionPrompt: String(row.videoMotionPrompt ?? ""), dialogue: String(row.dialogue ?? "") };
  });
}
export function validateTimeline(clips: TimelineClip[]) {
  if (!clips.length) return "请连接视频或音频，并添加到时间线。";
  for (const clip of clips) {
    if (!clip.sourceNodeId || ![clip.startTime, clip.duration, clip.sourceOffset].every(Number.isFinite) || clip.startTime < 0 || clip.duration <= 0 || clip.sourceOffset < 0) return "时间线的开始时间、素材起点和时长无效。";
    if (clip.sourceDuration !== undefined && clip.sourceOffset + clip.duration > clip.sourceDuration + .01) return "片段超出了原素材时长。";
    if (clip.decibel !== undefined && (!Number.isFinite(clip.decibel) || clip.decibel < -60 || clip.decibel > 20)) return "音轨增益应在 -60 到 20 dB 之间。";
  }
  return "";
}
