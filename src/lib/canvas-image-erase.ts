export type ErasePoint = [number, number];
export type EraseStroke = { diameter: number; points: ErasePoint[] };
export type CanvasEraseSelection = { width: number; height: number; strokes: EraseStroke[]; replacementText?: string };

export const eraseImagePrompt = "笔迹用于指认要移除的物体或文字。结合场景判断目标的完整轮廓，一并清理由它产生的投影、接触阴影、倒影和反光，包括笔迹之外的部分。保留其他物体、它们的阴影和环境光。沿周围纹理、透视、颗粒与明暗变化自然补全被遮挡的背景。";
export const maxErasePixels = 40_000_000;
export const maxErasePoints = 60_000;
export const maxReplacementTextLength = 2000;

export function isCanvasEraseSelection(value: unknown): value is CanvasEraseSelection {
  if (!value || typeof value !== "object") return false;
  const { width, height, strokes, replacementText } = value as CanvasEraseSelection;
  if (replacementText !== undefined && (typeof replacementText !== "string" || replacementText.length > maxReplacementTextLength)) return false;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width * height > maxErasePixels) return false;
  if (!Array.isArray(strokes) || !strokes.length || strokes.length > 1000) return false;
  let points = 0;
  return strokes.every(stroke => {
    if (!stroke || !Number.isFinite(stroke.diameter) || stroke.diameter <= 0 || stroke.diameter > 2 * Math.max(width, height)) return false;
    if (!Array.isArray(stroke.points) || !stroke.points.length) return false;
    points += stroke.points.length;
    return points <= maxErasePoints && stroke.points.every(point => Array.isArray(point) && point.length === 2 &&
      Number.isFinite(point[0]) && Number.isFinite(point[1]) && point[0] >= 0 && point[0] <= width && point[1] >= 0 && point[1] <= height);
  });
}
