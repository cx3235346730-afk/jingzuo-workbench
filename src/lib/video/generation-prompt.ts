import { buildVideoTitleConstraint } from "./batch";
import { videoSpanishLanguageConstraint } from "./language";

export function buildVideoGenerationPrompt(input: {
  prompt: string;
  title: string;
  videoMode: string;
  referenceLabel: string;
  uploaded: Array<{ nodeName: string }>;
  problemSolutionCover: boolean;
  preserveScript?: boolean;
  generationDurationSeconds?: number;
}) {
  const scriptExecution = input.generationDurationSeconds === undefined
    ? "严格执行已确认提示词的时长、语言、台词、字幕、场景、运镜及收束方式"
    : `用户确认的视频设置优先：实际成片时长为 ${input.generationDurationSeconds} 秒。若下方原提示词写有不同的总时长或时间轴，请按实际成片时长调整镜头节奏与各段时间分配，保留原有镜头顺序、内容与结尾，不按原时长截断制作。严格执行已确认提示词的语言、台词、字幕、场景、运镜及收束方式`;
  return [
    input.uploaded.length
      ? `视频创作模式：${input.videoMode}。只生成 1 条视频。严格根据下方提示词和上传的${input.referenceLabel}生成，不要生成多个候选视频，不要生成分镜合集，不要生成无关素材。`
      : `视频创作模式：${input.videoMode}。只生成 1 条视频。严格根据下方已确认脚本进行纯文本视频生成，不要生成多个候选视频，不要生成分镜合集，不要生成无关素材。`,
    input.preserveScript
      ? `片段名称“${input.title}”仅用于识别任务，不是成片字幕。${scriptExecution}，不额外添加带货封面、固定标题或 CTA，不强制翻译语言；提示词要求无字幕或无口播时必须保持。`
      : buildVideoTitleConstraint(input.title, { problemSolutionCover: input.problemSolutionCover }),
    input.preserveScript
      ? "产品参考图用于锁定同一产品的外观、颜色、结构、材质与原有标识，不把照片背景锁定为唯一场景；按已确认提示词指定的场景创作。不得擅自更换产品或添加未经证实的规格、参数、认证、价格、优惠、销量与功效。"
      : input.uploaded.length
        ? `禁止出现无人机、航拍、飞行器、空中俯拍、城市航拍、无关风景或任何${input.referenceLabel}里没有的主体。镜头必须围绕上传素材和已确认脚本内容。`
        : "禁止擅自添加脚本没有要求的品牌、商标、参数、认证、价格、优惠或库存信息。镜头必须围绕已确认脚本内容。",
    "",
    input.preserveScript ? null : videoSpanishLanguageConstraint,
    "",
    input.prompt,
    input.uploaded.length ? "" : null,
    input.uploaded.length ? `${input.referenceLabel}：${input.uploaded.map(item => `{{Node "${item.nodeName}"}}`).join(" ")}` : null,
  ].filter((line): line is string => line !== null).join("\n");
}
