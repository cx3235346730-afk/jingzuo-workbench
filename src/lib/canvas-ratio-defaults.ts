import { getCanvasFields, normalizeCanvasParams, type CanvasField, type CanvasParam, type CanvasReference, type ModelSchema } from "./canvas-models";
import { parseCanvasPreviewRatio } from "./canvas-preview-ratio";

export type CanvasDefaultRatio = "auto" | "9:16";
export const CANVAS_AUTO_IMAGE_RATIO = "__canvas_auto_image_ratio__";

function ratioField(fields: CanvasField[]) {
  return fields.find(field => /ratio|比例|画幅/i.test(`${field.key} ${field.label}`));
}

function automaticOption(field: CanvasField) {
  return field.options.find(option => /^(auto(?:matic)?|adaptive|smart)$/i.test(String(option.value).trim()) || /^(auto(?:matic)?|adaptive|smart|自动|自适应|智能模式)$/i.test(option.label.trim()));
}

function portraitOption(field: CanvasField) {
  return field.options.find(option => (parseCanvasPreviewRatio(option.value) ?? parseCanvasPreviewRatio(option.label)) === "9 / 16");
}

/** Display an explicit Auto choice even when the provider only accepts fixed ratios. */
export function canvasRatioDisplay(schema: ModelSchema, mode: string, input: Record<string, CanvasParam>, refs: CanvasReference[], kind: string, preference?: CanvasDefaultRatio) {
  const params = normalizeCanvasParams(schema, mode, input, refs);
  let fields = getCanvasFields(schema, mode, params, refs);
  const field = ratioField(fields);
  if (!field) return { params, fields };
  const automatic = automaticOption(field);
  if (kind === "image" && field.options.length && !automatic) {
    fields = fields.map(item => item === field ? { ...item, options: [{ value: CANVAS_AUTO_IMAGE_RATIO, label: "自适应" }, ...item.options] } : item);
  }
  if (kind === "image" && preference === "auto" && field.options.length) params[field.key] = automatic?.value ?? CANVAS_AUTO_IMAGE_RATIO;
  if (kind === "video" && preference === "9:16") params[field.key] = portraitOption(field)?.value ?? params[field.key];
  return { params, fields };
}

export function canvasNeedsAutoRatioDimensions(schema: ModelSchema, mode: string, input: Record<string, CanvasParam>, refs: CanvasReference[]) {
  const params = normalizeCanvasParams(schema, mode, input, refs);
  const field = ratioField(getCanvasFields(schema, mode, params, refs));
  return Boolean(field?.options.length && !automaticOption(field));
}

/** Resolve the display-only Auto choice to a value accepted by the active model. */
export function resolveCanvasRatioParams(schema: ModelSchema, mode: string, input: Record<string, CanvasParam>, refs: CanvasReference[], kind: string, preference?: CanvasDefaultRatio, dimensions?: { width: number; height: number }) {
  const params = normalizeCanvasParams(schema, mode, input, refs);
  const field = ratioField(getCanvasFields(schema, mode, params, refs));
  if (!field) return params;
  if (kind === "video" && preference === "9:16") {
    const portrait = portraitOption(field);
    if (portrait) params[field.key] = portrait.value;
  } else if (kind === "image" && preference === "auto") {
    const automatic = automaticOption(field);
    if (automatic) params[field.key] = automatic.value;
    else if (dimensions && dimensions.width > 0 && dimensions.height > 0 && Number.isFinite(dimensions.width / dimensions.height)) {
      const target = dimensions.width / dimensions.height;
      const candidates = field.options.flatMap(option => {
        const parsed = parseCanvasPreviewRatio(option.value) ?? parseCanvasPreviewRatio(option.label);
        if (!parsed) return [];
        const [width, height] = parsed.split(" / ").map(Number);
        return [{ option, distance: Math.abs(Math.log(width / height / target)) }];
      });
      const closest = candidates.sort((a, b) => a.distance - b.distance)[0];
      if (closest) params[field.key] = closest.option.value;
    }
  }
  return normalizeCanvasParams(schema, mode, params, refs);
}
