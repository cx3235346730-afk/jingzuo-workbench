/**
 * Client-side image-intent heuristics for the AI chat.
 *
 * These power the local "fast path" of intent routing: when the user's wording
 * is unambiguous (explicit generate command, explicit negation, "再来一张",
 * "把图1换成图2", ...) we decide locally without a second model round-trip.
 * Ambiguous cases fall through to the server-side JSON router in the chat
 * component.
 *
 * Extracted verbatim from the original qingyehui-home.tsx module-private
 * helpers so the tuned regexes keep their exact behaviour, and so they can be
 * unit-tested independently of React.
 */

import { getExplicitOutputIntent, isPreviousImageRepeatRequest } from "./chat-output-intent";
import type { ChatAttachment, ChatMessage, ImageRoutingDecision } from "@/types/chat";
import type { Persona } from "@/types/persona";

export function hasImageGenerationNegation(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;

  const negationWords = /(?:不要|别|不用|不需要|无需|先不要|暂时不要|不要再|禁止|停止|没让你|不是让你)/i;
  const imageWords = /(?:生成|出图|生图|画图|做图|制作|创作|设计|改图|修图|图片|照片|主图|海报|插画|封面|产品图)/i;
  const textOnlyIntent = /(?:只|先|暂时).{0,8}(?:分析|描述|解释|回答|聊天|写文案|写提示词|整理|拆解|给建议|文字).{0,16}(?:不要|别|不用|不需要|无需).{0,10}(?:生成|出|画|做|制作|改|修).{0,8}(?:图|图片|照片|主图|产品图)/i;
  const noImageOutput = /(?:不要|别|不用|不需要|无需).{0,12}(?:生成|输出|给我|返回|展示).{0,8}(?:图|图片|照片)|(?:文字|文本).{0,8}(?:即可|就行|就可以)|(?:只要|只需要).{0,8}(?:文字|文本|分析|建议)/i;

  return (negationWords.test(normalized) && imageWords.test(normalized)) || textOnlyIntent.test(normalized) || noImageOutput.test(normalized);
}

export function hasDirectImageGenerationIntent(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized || hasImageGenerationNegation(normalized)) return false;
  if (getExplicitOutputIntent(normalized) === "image") return true;

  const actionWords = /(?:给我|帮我|直接|马上|现在)?\s*(?:生成|出|出图|画|做|制作|设计|创作)/i;
  const imageTargets = /(?:图|图片|照片|主图|产品图|商品图|白底图|场景图|效果图|应用图|海报|插画|头像|封面|壁纸|logo)/i;
  const explicitPicturePhrase = /(?:生成|出|画|做|制作|设计|创作).{0,40}(?:一|二|两|三|四|五|六|七|八|九|十|\d{1,2})?\s*(?:张|张图|个|幅)?\s*(?:图|图片|照片|主图|产品图|商品图|白底图|场景图|效果图|应用图|海报|插画|头像|封面|壁纸|logo)/i;

  return explicitPicturePhrase.test(normalized) || (actionWords.test(normalized) && imageTargets.test(normalized));
}

export function shouldGenerateImage(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized || hasImageGenerationNegation(normalized)) return false;

  const explicitImageIntent = /(?:生成|画|做|出|创作|设计|制作).{0,12}(?:一张|张|个)?(?:图|图片|海报|插画|头像|壁纸|封面|主图|logo|照片|场景图|产品图)/i;
  const countedSceneIntent = /(?:生成|画|做|出|制作)\s*(?:\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅).{0,24}(?:场景|效果图|应用图|应用场景|室内|房间|卧室|客厅|厨房|办公室|背景)/i;

  return hasDirectImageGenerationIntent(normalized) || explicitImageIntent.test(normalized) || countedSceneIntent.test(normalized);
}

export function shouldGenerateImageWithReferences(text: string, attachments: ChatAttachment[]) {
  if (hasImageGenerationNegation(text)) return false;
  if (shouldGenerateImage(text)) return true;
  if (!attachments.some((attachment) => attachment.type === "image")) return false;

  const normalized = text.trim();
  if (!normalized) return false;

  const directImageIntent = /(?:改图|修图|p图|P图|换背景|换脸|扩图|洗图|生成图片|生成一张图|画一张|出一张图|做一张图|制作一张图|生成\s*(?:\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅).{0,24}(?:场景|效果图|应用图|应用场景|室内|房间|卧室|客厅|厨房|办公室|背景))/i;
  const editWords = /(?:改成|改为|修改|调整|编辑|换成|替换|替换成|换掉|去掉|删除|移除|增加|添加|加入|加上|加长|变长|变短|变成|变为|变得|缩短|放大|缩小|美化|修复|套用|应用|保持不变|其他不变|其余不变|抱着|拿着|握着|戴着|穿着|放在|摆在|含着|背着|拆解|拆出|拆分|分离|单独|抠出|提取)/i;
  const visualTargetWords = /(?:图中|图片中|照片中|原图|参考图|这张图|这个图|图\s*(?:\d+|[一二两三四五六七八九十])|第\s*(?:\d+|[一二两三四五六七八九十])\s*张|画面中|背景|主体|人物|人像|头发|衣服|服装|上衣|裤子|裙子|鞋子|帽子|包|配饰|奶瓶|玩具|奶嘴|娃娃|宝宝|手|脸|颜色|色调|冷色|暖色|光效|光线|光影|风格|构图|材质|比例|尺寸|分辨率|产品|商品|产品图|商品图)/i;
  const referenceTransferWords = /(?:图\s*(?:\d+|[一二两三四五六七八九十])|第\s*(?:\d+|[一二两三四五六七八九十])\s*张|参考图|图片\s*(?:\d+|[一二两三四五六七八九十])).{0,24}(?:换成|改成|改为|变成|变为|替换|套用|参考|按照|按|统一|保持|保留)|(?:换成|改成|改为|变成|变为|替换|套用|参考|按照|按|统一).{0,24}(?:图\s*(?:\d+|[一二两三四五六七八九十])|第\s*(?:\d+|[一二两三四五六七八九十])\s*张|参考图|图片\s*(?:\d+|[一二两三四五六七八九十]))/i;
  const outputSpecWords = /(?:2k|4k|高清|高分辨率|分辨率|比例|方图|横图|竖图|1\s*[:：]\s*1|16\s*[:：]\s*9|9\s*[:：]\s*16)/i;
  const preserveWords = /(?:其他|其余|剩下|主体|文字|构图|内容|产品|人物|图标).{0,12}(?:保持不变|不变|保留|不改)/i;

  return (
    directImageIntent.test(normalized) ||
    referenceTransferWords.test(normalized) ||
    preserveWords.test(normalized) ||
    (visualTargetWords.test(normalized) && editWords.test(normalized)) ||
    (editWords.test(normalized) && outputSpecWords.test(normalized))
  );
}

const chineseNumbers: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
};

export function getRequestedImageCount(text: string) {
  const arabicMatch = text.match(/(?:生成|出|做|画|制作)?\s*(\d{1,2})\s*(?:张|个|幅)/);
  if (arabicMatch) return Math.max(1, Math.min(10, Number(arabicMatch[1])));

  const chineseMatch = text.match(/(?:生成|出|做|画|制作)?\s*(十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅)/);
  if (chineseMatch) {
    const token = chineseMatch[1]!;
    const value = token.startsWith("十") && token.length > 1 ? 10 + (chineseNumbers[token.slice(1)] ?? 0) : chineseNumbers[token];
    return Math.max(1, Math.min(10, value ?? 1));
  }

  return 1;
}

export function shouldGenerateImagesFromPrevious(text: string) {
  const normalized = text.trim();
  if (!normalized) return false;

  const outputWords = /(?:生成出来|生出来|做出来|画出来|出出来|生成|出图|生图|做图|画图|制作出来)/i;
  const targetWords = /(?:这些|这个|这张|上面|以上|刚才|前面|对应|整理(?:好|出)?的)?.{0,10}(?:\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])?\s*(?:张|个|幅)?.{0,12}(?:主图|图片|图|海报|封面|场景图|效果图|应用图|提示词)/i;

  return outputWords.test(normalized) && targetWords.test(normalized);
}

export function hasTextOnlyCreativeIntent(text: string) {
  const normalized = text.trim();
  if (!normalized) return false;
  const explicitOutputIntent = getExplicitOutputIntent(normalized);
  if (explicitOutputIntent === "image") return false;
  if (explicitOutputIntent === "text") return true;

  const textTargets = /(?:提示词|prompt|文案|脚本|分镜|方案|分析|建议|教程|说明|思路|策略|标题|卖点|caption|hashtag)/i;
  const textActions = /(?:写|生成|输出|整理|分析|拆解|优化|改写|润色|规划|列出|给我|帮我|做|制作)/i;
  const executePromptAsImage = /(?:用|按|按照|根据|基于).{0,18}(?:提示词|prompt|方案|上面|这些).{0,18}(?:生成|出图|生图|画|做图|制作).{0,12}(?:图|图片|主图|海报|照片)?|(?:生成|出图|生图|画|做图|制作).{0,18}(?:提示词|prompt|方案).{0,18}(?:对应|里面|里的|成).{0,12}(?:图|图片|主图|海报|照片)/i;

  return textTargets.test(normalized) && textActions.test(normalized) && !executePromptAsImage.test(normalized);
}

export function shouldEditPreviousGeneratedImage(text: string) {
  const normalized = text.trim();
  if (!normalized || hasImageGenerationNegation(normalized) || isPreviousImageRepeatRequest(normalized)) return false;

  const editWords = /(?:改|修改|调整|换|替换|去掉|删除|移除|增加|添加|加上|变成|变为|保持|保留|重新|精修|修一下|做成|改成|应该|要|不是|不要|是|坐在|站在|躺在|放在|摆在|穿着|拿着|抱着)/i;
  const contextWords = /(?:这个|这张|刚才|上一张|上面|图里|图中|画面|主体|背景|地毯|产品|主图|参考图|图\s*\d+|\d+\s*[,，、])/i;
  const shortCorrection = normalized.length <= 80 && /(?:是|不是|改成|换成|要|不要|应该|坐在|站在|躺在|放在|摆在|穿着|拿着|抱着|握着|戴着|含着|拆出|拆分|单独|抠出|提取|去掉|换掉|加上|加入|颜色|背景|地毯|产品|奶瓶|玩具|奶嘴|衣服|裤子|裙子|头发|白底|主图)/i.test(normalized);

  return (editWords.test(normalized) && contextWords.test(normalized)) || shortCorrection;
}

export function shouldPersonaGenerateImage(persona: Persona | null, userText: string, referenceImages: ChatAttachment[]) {
  if (!persona?.generateImage) return false;
  if (!referenceImages.some((attachment) => attachment.type === "image" && attachment.dataUrl)) return false;
  if (hasImageGenerationNegation(userText)) return false;
  return true;
}

export function buildPersonaImagePrompt(persona: Persona, _userText: string, referenceImages: ChatAttachment[]) {
  const imageSummary = referenceImages.length > 1 ? `本轮共有 ${referenceImages.length} 张参考图，请理解图片之间的上下文关系后再改图。` : "本轮有 1 张参考图，请基于它直接改图。";

  return [
    `当前人设：${persona.name}`,
    "当前人设已开启“生成图像”。请只根据下面的人设内置提示词和用户上传的产品图生成最终图像，不要把本轮文字输入当作主要创作依据：",
    persona.prompt,
    "",
    imageSummary,
    "输出要求：直接生成最终图片。不要只输出提示词、分析步骤、反向提示词或制作建议。尽量保留参考图主体关系、材质、比例和真实光影；除用户明确要求外，不要添加多余元素。",
  ].join("\n");
}

export function getPreviousGeneratedImageMessage(messages: ChatMessage[]) {
  return [...messages].reverse().find((message) => message.role === "assistant" && ((message.imageUrls?.length ?? 0) > 0 || Boolean(message.imageUrl)));
}

export function getPreviousAssistantText(messages: ChatMessage[]) {
  return [...messages].reverse().find((message) => message.role === "assistant" && message.text.trim())?.text.trim() ?? "";
}

/**
 * The local routing decision used by the chat turn orchestrator. Pure function
 * of (text, tool, persona, refs, previous turn) — no React, no fetch — so it is
 * the main correctness seam we unit-test for "不要生成图片 → text", "再来一张
 * → reuse", "抱着奶瓶 → edit", "图1换成图2 → edit", etc.
 */
export function getImageRoutingDecision({
  text,
  activeComposerTool,
  activePersona,
  referenceImages,
  previousAssistantText,
  previousGeneratedImageUrl,
}: {
  text: string;
  activeComposerTool: "image" | null;
  activePersona: Persona | null;
  referenceImages: ChatAttachment[];
  previousAssistantText: string;
  previousGeneratedImageUrl: string;
}): ImageRoutingDecision {
  const explicitOutputIntent = getExplicitOutputIntent(text);
  const personaImagePrompt = activePersona && shouldPersonaGenerateImage(activePersona, text, referenceImages) ? buildPersonaImagePrompt(activePersona, text, referenceImages) : "";
  const usePreviousImagePlan = shouldGenerateImagesFromPrevious(text) && Boolean(previousAssistantText) && !hasTextOnlyCreativeIntent(text);
  const reusePreviousImagePrompt = !referenceImages.length && Boolean(previousGeneratedImageUrl) && isPreviousImageRepeatRequest(text);
  const usePreviousGeneratedImage = !reusePreviousImagePrompt && !referenceImages.length && Boolean(previousGeneratedImageUrl) && shouldEditPreviousGeneratedImage(text);

  if (explicitOutputIntent === "text" || hasImageGenerationNegation(text)) {
    return { shouldGenerate: false, usePreviousImagePlan: false, usePreviousGeneratedImage: false, reusePreviousImagePrompt: false, personaImagePrompt: "" };
  }

  if (explicitOutputIntent !== "image" && activeComposerTool !== "image" && !personaImagePrompt && hasTextOnlyCreativeIntent(text)) {
    return { shouldGenerate: false, usePreviousImagePlan: false, usePreviousGeneratedImage: false, reusePreviousImagePrompt: false, personaImagePrompt: "" };
  }

  return {
    shouldGenerate:
      explicitOutputIntent === "image" ||
      activeComposerTool === "image" ||
      Boolean(personaImagePrompt) ||
      shouldGenerateImageWithReferences(text, referenceImages) ||
      usePreviousImagePlan ||
      usePreviousGeneratedImage ||
      reusePreviousImagePrompt,
    usePreviousImagePlan,
    usePreviousGeneratedImage,
    reusePreviousImagePrompt,
    personaImagePrompt,
  };
}

export function buildReferenceImageRolePrompt(prompt: string, referenceImages: ChatAttachment[]) {
  const images = referenceImages.filter((attachment) => attachment.type === "image" && attachment.dataUrl);
  if (!images.length) return prompt;
  const roles = images.map((reference, index) => `图${index + 1}（${reference.name ?? `reference-${index + 1}.png`}）：作为参考图${index + 1}，保持其主体、结构、色调与风格特征。`).join("\n");
  return `${prompt}\n\n参考图角色说明：\n${roles}\n\n请严格沿用上述参考图的核心元素，按指令调整或扩展，不要丢弃参考图中的关键主体。`;
}
