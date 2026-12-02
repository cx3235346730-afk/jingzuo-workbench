import { timingSafeEqual } from "node:crypto";

export const canvasGeminiCookie = "jingzuo-canvas-gemini";
export function canvasGeminiToken() {
  const value = process.env.CANVAS_GEMINI_OWNER_TOKEN;
  return process.env.CANVAS_GEMINI_VM_DIR && value && /^[a-f0-9]{64}$/.test(value) ? value : "";
}
export function hasCanvasGeminiAccess(value?: string) {
  const expected = canvasGeminiToken();
  return Boolean(expected && value && /^[a-f0-9]{64}$/.test(value) && timingSafeEqual(Buffer.from(value), Buffer.from(expected)));
}
