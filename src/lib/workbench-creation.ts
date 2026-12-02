import type { StudioReferenceImage } from "@/components/use-studio-launch-draft";
import { VIDEO_BATCH_MAX_COUNT, type VideoComposerSettings, type VideoCreationMode } from "./video/composer-settings";
import type { ChatWireMessage } from "@/server/lib/providers/types";
import type { VideoScriptPlan, VideoScriptSettings } from "./video/script-plan";
import { createClientId } from "./client-id";
import { prepareProductReferences } from "./product-reference-images";
import { buildProductImageSkillInstructions } from "./image/product-skills";
import { VISUAL_WORKBENCH_PROMPT_PROFILE } from "./image/visual-workbench";

export type WorkbenchVideo = {
  id: string; title: string; status: "submitted" | "completed" | "failed" | "cancelled";
  videoUrl?: string; error?: string; model: string; duration: string; ratio: string;
  quality?: string;
  prompt?: string;
  generationState?: "queued" | "submitting" | "running";
  progressPercent?: number;
};
export type WorkbenchResult = {
  id: string; mode: "chat" | "image" | "video"; kind: "chat" | "image" | "script" | "video" | "batch" | "agent";
  createdAt?: number;
  prompt: string; text?: string; imageUrls?: string[]; video?: WorkbenchVideo; scriptPlan?: VideoScriptPlan;
  scriptSource?: { settings: VideoComposerSettings; referenceImageCount: number; referenceImages?: StudioReferenceImage[] };
  scriptVideos?: Record<number, WorkbenchVideo>;
  scriptVideoSettings?: Record<number, VideoComposerSettings>;
  videos?: WorkbenchVideo[];
};
export type WorkbenchCreationInput = {
  mode: "chat" | "image" | "video"; videoCreationMode: VideoCreationMode;
  prompt: string; settings: VideoComposerSettings; referenceImages: StudioReferenceImage[];
  history: ChatWireMessage[];
  scriptSettings?: VideoScriptSettings;
  batchPrompts?: string[];
};

export async function requestWorkbenchCreation(input: WorkbenchCreationInput, signal?: AbortSignal): Promise<WorkbenchResult> {
  const { mode, prompt, settings, videoCreationMode } = input;
  const kind = mode === "video" ? videoCreationMode : mode;
  const batchEntries = kind === "batch" ? (input.batchPrompts ?? [prompt]).map((item, index) => ({ prompt: item.trim(), index })).filter(item => item.prompt) : [];
  const batchPrompts = batchEntries.map(item => item.prompt);
  if (kind === "batch" && !batchPrompts.length) throw new Error("请至少填写一条视频提示词。空白条目不会提交。");
  if (batchPrompts.length > VIDEO_BATCH_MAX_COUNT) throw new Error(`每批最多生成 ${VIDEO_BATCH_MAX_COUNT} 条视频，请减少条目后再提交。`);
  const referenceImages = await prepareProductReferences(input.referenceImages);
  signal?.throwIfAborted();
  const result: WorkbenchResult = { id: createClientId(), mode, kind, prompt, createdAt: Date.now() };
  const references = referenceImages.map(({ name, mimeType, dataUrl }) => ({ name, mimeType, dataUrl }));
  if (kind === "batch") {
    const response = await fetch("/api/libtv/video", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientBatchId: `workbench-batch-${result.id}`,
        productName: "工作台批量视频",
        videos: batchEntries.map(({ prompt: videoPrompt, index }) => ({ clientDraftId: `${result.id}-${index + 1}`, title: `批量视频 ${index + 1}`, prompt: videoPrompt })),
        settings: { ...settings, mode: "custom" },
        referenceImages: references,
      }),
    });
    const data = await response.json() as { records?: WorkbenchVideo[]; error?: string };
    if (!response.ok || !Array.isArray(data.records) || !data.records.length || data.records.some(video => !video.id)) throw new Error(data.error || "批量视频提交失败，请重试。");
    return { ...result, prompt: `本批共 ${data.records.length} 条视频 · 共用参考素材与视频设置`, videos: data.records.map((video, index) => ({ ...video, prompt: video.prompt ?? batchPrompts[index] })) };
  }
  if (kind === "script") {
    const scriptSettings: VideoScriptSettings = input.scriptSettings ?? { type: "tvc", customType: "" };
    const response = await fetch("/api/video-script", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ requirement: prompt, ratio: settings.ratio, quality: settings.quality, videoModel: settings.model, referenceImages: references, type: scriptSettings.type, ...(scriptSettings.type === "custom" ? { customType: scriptSettings.customType.trim() } : {}), ...(scriptSettings.totalSeconds !== undefined ? { totalSeconds: scriptSettings.totalSeconds } : {}) }),
    });
    const data = await response.json() as { scriptPlan?: VideoScriptPlan; error?: string };
    if (!response.ok || !data.scriptPlan?.segments.length) throw new Error(data.error || "脚本分析失败，请重试。");
    return { ...result, scriptPlan: data.scriptPlan, scriptSource: { settings: { ...settings }, referenceImageCount: referenceImages.length, referenceImages: referenceImages.map(image => ({ ...image })) } };
  }
  if (kind === "video") {
    const response = await fetch("/api/libtv/video", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "工作台商品短视频", prompt: prompt || "根据参考图片制作商品展示视频，保持产品外观、材质、颜色和文字真实，镜头围绕产品主体。", settings: { ...settings, mode: "creative" }, referenceImages: references }),
    });
    const data = await response.json() as { record?: WorkbenchVideo; error?: string };
    if (!response.ok || !data.record) throw new Error(data.error || "视频提交失败，请重试。");
    return { ...result, id: data.record.id, video: data.record };
  }
  if (kind === "image") {
    const imageSkill = /海报|广告|套图|主视觉|卖点图|品牌图|campaign|poster|banner/i.test(prompt) ? "poster" : "art-direction";
    const response = await fetch("/api/image", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ prompt: `${buildProductImageSkillInstructions(imageSkill)}\n\n用户本次要求：${prompt}`, count: 1, sizePreset: "1k", referenceImages: references, promptProfile: VISUAL_WORKBENCH_PROMPT_PROFILE }),
    });
    const data = await response.json() as { imageUrl?: string; imageUrls?: string[]; error?: string };
    const imageUrls = data.imageUrls?.length ? data.imageUrls : data.imageUrl ? [data.imageUrl] : [];
    if (!response.ok || !imageUrls.length) throw new Error(data.error || "图片生成失败，请重试。");
    return { ...result, imageUrls };
  }
  const system = kind === "agent"
      ? "你是商品视频创意助手。结合产品参考图与对话上下文，帮助用户分析卖点、讨论创意和完善镜头方案。缺少关键事实时询问，不编造，不宣称已经生成视频。"
      : "你是境作 Studio 的创意助手，帮助用户分析产品、策划文案和视觉创意。结合参考图片回答，不编造产品事实。";
  const userMessage: ChatWireMessage = { role: "user", content: [
    { type: "text", text: prompt || "请分析上传的产品图片并提出创作方向。" },
    ...references.map(image => ({ type: "image_url" as const, image_url: { url: image.dataUrl } })),
  ] };
  const response = await fetch("/api/chat", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ messages: [{ role: "system", content: system }, ...input.history.slice(-12), userMessage] }),
  });
  const data = await response.json() as { text?: string; error?: string };
  if (!response.ok || !data.text) throw new Error(data.error || "暂时没有返回内容，请重试。");
  return { ...result, text: data.text };
}
