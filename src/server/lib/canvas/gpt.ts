import { normalizeShotRows, type ModelSchema, type ShotRow } from "@/lib/canvas-models";
import { isSpeechEndpointModel, type GptCanvasKind } from "./gpt-model-catalog";
import { readServerConfig } from "../config";
import { eraseCanvasImage, generateImages } from "../image/generate";
import { imageInputToReference } from "../image/references";
import { callOpenAIChat } from "../providers/openai";
import type { ChatContentPart } from "../providers/types";
import type { CanvasRunInput } from "./libtv";
import { getCanvasImageSize } from "@/lib/canvas-image-effects";
import { replaceCanvasImageMentions } from "@/lib/canvas-image-mentions";
import { instrumentalInstructions, renderInstrumentalWav } from "./instrumental";

const imageModes = { text2image: [0, 0], image2image: [1, 16] };
const textModes = { text2text: [0, 0], image2text: [1, 16] };
const shortcuts = [
  ["storyboard_canvas_skill_new", "调度故事板"], ["storyboard_canvas_skill", "故事板"], ["portrait_texture_adjustment", "人像质感调节"],
  ["multi_camera_grid_9", "多机位九宫格"], ["character_turnaround_3view", "角色三视图"], ["character_face_turnaround_3view", "角色脸部三视图"],
  ["character_setting_sheet", "角色设定图"], ["multi_camera_grid_9_4k", "多机位九宫格4K"], ["story_beat_grid_4", "剧情推演四宫格"],
  ["product_turnaround_3view", "产品三视图"], ["scene_setting_sheet", "场景设定图"], ["product_setting_sheet", "产品设定图"],
  ["continuous_storyboard_grid_25", "25宫格连贯分镜"], ["cinematic_lighting_correction", "电影级光影校正"],
  ["frame_prediction_plus_3s", "画面推演 - 3秒后"], ["frame_prediction_minus_5s", "画面推演 - 5秒前"],
] as const;
export function gptCanvasShortcuts() { return shortcuts.map(([scene, label]) => ({ scene, label, explain: `使用后台图片模型执行${label}` })); }

export function gptCanvasSchema(kind: GptCanvasKind, music = false): ModelSchema {
  const modes = kind === "image" ? imageModes : kind === "audio" ? { [music ? "text2music" : "text2audio"]: [0, 0] } : kind === "text" ? { ...textModes, image2text: [1, 15], video2text: [1, 1] } : textModes;
  return {
    properties: {
      modeType: { items: modes, ...(kind === "text" ? { video2textConfig: { imageMaxWithVideo: 14 } } : {}) },
      ...(kind === "image" ? { ratio: { displayName: "画面比例", enum: ["1:1", "16:9", "9:16", "4:3", "3:4"], default: "1:1" }, resolution: { displayName: "分辨率", enum: ["1k", "2k", "4k"], default: "2k" }, count: [1, 2, 3, 4] } : {}),
    },
    config: { settings: kind === "image" ? ["ratio", "resolution"] : [] },
    rules: [{ require: ["prompt"], mode: "all" }],
  };
}

export function parseGptCanvasRows(text: string): ShotRow[] {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = trimmed.indexOf("["); const end = trimmed.lastIndexOf("]");
  if (start < 0 || end < start) return [];
  try { return normalizeShotRows(JSON.parse(trimmed.slice(start, end + 1))); } catch { return []; }
}

async function makeImagePart(ref: CanvasRunInput["references"][number]): Promise<ChatContentPart> {
  const image = await imageInputToReference({ dataUrl: ref.source, name: ref.name, mimeType: ref.mimeType });
  if (!image) throw new Error(`无法读取参考图片：${ref.name}。`);
  return { type: "image_url", image_url: { url: `data:${image.blob.type};base64,${Buffer.from(await image.blob.arrayBuffer()).toString("base64")}` } };
}

async function generateSpeech(prompt: string, model: string): Promise<string> {
  const config = readServerConfig();
  if (!config.openaiApiKey) throw new Error("后台 GPT 接口尚未配置 API 密钥。");
  const speech = isSpeechEndpointModel(model);
  const response = await fetch(`${config.openaiBaseUrl}/${speech ? "audio/speech" : "chat/completions"}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.openaiApiKey}` },
    body: JSON.stringify(speech ? { model, input: prompt, voice: "alloy", response_format: "mp3" } : { model, modalities: ["text", "audio"], audio: { voice: "alloy", format: "mp3" }, messages: [{ role: "user", content: `请自然清晰地朗读以下文案，不要添加或改写任何内容：\n${prompt}` }] }),
    signal: AbortSignal.timeout(config.chatUpstreamTimeoutMs), cache: "no-store",
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { error?: { code?: string } } | null;
    if (failure?.error?.code === "model_not_found") throw new Error("后台 GPT 语音模型当前不可用，请在后台网关启用支持语音输出的模型。");
    if (response.status === 429) throw new Error("后台 GPT 语音请求受到限制，请检查网关额度及音频模型调度后重试。");
    throw new Error(`后台 GPT 语音服务不可用（HTTP ${response.status}）；请检查网关是否支持语音输出。`);
  }
  if (speech) {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 37_500_000) throw new Error("后台 GPT 未返回可用语音。");
    return `data:audio/mpeg;base64,${bytes.toString("base64")}`;
  }
  const data = await response.json() as { choices?: Array<{ message?: { audio?: { data?: unknown } } }> };
  const audio = data.choices?.[0]?.message?.audio?.data;
  if (typeof audio !== "string" || !/^[A-Za-z0-9+/=\r\n]+$/.test(audio) || audio.length > 50_000_000) throw new Error("后台 GPT 未返回可用语音，请检查网关音频能力。");
  return `data:audio/mpeg;base64,${audio}`;
}

export async function generateGptCanvas(input: CanvasRunInput, model: string) {
  const kind = input.kind as GptCanvasKind;
  const refs = input.references;
  if (refs.some(ref => !ref.mimeType.startsWith("image/"))) throw new Error(kind === "audio" ? "GPT 语音朗读目前只支持文字，请移除媒体参考。" : "后台 GPT 节点目前仅支持图片参考，请移除视频或音频参考。");
  if (kind === "audio" && refs.length) throw new Error("GPT 语音朗读目前只支持文字，请移除媒体参考。");
  if (kind === "image") {
    if (input.eraseSelection) {
      const ref = refs[0];
      const image = await eraseCanvasImage({ dataUrl: ref.source, name: ref.name, mimeType: ref.mimeType }, input.eraseSelection, { ...readServerConfig(), imageModel: model });
      return { urls: [image.url] };
    }
    const shortcut = input.shortcut ? shortcuts.find(([scene]) => scene === input.shortcut) : undefined;
    if (input.shortcut && !shortcut) throw new Error("此图片快捷操作暂不支持后台 GPT，请重新选择。");
    const prompt = shortcut ? `请基于参考图片完成“${shortcut[1]}”。保持参考主体的身份和关键细节。${input.prompt.trim() ? `\n补充要求：${input.prompt}` : ""}` : input.prompt;
    const ratio = String(input.params.ratio ?? "1:1");
    const resolution = input.params.resolution === "1k" || input.params.resolution === "4k" ? input.params.resolution : "2k";
    const result = await generateImages({ prompt, count: typeof input.params.count === "number" ? input.params.count : 1, size: getCanvasImageSize(ratio, resolution), referenceImages: refs.map(ref => ({ dataUrl: ref.source, name: ref.name, mimeType: ref.mimeType })), requireReference: refs.length > 0, retryPolicy: "never" }, { ...readServerConfig(), imageModel: model });
    return { urls: result.imageUrls };
  }
  if (kind === "audio" && input.mode === "text2music") {
    const score = await callOpenAIChat({ ...readServerConfig(), provider: "openai", chatModel: model }, {
      messages: [{ role: "system", content: instrumentalInstructions }, { role: "user", content: input.prompt }],
      maxContextMessages: 2, maxOutputTokens: 4800,
    });
    const wav = renderInstrumentalWav(score.text);
    return { urls: [`data:audio/wav;base64,${wav.toString("base64")}`] };
  }
  if (kind === "audio") return { urls: [await generateSpeech(input.prompt, model)] };
  const instructions = kind === "script" || kind === "storyboard"
    ? "请按用户要求输出分镜 JSON 数组，不要 Markdown。每项包含 durationSeconds、plotDescription、imageGenerationPrompt、videoMotionPrompt、dialogue。"
    : "请根据用户要求和参考图片完成文本分析或创作。";
  const prompt = replaceCanvasImageMentions(input.prompt, input.promptImageMentions, refs, (_ref, index) => `第 ${index + 1} 张图片`);
  const parts: ChatContentPart[] = [{ type: "text", text: `${instructions}\n\n${prompt}` }, ...await Promise.all(refs.map(makeImagePart))];
  const result = await callOpenAIChat({ ...readServerConfig(), provider: "openai", chatModel: model }, { messages: [{ role: "user", content: parts }], maxContextMessages: 40 });
  return { text: result.text, ...(kind === "script" || kind === "storyboard" ? { rows: parseGptCanvasRows(result.text) } : {}) };
}
