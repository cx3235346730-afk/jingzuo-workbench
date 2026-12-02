import { libtvVideoModels } from "./model-catalog";
import { libtvModelPresentation } from "./model-presentation";

export type VideoModelSelectionContext = { hasImages?: boolean; hasVideos?: boolean; planning?: boolean };

/** These limits describe one generated clip, not a TVC's planned total duration.
 * Media-driven models do not publish a fixed duration in the LibTV schema. */
export function getVideoModelDurationInfo(model: string) {
  const option = libtvVideoModels.find(item => item.value === model);
  if (!option) return { label: "时长待确认", details: "请在 LibTV 确认模型时长限制" };
  if (option.duration.fromMedia) return {
    label: "时长随素材",
    details: `${model === "omnihuman-1.5" ? "跟随驱动音频" : "跟随参考视频"} · 固定上限需在 LibTV 确认`,
  };
  const { min, max, values } = option.duration;
  return {
    label: `最长支持 ${max} 秒`,
    details: `单次生成 · 支持 ${values.length ? values.join(" / ") : min === max ? max : `${min}–${max}`} 秒`,
  };
}

export function getVideoModelInputHint(model: string) {
  if (model === "omnihuman-1.5") return "需音频驱动；当前请在 LibTV 上传音频生成";
  if (model === "kling-v3-motion-control") return "需 1 张产品图片 + 1 条动作参考视频";
  if (libtvVideoModels.find(option => option.value === model)?.requiresReference) return "需参考图片";
  return "";
}

/** LibTV keeps the official order within available/unavailable sections. Script
 * planning is not generation: all target models remain selectable before upload. */
export function getVideoModelChoices(context: VideoModelSelectionContext = {}) {
  const choices = libtvVideoModels.map(option => {
    let unavailableReason = "";
    if (!context.planning) {
      if (option.value === "omnihuman-1.5") unavailableReason = "当前网站暂不支持音频驱动，请在 LibTV 生成";
      else if (option.value === "kling-v3-motion-control" && (context.hasImages === false || context.hasVideos === false)) unavailableReason = "请先添加产品图片和动作参考视频";
      else if (option.requiresReference && context.hasImages === false) unavailableReason = "请先上传参考图片";
    }
    return { ...option, ...libtvModelPresentation[option.value], unavailableReason, disabled: Boolean(unavailableReason) };
  });
  return [...choices.filter(option => !option.disabled), ...choices.filter(option => option.disabled)];
}
