import type { CanvasReference, ModelOption, ModelSchema } from "./canvas-models";
import { LOCAL_H3_ID, LOCAL_H3_LABEL, LOCAL_H3_REF_ID, LOCAL_H3_REF_LABEL } from "./video-model-selection";
import { H3_REFERENCE_DURATIONS, H3_REFERENCE_DURATION_LABEL, H3_REFERENCE_MAX_IMAGES } from "./local-h3";
import { replaceCanvasImageMentions, type CanvasImageMention } from "./canvas-image-mentions";

export const localH3ReferenceModel: ModelOption = {
  modelKey: LOCAL_H3_REF_ID, modelName: LOCAL_H3_REF_LABEL,
  description: `本地部署 · 最多 ${H3_REFERENCE_MAX_IMAGES} 张参考图 + 1 段参考视频 · ${H3_REFERENCE_DURATION_LABEL} 秒输出 · 8GB 显存配置`,
};
export const localH3ReferenceSchema: ModelSchema = {
  properties: {
    modeType: { items: { image2video: [1, H3_REFERENCE_MAX_IMAGES], mixed2video: [1, H3_REFERENCE_MAX_IMAGES + 1] }, mixed2videoConfig: { imageMax: H3_REFERENCE_MAX_IMAGES, videoMax: 1, audioMax: 0 } },
    prompt: { maxLength: 6000 },
    ratio: { displayName: "画面比例", enum: ["16:9", "9:16", "1:1"], default: "16:9" },
    duration: { displayName: "输出时长（秒）", enum: H3_REFERENCE_DURATIONS, default: 5 },
    referenceStart: { displayName: "参考视频起点（秒）", default: 0, min: 0, max: 600, step: 0.1 },
    referenceSeconds: { displayName: "参考片段时长（秒）", default: 3, min: 2, max: 5, step: 0.1 },
    count: [1],
  },
  config: { settings: ["ratio", "duration"], advancedSettings: { mixed2video: ["referenceStart", "referenceSeconds"] } },
  rules: [{ require: ["prompt", "media"], mode: "all" }],
};

/** Canvas @ numbers follow mixed ordering; H3 numbers each media type separately. */
export function h3ReferencePrompt(prompt: string, references: CanvasReference[], mentions?: CanvasImageMention[]) {
  let image = 0; let video = 0;
  const tags = references.map(ref => ref.mimeType.startsWith("image/") ? `<Picture ${++image}>` : ref.mimeType.startsWith("video/") ? `<Video ${++video}>` : "");
  const namedPrompt = replaceCanvasImageMentions(prompt, mentions, references, (_reference, index) => tags[index]);
  return namedPrompt.replace(/@(\d+)(?!\w)/g, (mention, number: string) => tags[Number(number) - 1] || mention);
}

export function h3FramePrompt(prompt: string, references: CanvasReference[], mentions?: CanvasImageMention[]) {
  return replaceCanvasImageMentions(prompt, mentions, references, (_reference, index) => references.length === 1 ? "参考图" : index === 0 ? "首帧参考图" : "尾帧参考图");
}

export const localH3Model: ModelOption = {
  modelKey: LOCAL_H3_ID, modelName: LOCAL_H3_LABEL,
  description: "本地部署 · 视频与声音生成 · 5 / 8 秒 · 不消耗 LibTV 积分",
};
export const localH3Schema: ModelSchema = {
  properties: {
    modeType: { items: { text2video: [0, 0], singleImage2video: [1, 1], frames2video: [2, 2] } },
    prompt: { maxLength: 6000 },
    ratio: { displayName: "画面比例", enum: ["16:9", "9:16", "1:1"], default: "16:9" },
    duration: { displayName: "时长", enum: [5, 8], default: 5 },
    count: [1],
  },
  config: { generateTypes: { text: 1 }, settings: ["ratio", "duration"] },
  rules: [{ require: ["prompt"], mode: "all" }],
};
