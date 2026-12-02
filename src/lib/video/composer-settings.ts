import { libtvVideoModels } from "./model-catalog";

/** Shared catalog for the video composer and the existing video tool. */
export type VideoDraftSettings = { mode: string; model: string; duration: string; ratio: string; quality: string };
export type VideoComposerSettings = Omit<VideoDraftSettings, "mode">;
export type VideoCreationMode = "script" | "video" | "batch" | "agent";
export const VIDEO_BATCH_MAX_COUNT = 10;
export type VideoCreationAction = "script" | "generate";
export const videoCreationModes = [
  { id: "script", label: "脚本生成", description: "先梳理卖点，规划镜头与分镜", placeholder: "描述产品、卖点和视频方向，比如：为这款耳机规划一支 15 秒的展示脚本…" },
  { id: "video", label: "视频生成", description: "描述画面，设置参数并制作视频", placeholder: "描述产品、场景和镜头，比如：耳机缓缓旋转，镜头推进展示材质细节…" },
  { id: "batch", label: "批量生成", description: "多条提示词共用素材，一次制作多条视频", placeholder: "填写这条视频的场景、产品动作和镜头要求…" },
  { id: "agent", label: "Agent 模式", description: "与创意助手对话，逐步完善想法", placeholder: "告诉 Agent 你的目标，比如：帮我梳理这款耳机的卖点，再讨论视频创意与制作步骤…" },
] as const;
export function getVideoCreationLaunch(mode: VideoCreationMode) {
  return mode === "agent"
    ? { destination: "chat" as const }
    : { destination: "video" as const, videoAction: mode === "script" ? "script" as const : "generate" as const };
}
type SelectOption = { value: string; label: string };

export const defaultVideoDraftSettings: VideoDraftSettings = { mode: "creative", model: "star-video2-fast", duration: "15s", ratio: "9:16", quality: "480p" };
export const videoComposerFields = [
  { key: "model", label: "模型", name: "视频模型" },
  { key: "duration", label: "时长", name: "视频时长" },
  { key: "ratio", label: "比例", name: "视频比例" },
  { key: "quality", label: "清晰度", name: "视频清晰度" },
] as const;

export const videoModelOptions = libtvVideoModels;

export const videoDraftSettingOptions = {
  mode: [
    { value: "creative", label: "创意" },
    { value: "replicate", label: "复刻" },
    { value: "split", label: "分裂" },
    { value: "custom", label: "自定义" },
    { value: "tvc", label: "TVC" },
  ],
  model: videoModelOptions,
  duration: Array.from({ length: 12 }, (_, index) => {
    const value = `${index + 4}s`;
    return { value, label: value };
  }),
  ratio: [
    { value: "adaptive", label: "Auto" },
    { value: "16:9", label: "16:9" },
    { value: "4:3", label: "4:3" },
    { value: "1:1", label: "1:1" },
    { value: "3:4", label: "3:4" },
    { value: "9:16", label: "9:16" },
    { value: "21:9", label: "21:9" },
  ],
  quality: [
    { value: "480p", label: "480P" },
    { value: "720p", label: "720P" },
    { value: "1080p", label: "1080P" },
    { value: "4k", label: "4K" },
  ],
} satisfies Record<keyof VideoDraftSettings, SelectOption[]>;

const durationSeconds = videoDraftSettingOptions.duration.map(option => parseInt(option.value, 10));
export const videoDurationRange = { min: Math.min(...durationSeconds), max: Math.max(...durationSeconds) };
export function normalizeVideoDuration(input: string, fallback: string, range = videoDurationRange): string {
  if (!input.trim() || !Number.isFinite(Number(input))) return fallback;
  const seconds = Math.min(range.max, Math.max(range.min, Math.round(Number(input))));
  return `${seconds}s`;
}
