import type { CanvasGeneratorKind, ModelOption, ModelSchema } from "./canvas-models";

export const geminiCanvasKey = "gemini:web";
export const antigravityCanvasKey = "gemini:antigravity";

export function isCanvasGeminiModel(key?: string | null) {
  return key === geminiCanvasKey || key === antigravityCanvasKey;
}
export function supportsCanvasGemini(kind: string) {
  return kind === "text" || kind === "script" || kind === "storyboard";
}
export function geminiCanvasOptions(kind: CanvasGeneratorKind): ModelOption[] {
  const modality = kind === "text" ? {} : { supportModality: "scriptText" };
  return [
    { modelKey: antigravityCanvasKey, modelName: "Gemini（Antigravity 客户端）", description: "通过 TK-Symphony 的 Linux 客户端生成文本、脚本和分镜", ...modality },
    { modelKey: geminiCanvasKey, modelName: "Gemini Pro（虚拟机）", description: "使用虚拟机中的 Gemini 网页创作", ...modality },
  ];
}
export const geminiCanvasSchema: ModelSchema = {
  properties: { modeType: { items: { text2text: [0, 0] } } },
  rules: [{ require: ["prompt"], mode: "all" }],
};
