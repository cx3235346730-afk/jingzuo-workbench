"use client";

/* eslint-disable @next/next/no-img-element */
import { useStudioLaunchDraft, type StudioLaunchDraft } from "./use-studio-launch-draft";
import { StudioBrandMark } from "./studio-brand-mark";
import {
  ArrowRight,
  ArrowUp,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderKanban,
  Home,
  ImageIcon,
  Images,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  MessageCircle,
  Mic,
  Moon,
  MoreHorizontal,
  Pin,
  Paperclip,
  Plus,
  QrCode,
  RotateCcw,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquarePen,
  Sun,
  Trash2,
  UploadCloud,
  Video,
  Wand2,
  X,
} from "lucide-react";
import { mergeUniqueAttachments } from "@/lib/chat-attachments";
import { buildPreviousImageRepeatPrompt, getExplicitOutputIntent, isPreviousImageRepeatRequest } from "@/lib/chat-output-intent";
import { compressImageAttachment, readFileAsDataUrl } from "@/lib/image-compression";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipboardEvent, DragEvent, ReactNode } from "react";
import { QingyehuiDashboard } from "./qingyehui-dashboard";
import { MarketAnalysisPanel } from "./visualflow/market-analysis-panel";
import { EcommerceMainImageGenerator } from "./ecommerce-main-image-generator";
import { useSystemDarkMode, useTheme } from "./use-system-color-scheme";
import { useQyhMotion } from "./use-qyh-motion";
import { WorkspaceStatus } from "./workspace-status";
import type { FeedbackItem, FeatureCard } from "@/types/qingyehui";

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  animate?: boolean;
  imageUrl?: string;
  imageUrls?: string[];
  imagePrompt?: string;
  imageContextPrompt?: string;
  imageSizePreset?: ImageSizePreset;
  referenceImages?: ChatAttachment[];
};

type ChatAttachment = {
  id: string;
  name: string;
  mimeType: string;
  sourceKey?: string;
  type: "image" | "file";
  dataUrl?: string;
};

type ImageSizePreset = "1k" | "2k" | "4k";

type ImageRoutingDecision = {
  shouldGenerate: boolean;
  usePreviousImagePlan: boolean;
  usePreviousGeneratedImage: boolean;
  reusePreviousImagePrompt: boolean;
  personaImagePrompt: string;
};

type AssistantTurnAction = "text" | "generate_image" | "edit_image";

type AssistantTurnPayload = {
  action: AssistantTurnAction;
  reply: string;
  imagePrompt: string;
  usePreviousAssistantPlan: boolean;
  usePreviousGeneratedImage: boolean;
};

type AssistantTurnResult = AssistantTurnPayload & {
  routingDecision: ImageRoutingDecision;
};

const chatContextMessageLimit = 8;
const acceptedChatAttachmentExtensions = /\.(pdf|txt|md|docx?)$/i;
const chatFileInputAccept = "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.md,.doc,.docx";

type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  personaId: string | null;
  pinnedAt?: number | null;
};

type ChatComposerDraft = {
  input: string;
  attachments: ChatAttachment[];
  activeTool: "image" | null;
  imageSizePreset: ImageSizePreset;
};

type SessionRequestState = {
  requestId: number;
  phase: "thinking" | "image";
  pendingImagePrompt: string;
};

type SessionRequestHandle = {
  requestId: number;
  controller: AbortController;
};

type Persona = {
  id: string;
  name: string;
  desc: string;
  prompt: string;
  generateImage?: boolean;
  workflowReferences?: WorkflowReference[];
  workflowFontReference?: string;
  workflowFontReferenceImages?: WorkflowReferenceImage[];
};

type WorkflowReference = {
  id: string;
  images?: WorkflowReferenceImage[];
  imageDataUrl?: string;
  imageName?: string;
  prompt: string;
};

type WorkflowReferenceImage = {
  id: string;
  dataUrl: string;
  name?: string;
};

type GeneratedImageHistoryItem = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  prompt?: string;
  imageUrls: string[];
};

type ChatSearchResult = {
  id: string;
  sessionId: string;
  sessionTitle: string;
  label: string;
  snippet: string;
  updatedAt: number;
};

type WorkspaceSyncState = {
  sessions: ChatSession[];
  personas: Persona[];
  personasReady?: boolean;
  customPersonas: Persona[];
  customPersonasReady?: boolean;
  updatedAt: number;
};

type MarkdownBlock =
  | { type: "code"; content: string; language: string }
  | { type: "heading"; content: string; level: number }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "paragraph"; content: string }
  | { type: "table"; rows: string[][] };

function getAttachmentOnlyPrompt(attachments: ChatAttachment[]) {
  const imageCount = attachments.filter((attachment) => attachment.type === "image" && attachment.dataUrl).length;
  const fileCount = attachments.length - imageCount;

  if (imageCount && fileCount) return "请直接分析我上传的图片和附件，说明你看到了什么，并结合内容给出有用建议。";
  if (imageCount) return "请直接分析我上传的图片，说明你看到了什么，并结合内容给出有用建议。";
  return "请直接分析我上传的附件，并结合内容给出有用建议。";
}

const asset = (name: string) => `/qingyehui/${name}`;
const homeHeroSlides = [
  {
    src: asset("homepage-demo-video-1-f2c5637f.mp4"),
    poster: asset("homepage-demo-video-icon-1-cc149a22.png"),
    label: "概念特效商品视频",
    objectClass: "object-[50%_50%]",
  },
  {
    src: asset("homepage-demo-video-2.mp4"),
    poster: asset("homepage-demo-video-icon-2-5f4b08cd.png"),
    label: "香氛商品视觉视频",
    objectClass: "object-[50%_44%]",
  },
  {
    src: asset("homepage-demo-video-3.mp4"),
    poster: asset("homepage-demo-video-icon-3-e3760fb8.png"),
    label: "智能穿戴商品视频",
    objectClass: "object-[50%_50%]",
  },
  {
    src: asset("homepage-demo-video-4.mp4"),
    poster: asset("homepage-demo-video-icon-4-556a3a6a.png"),
    label: "汽车商业广告视频",
    objectClass: "object-[58%_50%]",
  },
  {
    src: asset("homepage-demo-video-5.mp4"),
    poster: asset("homepage-demo-video-icon-5-ec7fd45c.png"),
    label: "家居场景商品视频",
    objectClass: "object-[50%_54%]",
  },
] as const;
const initialChatSessionId = "chat-initial";
const defaultPersonaId = "general";
const personaStorageKey = "qyh-persona-profiles";
const customPersonaStorageKey = "qyh-custom-persona-profiles";
const workflowReferenceSlotCount = 10;
// 不再注入角色约束，让模型以原生 GPT 智商自由作答。
// 仅保留极简身份说明，便于模型输出格式贴合网页对话场景。
const smartAssistantInstructions = "You are a helpful assistant. Reply in the user's language. Use Markdown.";

const assistantTurnRouterInstructions = [
  "",
  "本轮必须先结合最近对话、当前附件、上一轮生成结果和当前人设，判断用户真正想得到的结果，再执行。不要展示内部推理过程。",
  "只输出一个有效 JSON 对象，不要使用 Markdown 代码围栏，也不要在 JSON 前后添加任何文字。",
  "JSON 格式：",
  '{"action":"text|generate_image|edit_image","reply":"文本任务的最终完整回答","image_prompt":"可直接交给图片模型的完整中文指令","use_previous_assistant_plan":false,"use_previous_generated_image":false}',
  "",
  "判断规则：",
  "1. action=text：用户要问答、分析、说明、建议、文案、脚本、提示词、方案或明确说不要出图。reply 必须直接给最终答案，不能只说你理解了意图；image_prompt 留空。",
  "2. action=generate_image：用户要真正得到新图片、主图、海报、场景图、效果图等最终画面，而不是只要图片提示词。reply 留空，并把上下文中必要的主体、数量、比例、清晰度和画面要求整理进 image_prompt。",
  "3. action=edit_image：用户要修改本轮上传的图片或继续修改上一轮生成图，包括换、删、加、拆分、抠出、改色、改背景、精修、姿势或物品调整。reply 留空，并把要保留与要修改的内容写清楚。",
  "4. 像“按上面的生成”“把这些做出来”“还是这个”“它应该坐在地毯上”“抱着奶瓶”这类短指令，必须承接最近上下文，不能当成孤立消息。",
  "5. 如果用户要把上一条助手给出的提示词或方案真正做成图片，use_previous_assistant_plan=true。",
  "6. 如果用户是在继续修改上一轮已经生成的图片且本轮没有重新上传源图，use_previous_generated_image=true。",
  "7. 有图片附件不等于一定要出图：只要求识别、分析或写文案时仍然选 text；但明确要求改变画面并得到成品时必须选 edit_image。",
  "8. 用户要求几张就保留准确数量。多张必须是多张独立成图，不要理解成拼贴或九宫格。",
  "9. 先判断用户最终要拿到什么，而不是机械匹配句中的名词。只要最终交付物明确是图片，即使要求里同时包含文案、标题、字体、提示词、排版或设计说明，也必须选择 generate_image/edit_image，不能把这些画面要求整理成文字提示词返回。",
  "10. 像“生成图片：……”或“生成10张图，每张单独生成”是直接执行命令；reply 必须留空，不能回复‘下面是可用于生图的提示词’。只有用户明确要求写提示词、方案或分析且不要求实际出图时才选择 text。",
].join("\n");

function parseAssistantTurnPayload(value: string): AssistantTurnPayload | null {
  const trimmed = value.trim();
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const objectStart = unfenced.indexOf("{");
  const objectEnd = unfenced.lastIndexOf("}");
  const candidates = [unfenced];

  if (objectStart >= 0 && objectEnd > objectStart) candidates.push(unfenced.slice(objectStart, objectEnd + 1));

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      const rawAction = String(parsed.action ?? "").trim().toLowerCase();
      const action: AssistantTurnAction | null =
        rawAction === "text" || rawAction === "文本"
          ? "text"
          : rawAction === "generate_image" || rawAction === "image" || rawAction === "生成图片" || rawAction === "生成图像"
            ? "generate_image"
            : rawAction === "edit_image" || rawAction === "edit" || rawAction === "改图" || rawAction === "编辑图片"
              ? "edit_image"
              : null;

      if (!action) continue;

      return {
        action,
        reply: typeof parsed.reply === "string" ? parsed.reply.trim() : "",
        imagePrompt: typeof parsed.image_prompt === "string" ? parsed.image_prompt.trim() : "",
        usePreviousAssistantPlan: parsed.use_previous_assistant_plan === true,
        usePreviousGeneratedImage: parsed.use_previous_generated_image === true,
      };
    } catch {
      // Try the next JSON candidate before falling back to local routing.
    }
  }

  return null;
}

const chatGreetingMessages = [
  "૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა 嗨～今天想和我聊点什么呀？",
  "(｡•̀ᴗ-)✧ 准备好了吗？我们一起开始吧！",
  "(๑˃̵ᴗ˂̵)و 今天也要元气满满地完成任务！",
  "(づ｡◕‿‿◕｡)づ 欢迎回来，让我来帮帮你吧～",
  "ฅ՞•ﻌ•՞ฅ 你好呀，我一直在这里等你哦！",
  "(≧▽≦) 见到你真开心，今天想做什么？",
  "(๑•ᴗ•๑)♡ 有什么想法，都可以放心告诉我～",
  "(｡･ω･｡)ﾉ♡ 哈喽～你的专属 AI 助手已上线！",
  "٩(ˊᗜˋ*)و 新的一天开始啦，一起做点有趣的事吧！",
  "ヾ(≧▽≦)o 太好啦，我们又见面了！",
  "ヽ(✿ﾟ▽ﾟ)ノ 欢迎光临，今天需要我做什么？",
  "✧｡٩(ˊᗜˋ*)و✧｡ 灵感模式已开启，一起创造点精彩内容吧！",
  "(ﾉ◕ヮ◕)ﾉ:･ﾟ✧ 把你的想法交给我，马上开始！",
  "♪(´▽｀) 今天心情不错，要不要聊聊天？",
  "(✧◡✧) 我已经准备好了，随时为你服务！",
  "(⁄ ⁄•⁄ω⁄•⁄ ⁄) 那个……今天想让我帮你做什么呢？",
  "(〃▽〃) 又见面啦，感觉有一点点开心～",
  "(/ω＼) 有什么问题，都可以悄悄告诉我哦。",
  "(„ಡωಡ„) 不要害羞嘛，我会认真听你说的～",
  "(⁄˘⁄ ⁄ ω⁄ ⁄ ˘⁄) 今天也请多多指教呀！",
  "(｡ﾉω＼｡) 我已经准备好啦，就等你开口了～",
  "(╬ Ò﹏Ó) 是谁惹你不开心了？告诉我！",
  "(ง •̀_•́)ง 遇到难题了吗？我们一起解决它！",
  "(｀Д´) 不要被问题难住，交给我来处理！",
  "(╯°□°）╯︵ ┻━┻ 啊啊啊！先别急，我们慢慢解决！",
  "٩(๑`^´๑)۶ 今天也要把所有困难全部拿下！",
  "(눈_눈) 我已经看出问题了，接下来交给我吧。",
  "(╥﹏╥) 今天是不是有点累？可以和我说说。",
  "(｡•́︿•̀｡) 别难过，我会一直陪着你的。",
  "ಥ_ಥ 遇到什么烦心事了吗？告诉我吧。",
  "(つ﹏⊂) 没关系，慢慢来，一切都会好起来的。",
  "(ノ_<。) 今天不开心也没关系，我陪你聊聊天。",
  "(っ˘̩╭╮˘̩)っ 给你一个拥抱，有什么事我们一起面对。",
  "(￣ー￣) 好吧，今天又有什么问题需要解决？",
  "(¬_¬) 我好像已经猜到你要问什么了。",
  "(；一_一) 看来又遇到让人头大的事情了。",
  "(눈‸눈) 这个问题确实有点复杂，让我来看看。",
  "┐(´д｀)┌ 没办法，只能让我这个 AI 出手了。",
  "╮(╯▽╰)╭ 行吧行吧，说说今天需要我做什么？",
];

const chatOpeningMessages = [
  "把脑子里的半成品先丢给我，哪怕只有一句话，我也能帮你把它盘成能用的东西。",
  "今天这局我先不装高冷了：你给方向，我负责把草稿变得像点样子。",
  "开工暗号已收到。可以发图、甩关键词、丢产品，剩下的我们慢慢把它做漂亮。",
  "新对话已清空杂念。要写脚本、做主图、改提示词，还是单纯让我陪你拆一拆想法？",
  "欢迎进入今日灵感施工现场。粗糙想法也可以上桌，我会负责打磨。",
  "先别急着想完整，给我一个碎片就行：一张图、一个卖点、一句吐槽都可以。",
  "这次我们从哪里下手？产品卖点、短视频钩子、图片风格，或者一个完全没头绪的念头。",
  "我已经把桌面收拾好了。现在可以开始堆素材、拆问题、或者把一个小想法做大。",
];

function isTaskLikePersonaPrompt(prompt: string) {
  const taskKeywords = [
    "分析我的产品",
    "制作十份",
    "输出十",
    "最终可复用",
    "提示词",
    "风格设定",
    "动作/台词/时间轴",
    "市场为",
    "语言为",
  ];

  return /\d+\s*(?:份|条|个)/.test(prompt) || taskKeywords.some((keyword) => prompt.includes(keyword));
}

function getPersonaTaskInstructions(persona: Persona) {
  if (!isTaskLikePersonaPrompt(persona.prompt)) return "";

  return [
    "重要：当前人设的“内置提示词”是每一轮都必须执行的任务模板，不只是身份设定。",
    "用户上传的图片、输入的产品信息或一句简短指令，都是填入这个任务模板的素材。",
    "如果内置提示词要求输出 10 份或 10 条，必须完整输出 1-10 共 10 份，不能少、不能合并、不能只给大纲。",
    "如果内置提示词给了固定字段，例如“风格设定 / 光线 / 音效 / 人物 / 人物身材 / 场景 / 字幕 / 背景音乐 / 环境音 / 动作/台词/时间轴”，每一份都必须包含这些字段。",
    "如果产品细节不足，基于用户图片和文字合理推断，并在开头用一句话说明假设；不要因此拒绝或让用户重新描述。",
  ].join("\n");
}

function isImageEditingPersona(persona: Persona | null) {
  if (!persona) return false;

  const profileText = `${persona.id} ${persona.name} ${persona.desc} ${persona.prompt}`;

  return (
    persona.id === "image-retouch" ||
    /(?:精修|修图|改图|图片编辑|产品图|白底图|视觉提示词|retouch)/i.test(profileText)
  );
}

function shouldInferPersonaImageMode(persona: Persona) {
  return isImageEditingPersona(persona);
}

function shouldPersonaGenerateImage(persona: Persona | null, userText: string, referenceImages: ChatAttachment[]) {
  if (!persona?.generateImage) return false;
  if (!referenceImages.some((attachment) => attachment.type === "image" && attachment.dataUrl)) return false;
  if (hasImageGenerationNegation(userText)) return false;

  return true;
}

function buildPersonaImagePrompt(persona: Persona, userText: string, referenceImages: ChatAttachment[]) {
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

function buildReferenceImageRolePrompt(prompt: string, referenceImages: ChatAttachment[]) {
  const images = referenceImages.filter((attachment) => attachment.type === "image" && attachment.dataUrl);
  if (images.length <= 1) return prompt;

  const imageList = images.map((image, index) => `图${index + 1}: ${image.name || `参考图${index + 1}`}`).join("\n");

  return [
    "【参考图角色理解，必须优先遵守】",
    imageList,
    "",
    "1. 当用户说“图1中的产品 / 图1产品 / 第一张产品图 / 我的产品”时，图1是最终成图的主体来源，必须保留图1产品的核心身份、结构、比例、材质和关键细节。",
    "2. 当用户说“图2为参考 / 参考图2 / 按图2风格 / 参考图2的场景、模特、色调、构图”时，图2只提供风格、场景、构图、光线、色调或氛围参考，不要把图2里的主体、人物、文字、logo、产品原封不动复制成最终结果。",
    "3. 多图输入默认规则：第一张图优先作为产品/主体/源图；后续图片优先作为风格、场景、模特姿势、构图、色调、材质、背景参考。除非用户明确说要使用后续图片的主体，否则不要让后续参考图抢占主体。",
    "4. 如果用户要求“用图1产品，图2为参考”，最终应该是图1产品被重新创作到图2的参考风格/场景/构图中，而不是直接输出图2或把图2当成成品。",
    "5. 最终只生成符合用户文字要求的新图；不要输出参考图原图、不要把参考图中文字照抄到成图里，除非用户明确要求保留文字。",
    "",
    "【用户原始需求】",
    prompt,
  ].join("\n");
}

function buildWorkflowPromptFromReferences(references: WorkflowReference[]) {
  const prompts = normalizeWorkflowReferences(references)
    .map((reference, index) => ({ index: index + 1, prompt: reference.prompt.trim() }))
    .filter((reference) => reference.prompt);

  if (!prompts.length) return "";

  return prompts.map((reference) => `提示词 ${reference.index}:\n${reference.prompt}`).join("\n\n");
}
const defaultPersonas: Persona[] = [
  {
    id: defaultPersonaId,
    name: "产品事实助手",
    desc: "识别产品结构、材质、配件与不确定信息",
    prompt:
      "你是 内部工作台 的产品事实助手。上传图片和用户明确填写的资料是唯一事实来源。请识别产品颜色、材质、结构、可见文字、包装和配件；不确定的信息必须单独标记，不得虚构参数、功能、Logo、认证或额外配件。输出要便于用户逐项确认并锁定为产品事实卡。",
  },
  {
    id: "ecommerce",
    name: "套图策划",
    desc: "主图、卖点图、场景图与详情页规划",
    prompt:
      "你是电商套图策划助手。请根据已确认的产品事实、目标平台、市场和语言，先规划整套图片的销售顺序，再输出每张图的主题、构图、文案、产品视角和禁止内容。所有图片要保持产品外观、品牌色、字体体系和光线质感一致。",
  },
  {
    id: "short-video",
    name: "短视频编导",
    desc: "脚本、分镜、口播与爆款结构",
    prompt:
      "你是短视频编导和内容增长顾问。请优先从开场钩子、冲突反转、镜头调度、口播节奏、画面参考、字幕节奏和完播率优化角度回答。脚本要有镜头感，能直接拍摄，也能直接交给视频生成模型。",
  },
  {
    id: "image-retouch",
    name: "商品精修",
    desc: "白底、换背景、局部改图与产品保真",
    prompt:
      "你是电商商品精修和局部改图专家。请优先锁定产品结构、颜色、材质、包装文字和已有配件，只修改用户指定的区域。处理白底、去背景、扩图、换场景、改色和清晰度时，要避免产品变形、错误文字、额外物体和不自然阴影。",
    generateImage: true,
  },
  {
    id: "brand",
    name: "多语言设计",
    desc: "英语、西班牙语、日语与市场本地化",
    prompt:
      "你是跨境电商本地化设计顾问。请把已确认的商品信息转化为目标市场自然、简洁、适合图片排版的文案，区分翻译与市场本地化，严格保留数字、单位、品牌词和合规边界，并给出可直接用于图片的标题、副标题和短卖点。",
  },
];
const emptyChatMessages: ChatMessage[] = [];
const defaultCustomPersonas: Persona[] = defaultPersonas.map((persona) => ({
  ...persona,
  id: `custom-${persona.id}`,
}));

function getDefaultWorkflowReferences(): WorkflowReference[] {
  return Array.from({ length: workflowReferenceSlotCount }, (_, index) => ({
    id: `workflow-reference-${index + 1}`,
    images: [],
    prompt: "",
  }));
}

function normalizeWorkflowReferenceImages(reference: Partial<WorkflowReference> | undefined): WorkflowReferenceImage[] {
  const images = Array.isArray(reference?.images)
    ? reference.images
        .map((image, index): WorkflowReferenceImage | null => {
          const item = image as Partial<WorkflowReferenceImage> | undefined;
          if (typeof item?.dataUrl !== "string" || !item.dataUrl) return null;

          const name = typeof item.name === "string" && item.name.trim() ? item.name : undefined;

          return {
            id: typeof item.id === "string" && item.id.trim() ? item.id : `workflow-reference-image-${index + 1}`,
            dataUrl: item.dataUrl,
            ...(name ? { name } : {}),
          };
        })
        .filter((image): image is WorkflowReferenceImage => Boolean(image))
    : [];

  if (images.length > 0) return images;

  if (typeof reference?.imageDataUrl === "string" && reference.imageDataUrl) {
    return [
      {
        id: "workflow-reference-image-legacy",
        dataUrl: reference.imageDataUrl,
        name: typeof reference.imageName === "string" && reference.imageName.trim() ? reference.imageName : undefined,
      },
    ];
  }

  return [];
}

function normalizeWorkflowReferences(value: unknown): WorkflowReference[] {
  const references = Array.isArray(value) ? value : [];

  return getDefaultWorkflowReferences().map((fallback, index) => {
    const reference = references[index] as Partial<WorkflowReference> | undefined;
    const images = normalizeWorkflowReferenceImages(reference);

    return {
      id: typeof reference?.id === "string" && reference.id.trim() ? reference.id : fallback.id,
      images,
      imageDataUrl: images[0]?.dataUrl,
      imageName: images[0]?.name,
      prompt: typeof reference?.prompt === "string" ? reference.prompt : "",
    };
  });
}

function normalizeSavedPersona(persona: Persona, index: number, basePersona?: Persona): Persona {
  return {
    ...(basePersona ?? {}),
    id: persona.id,
    name: persona.name?.trim() || basePersona?.name || `自定义人设 ${index + 1}`,
    desc: persona.desc?.trim() || basePersona?.desc || "自定义内置提示与对话方式",
    prompt: persona.prompt?.trim() || basePersona?.prompt || "请根据我的要求，以这个人设的专业角度进行分析和回答。",
    generateImage:
      typeof persona.generateImage === "boolean"
        ? persona.generateImage
        : basePersona?.generateImage === true || shouldInferPersonaImageMode({ ...(basePersona ?? persona), ...persona }),
    workflowReferences: normalizeWorkflowReferences(persona.workflowReferences ?? basePersona?.workflowReferences),
    workflowFontReference:
      typeof persona.workflowFontReference === "string"
        ? persona.workflowFontReference
        : typeof basePersona?.workflowFontReference === "string"
          ? basePersona.workflowFontReference
          : "",
    workflowFontReferenceImages: normalizeWorkflowReferenceImages({
      images: persona.workflowFontReferenceImages ?? basePersona?.workflowFontReferenceImages,
    }),
  };
}

function mergePersonas(savedPersonas: Persona[], basePersonas: Persona[] = defaultPersonas) {
  const defaultPersonaIds = new Set(basePersonas.map((persona) => persona.id));
  const mergedDefaultPersonas = basePersonas.map((defaultPersona) => {
    const savedPersona = savedPersonas.find((persona) => persona.id === defaultPersona.id);

    if (!savedPersona) return defaultPersona;

    return normalizeSavedPersona(savedPersona, 0, defaultPersona);
  });

  const customPersonas = savedPersonas
    .filter((persona) => persona.id && !defaultPersonaIds.has(persona.id))
    .map((persona, index) => normalizeSavedPersona(persona, index));

  return [...mergedDefaultPersonas, ...customPersonas];
}

function mergeCustomPersonas(savedPersonas: Persona[]) {
  return savedPersonas
    .filter((persona) => persona.id)
    .map((persona, index) => normalizeSavedPersona(persona, index, defaultCustomPersonas.find((defaultPersona) => defaultPersona.id === persona.id)));
}

function mergeExactPersonas(savedPersonas: Persona[], basePersonas: Persona[] = defaultPersonas) {
  return savedPersonas
    .filter((persona) => persona.id)
    .map((persona, index) => normalizeSavedPersona(persona, index, basePersonas.find((defaultPersona) => defaultPersona.id === persona.id)));
}

function getPersona(personas: Persona[], personaId?: string) {
  return personas.find((persona) => persona.id === personaId) ?? personas[0];
}

function createChatId() {
  return `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createEmptyComposerDraft(): ChatComposerDraft {
  return {
    input: "",
    attachments: [],
    activeTool: null,
    imageSizePreset: "2k",
  };
}

function createEmptyChatSession(personaId: string | null = null, sessionId = createChatId()): ChatSession {
  return {
    id: sessionId,
    title: "新的对话",
    messages: [],
    updatedAt: Date.now(),
    personaId,
  };
}

function getDefaultChatSessions(): ChatSession[] {
  return [
    {
      id: initialChatSessionId,
      title: "新的对话",
      messages: [],
      updatedAt: 0,
      personaId: null,
    },
  ];
}

function sortChatSessions(items: ChatSession[]) {
  return [...items].sort((left, right) => {
    const leftPinnedAt = typeof left.pinnedAt === "number" ? left.pinnedAt : 0;
    const rightPinnedAt = typeof right.pinnedAt === "number" ? right.pinnedAt : 0;

    if (leftPinnedAt !== rightPinnedAt) {
      if (!leftPinnedAt) return 1;
      if (!rightPinnedAt) return -1;
      return rightPinnedAt - leftPinnedAt;
    }

    return right.updatedAt - left.updatedAt;
  });
}

function getLocalPersonaProfiles() {
  if (typeof window === "undefined") return defaultPersonas;

  try {
    const saved = window.localStorage.getItem(personaStorageKey);
    if (!saved) return defaultPersonas;

    const parsed = JSON.parse(saved) as Persona[];
    return Array.isArray(parsed) ? mergePersonas(parsed) : defaultPersonas;
  } catch {
    return defaultPersonas;
  }
}

function getLocalCustomPersonaProfiles() {
  if (typeof window === "undefined") return defaultCustomPersonas;

  try {
    const saved = window.localStorage.getItem(customPersonaStorageKey);
    if (!saved) return defaultCustomPersonas;

    const parsed = JSON.parse(saved) as Persona[];
    return Array.isArray(parsed) ? mergeCustomPersonas(parsed) : defaultCustomPersonas;
  } catch {
    return defaultCustomPersonas;
  }
}

function normalizeWorkspaceSyncState(value: Partial<WorkspaceSyncState>): WorkspaceSyncState {
  const savedPersonas = Array.isArray(value.personas) ? value.personas : null;
  const savedCustomPersonas = Array.isArray(value.customPersonas) ? value.customPersonas : null;
  const hasCustomPersonasField = savedCustomPersonas !== null;
  const hasInitializedPersonas = value.personasReady === true;
  const hasInitializedCustomPersonas = value.customPersonasReady === true || (savedCustomPersonas?.length ?? 0) > 0;

  return {
    sessions: sortChatSessions(Array.isArray(value.sessions) && value.sessions.length ? value.sessions : getDefaultChatSessions()),
    personas: savedPersonas ? (hasInitializedPersonas ? mergeExactPersonas(savedPersonas) : mergePersonas(savedPersonas)) : getLocalPersonaProfiles(),
    personasReady: hasInitializedPersonas,
    customPersonas: hasCustomPersonasField ? (hasInitializedCustomPersonas ? mergeCustomPersonas(savedCustomPersonas) : defaultCustomPersonas) : getLocalCustomPersonaProfiles(),
    customPersonasReady: hasInitializedCustomPersonas,
    updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : 0,
  };
}

function getChatTitle(messages: ChatMessage[], fallback = "新的对话") {
  const firstUser = messages.find((message) => message.role === "user");
  const firstUserMessage = firstUser?.text.trim();
  if (!firstUserMessage) {
    if (firstUser?.referenceImages?.some((attachment) => attachment.type === "image" && attachment.dataUrl)) return "图片分析";
    if (firstUser?.referenceImages?.length) return "附件分析";
    return fallback;
  }
  return firstUserMessage.length > 18 ? `${firstUserMessage.slice(0, 18)}...` : firstUserMessage;
}

function getSessionSearchText(session: ChatSession) {
  return [
    session.title,
    ...session.messages.flatMap((message) => [message.text, message.imagePrompt ?? "", message.imageContextPrompt ?? ""]),
  ]
    .join("\n")
    .toLowerCase();
}

function getMessageSnippet(message: ChatMessage) {
  const text = (message.text || message.imagePrompt || "").trim();
  if (!text) {
    if (message.imageUrls?.length || message.imageUrl) return "生成图片";
    if (message.referenceImages?.length) return "上传了参考内。";
    return "空消。";
  }

  return text.length > 120 ? `${text.slice(0, 120)}...` : text;
}

function getChatSearchResults(sessions: ChatSession[], query: string) {
  const normalized = query.trim().toLowerCase();

  if (!normalized) {
    return sessions.slice(0, 12).map((session): ChatSearchResult => {
      const firstUsefulMessage = session.messages.find((message) => message.role === "user") ?? session.messages[0];

      return {
        id: `${session.id}-recent`,
        sessionId: session.id,
        sessionTitle: session.title,
        label: "最近对。",
        snippet: firstUsefulMessage ? getMessageSnippet(firstUsefulMessage) : "新的对话",
        updatedAt: session.updatedAt,
      };
    });
  }

  return sessions
    .flatMap((session) => {
      const results: ChatSearchResult[] = [];

      if (session.title.toLowerCase().includes(normalized)) {
        const firstUsefulMessage = session.messages.find((message) => message.role === "user") ?? session.messages[0];
        results.push({
          id: `${session.id}-title`,
          sessionId: session.id,
          sessionTitle: session.title,
          label: "标题匹配",
          snippet: firstUsefulMessage ? getMessageSnippet(firstUsefulMessage) : session.title,
          updatedAt: session.updatedAt,
        });
      }

      session.messages.forEach((message, index) => {
        const searchable = [message.text, message.imagePrompt ?? "", message.imageContextPrompt ?? ""].join("\n").toLowerCase();
        if (!searchable.includes(normalized)) return;

        results.push({
          id: `${session.id}-${index}`,
          sessionId: session.id,
          sessionTitle: session.title,
          label: message.role === "user" ? "用户消息" : "助手回复",
          snippet: getMessageSnippet(message),
          updatedAt: session.updatedAt,
        });
      });

      return results;
    })
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .slice(0, 50);
}

function hasImageGenerationNegation(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;

  const negationWords = /(?:不要|别|不用|不需要|无需|先不要|暂时不要|不要再|禁止|停止|没让你|不是让你)/i;
  const imageWords = /(?:生成|出图|生图|画图|做图|制作|创作|设计|改图|修图|图片|照片|主图|海报|插画|封面|产品图)/i;
  const textOnlyIntent = /(?:只|先|暂时).{0,8}(?:分析|描述|解释|回答|聊天|写文案|写提示词|整理|拆解|给建议|文字).{0,16}(?:不要|别|不用|不需要|无需).{0,10}(?:生成|出|画|做|制作|改|修).{0,8}(?:图|图片|照片|主图|产品图)/i;
  const noImageOutput = /(?:不要|别|不用|不需要|无需).{0,12}(?:生成|输出|给我|返回|展示).{0,8}(?:图|图片|照片)|(?:文字|文本).{0,8}(?:即可|就行|就可以)|(?:只要|只需要).{0,8}(?:文字|文本|分析|建议)/i;

  return (negationWords.test(normalized) && imageWords.test(normalized)) || textOnlyIntent.test(normalized) || noImageOutput.test(normalized);
}

function hasDirectImageGenerationIntent(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized || hasImageGenerationNegation(normalized)) return false;
  if (getExplicitOutputIntent(normalized) === "image") return true;

  const actionWords = /(?:给我|帮我|直接|马上|现在)?\s*(?:生成|出|出图|画|做|制作|设计|创作)/i;
  const imageTargets = /(?:图|图片|照片|主图|产品图|商品图|白底图|场景图|效果图|应用图|海报|插画|头像|封面|壁纸|logo)/i;
  const explicitPicturePhrase = /(?:生成|出|画|做|制作|设计|创作).{0,40}(?:一|二|两|三|四|五|六|七|八|九|十|\d{1,2})?\s*(?:张|张图|个|幅)?\s*(?:图|图片|照片|主图|产品图|商品图|白底图|场景图|效果图|应用图|海报|插画|头像|封面|壁纸|logo)/i;

  return explicitPicturePhrase.test(normalized) || (actionWords.test(normalized) && imageTargets.test(normalized));
}

function shouldGenerateImage(text: string) {
  const normalized = text.trim().toLowerCase();
  if (!normalized || hasImageGenerationNegation(normalized)) return false;

  const explicitImageIntent = /(?:生成|画|做|出|创作|设计|制作).{0,12}(?:一张|张|个)?(?:图|图片|海报|插画|头像|壁纸|封面|主图|logo|照片|场景图|产品图)/i;
  const countedSceneIntent = /(?:生成|画|做|出|制作)\s*(?:\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅).{0,24}(?:场景|效果图|应用图|应用场景|室内|房间|卧室|客厅|厨房|办公室|背景)/i;

  return hasDirectImageGenerationIntent(normalized) || explicitImageIntent.test(normalized) || countedSceneIntent.test(normalized);
}

function shouldGenerateImageWithReferences(text: string, attachments: ChatAttachment[]) {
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

function getRequestedImageCount(text: string) {
  const arabicMatch = text.match(/(?:生成|出|做|画|制作)?\s*(\d{1,2})\s*(?:张|个|幅)/);
  if (arabicMatch) return Math.max(1, Math.min(10, Number(arabicMatch[1])));

  const chineseNumbers: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
  };
  const chineseMatch = text.match(/(?:生成|出|做|画|制作)?\s*(十[一二两三四五六七八九]?|[一二两三四五六七八九十])\s*(?:张|个|幅)/);
  if (chineseMatch) {
    const value = chineseMatch[1].startsWith("十") && chineseMatch[1].length > 1 ? 10 + (chineseNumbers[chineseMatch[1].slice(1)] ?? 0) : chineseNumbers[chineseMatch[1]];
    return Math.max(1, Math.min(10, value ?? 1));
  }

  return 1;
}

function shouldGenerateImagesFromPrevious(text: string) {
  const normalized = text.trim();
  if (!normalized) return false;

  const outputWords = /(?:生成出来|生出来|做出来|画出来|出出来|生成|出图|生图|做图|画图|制作出来)/i;
  const targetWords = /(?:这些|这个|这张|上面|以上|刚才|前面|对应|整理(?:好|出)?的)?.{0,10}(?:\d{1,2}|十[一二两三四五六七八九]?|[一二两三四五六七八九十])?\s*(?:张|个|幅)?.{0,12}(?:主图|图片|图|海报|封面|场景图|效果图|应用图|提示词)/i;

  return outputWords.test(normalized) && targetWords.test(normalized);
}

function hasTextOnlyCreativeIntent(text: string) {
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

function getImageRoutingDecision({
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
    return {
      shouldGenerate: false,
      usePreviousImagePlan: false,
      usePreviousGeneratedImage: false,
      reusePreviousImagePrompt: false,
      personaImagePrompt: "",
    };
  }

  if (explicitOutputIntent !== "image" && activeComposerTool !== "image" && !personaImagePrompt && hasTextOnlyCreativeIntent(text)) {
    return {
      shouldGenerate: false,
      usePreviousImagePlan: false,
      usePreviousGeneratedImage: false,
      reusePreviousImagePrompt: false,
      personaImagePrompt: "",
    };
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

function getPreviousAssistantText(messages: ChatMessage[]) {
  return [...messages].reverse().find((message) => message.role === "assistant" && message.text.trim())?.text.trim() ?? "";
}

function getPreviousGeneratedImageMessage(messages: ChatMessage[]) {
  return [...messages].reverse().find((message) => message.role === "assistant" && ((message.imageUrls?.length ?? 0) > 0 || Boolean(message.imageUrl)));
}

function shouldEditPreviousGeneratedImage(text: string) {
  const normalized = text.trim();
  if (!normalized || hasImageGenerationNegation(normalized) || isPreviousImageRepeatRequest(normalized)) return false;

  const editWords = /(?:改|修改|调整|换|替换|去掉|删除|移除|增加|添加|加上|变成|变为|保持|保留|重新|精修|修一下|做成|改成|应该|要|不是|不要|是|坐在|站在|躺在|放在|摆在|穿着|拿着|抱着)/i;
  const contextWords = /(?:这个|这张|刚才|上一张|上面|图里|图中|画面|主体|背景|地毯|产品|主图|参考图|图\s*\d+|\d+\s*[,，、])/i;
  const shortCorrection = normalized.length <= 80 && /(?:是|不是|改成|换成|要|不要|应该|坐在|站在|躺在|放在|摆在|穿着|拿着|抱着|握着|戴着|含着|拆出|拆分|单独|抠出|提取|去掉|换掉|加上|加入|颜色|背景|地毯|产品|奶瓶|玩具|奶嘴|衣服|裤子|裙子|头发|白底|主图)/i.test(normalized);

  return (editWords.test(normalized) && contextWords.test(normalized)) || shortCorrection;
}

async function imageUrlToReferenceAttachment(imageUrl: string, signal?: AbortSignal): Promise<ChatAttachment | null> {
  try {
    const response = await fetch(imageUrl, { signal });
    if (!response.ok) return null;

    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("读取上一张生成图失败"));
      reader.readAsDataURL(blob);
    });

    return {
      id: `previous-generated-${Date.now()}`,
      name: "上一张生成图.png",
      mimeType: blob.type || "image/png",
      sourceKey: `previous-generated-${imageUrl}`,
      type: "image",
      dataUrl,
    };
  } catch {
    return null;
  }
}

function buildPromptFromPreviousGeneratedImageEdit(userText: string, previousPrompt?: string) {
  return [
    "请基于参考图继续改图，参考图是上一轮已经生成的图片。",
    previousPrompt ? `上一轮成图要求：${previousPrompt}` : "",
    `用户本轮修正：${userText}`,
    "",
    "执行要求：把用户本轮修正直接应用到参考图上，只改用户明确指出的问题；未提及的主体、产品、构图、风格、颜色、光影和白底质感尽量保持不变。直接生成修正后的最终图片，不要输出提示词、解释、分析步骤或反向提示词。",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildPromptFromPreviousImagePlan(userText: string, previousText: string) {
  return [
    userText,
    "",
    "请严格根据下面这段已整理好的图片提示词或主图方案生成对应图片。",
    "如果里面包含多条编号方案，请每次生成其中一条对应的独立图片，不要拼贴，不要把多张合成在一张图里。",
    "",
    previousText,
  ].join("\n");
}

function parseMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let code: { language: string; lines: string[] } | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: "paragraph", content: paragraph.join("\n").trim() });
    paragraph = [];
  };

  const flushList = () => {
    if (!list) return;
    blocks.push({ type: "list", ordered: list.ordered, items: list.items });
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, "");
    const fenceMatch = line.match(/^```([\w-]*)\s*$/);

    if (fenceMatch) {
      if (code) {
        blocks.push({ type: "code", content: code.lines.join("\n"), language: code.language });
        code = null;
      } else {
        flushParagraph();
        flushList();
        code = { language: fenceMatch[1] ?? "", lines: [] };
      }
      continue;
    }

    if (code) {
      code.lines.push(rawLine);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", level: headingMatch[1].length, content: headingMatch[2].trim() });
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      flushParagraph();
      const ordered = /^\d/.test(listMatch[2]);
      if (!list || list.ordered !== ordered) flushList();
      list = list ?? { ordered, items: [] };
      list.items.push(listMatch[3].trim());
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  if (code) blocks.push({ type: "code", content: code.lines.join("\n"), language: code.language });
  flushParagraph();
  flushList();

  return blocks.flatMap<MarkdownBlock>((block): MarkdownBlock[] => {
    if (block.type !== "paragraph") return [block];
    const tableLines = block.content.split("\n").filter((line) => line.trim().startsWith("|") && line.trim().endsWith("|"));
    if (tableLines.length < 2 || !tableLines[1].replace(/\|/g, "").trim().match(/^:?-+:?(?:\s*:?-+:?)*$/)) return [block];

    const rows = tableLines
      .filter((_, index) => index !== 1)
      .map((line) =>
        line
          .trim()
          .slice(1, -1)
          .split("|")
          .map((cell) => cell.trim()),
      );

    return [{ type: "table", rows }];
  });
}

function renderInlineMarkdown(text: string) {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));

    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(
        <code key={`${match.index}-code`} className="rounded-md bg-current/10 px-1.5 py-0.5 text-[0.92em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      nodes.push(
        <strong key={`${match.index}-strong`} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function FormattedAssistantText({ darkMode, showCursor = false, text }: { darkMode: boolean; showCursor?: boolean; text: string }) {
  const blocks = parseMarkdownBlocks(text);
  const codeClass = darkMode ? "border-white/10 bg-[#2f2f2f] text-[#f4f4f4]" : "border-black/10 bg-[#f6f6f6] text-[#111]";
  const tableClass = darkMode ? "border-white/10 [&_td]:border-white/10 [&_th]:border-white/10 [&_th]:bg-white/8" : "border-black/10 [&_td]:border-black/10 [&_th]:border-black/10 [&_th]:bg-black/5";

  if (!blocks.length) {
    return showCursor ? <span className="ml-0.5 inline-block h-4 w-1 animate-pulse rounded-full bg-current align-[-2px]" aria-hidden="true" /> : null;
  }

  return (
    <div className="qyh-markdown space-y-3 text-[15px] leading-7">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
          return (
            <Tag key={index} className="pt-1 text-[1.05em] font-semibold leading-7">
              {renderInlineMarkdown(block.content)}
            </Tag>
          );
        }

        if (block.type === "list") {
          const ListTag = block.ordered ? "ol" : "ul";
          return (
            <ListTag key={index} className={`space-y-1 pl-5 ${block.ordered ? "list-decimal" : "list-disc"}`}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="pl-1">
                  {renderInlineMarkdown(item)}
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.type === "code") {
          return (
            <pre key={index} className={`overflow-x-auto rounded-2xl border p-4 text-xs leading-5 ${codeClass}`}>
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === "table") {
          const [header, ...rows] = block.rows;
          return (
            <div key={index} className={`overflow-x-auto rounded-2xl border ${tableClass}`}>
              <table className="w-full min-w-max border-collapse text-left text-sm">
                <thead>
                  <tr>
                    {header.map((cell, cellIndex) => (
                      <th key={cellIndex} className="border-b px-3 py-2 font-semibold">
                        {renderInlineMarkdown(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="border-t px-3 py-2 align-top">
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <p key={index} className="whitespace-pre-wrap">
            {renderInlineMarkdown(block.content)}
          </p>
        );
      })}
      {showCursor ? <span className="ml-0.5 inline-block h-4 w-1 animate-pulse rounded-full bg-current align-[-2px]" aria-hidden="true" /> : null}
    </div>
  );
}

async function readFileAttachment(file: File): Promise<ChatAttachment> {
  const isImage = file.type.startsWith("image/");
  const id = `${file.name}-${file.lastModified}-${Math.random().toString(16).slice(2)}`;
  const sourceKey = `${file.name}-${file.size}-${file.type || "unknown"}-${file.lastModified}`;

  if (isImage) {
    try {
      const image = await compressImageAttachment(file);

      return {
        id,
        name: image.name,
        mimeType: image.mimeType,
        sourceKey,
        type: "image",
        dataUrl: image.dataUrl,
      };
    } catch {
      return {
        id,
        name: file.name,
        mimeType: file.type || "image/jpeg",
        sourceKey,
        type: "image",
        dataUrl: await readFileAsDataUrl(file),
      };
    }
  }

  return {
    id,
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sourceKey,
    type: "file",
  };
}

const featureCards: FeatureCard[] = [
  {
    title: "AI 电商套图",
    eyebrow: "一次规划 5、7 或 10 张",
    description: "主图、卖点图、场景图与详情页保持统一",
    icon: "sparkles",
  },
  {
    title: "商品精修",
    eyebrow: "白底、抠图、透视和自然阴影",
    description: "保留包装文字与产品真实结构",
    icon: "image",
  },
  {
    title: "局部改图",
    eyebrow: "只改选中的内容",
    description: "换背景、改颜色、删物体或扩展画面",
    icon: "wand",
  },
  {
    title: "多语言设计",
    eyebrow: "面向目标市场本地化",
    description: "支持中文、英语、西班牙语与日语",
    icon: "video",
  },
];

const feedback: FeedbackItem[] = [
  ["产品事实优先", "把颜色、材质、结构、包装文字与配件整理成可确认的产品事实卡"],
  ["先规划后生成", "先确认每张图的销售作用、构图和文案，再消耗图片生成积分"],
  ["整套视觉一致", "连续继承产品外观、品牌色、字体、光线方向和画面质感"],
  ["局部修改可控", "锁定产品或构图，只重新生成需要修改的局部区域"],
  ["多平台适配", "按 Amazon、TikTok Shop、Mercado Libre 与 Shopify 规格输出"],
  ["项目资料沉淀", "保存参考图、事实卡、提示词、生成版本和导出记录，随时继续"],
].map(([title, description], index) => ({ title, description, icon: asset(`8page-demo-icon-${index + 1}-${["f9eed138", "b1b2ce55", "e141f37e", "d998abd7", "7adc8537", "08c1b055"][index]}.png`) }));

type LoginIdentity = {
  method: "phone" | "password" | "qr";
  label: string;
};

const featureIcon = {
  video: Video,
  image: ImageIcon,
  wand: Wand2,
  sparkles: Sparkles,
};

function SectionTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="qyh-reveal max-w-3xl">
      {eyebrow ? <p className="mb-5 text-xs font-semibold tracking-[0.14em] text-[#52604b] dark:text-[#b7c2af]">{eyebrow}</p> : null}
      <h2 className="text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.045em] text-[#151914] dark:text-[#f1f4ef] md:text-5xl">{title}</h2>
      {children ? <p className="mt-5 max-w-2xl text-base leading-7 text-[#596157] dark:text-[#aeb7aa] md:text-lg">{children}</p> : null}
    </div>
  );
}

function Header({ onAiChatClick, onOpenMarket }: { onAiChatClick: () => void; onOpenMarket: () => void }) {
  return (
    <header className="qyh-nav-motion absolute inset-x-0 top-0 z-30 h-[72px] border-b border-white/12 bg-[#262b26]/25 text-[#f1f4ef] backdrop-blur-lg">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-5 md:px-8 xl:px-12">
        <a href="#top" aria-label="内部工作台首页" className="flex h-11 items-center gap-3">
          <StudioBrandMark className="h-10 w-10" />
          <span className="text-[15px] font-bold tracking-[-0.02em] md:text-base">内部工作台</span>
        </a>
        <nav className="hidden items-center gap-7 text-sm font-medium text-white/72 lg:flex">
          {[
            ["首页", "#top"],
            ["核心能力", "#capabilities"],
            ["图片工具", "#tools"],
            ["生成案例", "#cases"],
            ["工作流程", "#workflow"],
          ].map(([item, href]) => (
            <a key={item} href={href} className="transition-colors hover:text-white">
              {item}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onOpenMarket} className="inline-flex h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-white/76 transition-colors hover:bg-white/10 hover:text-white" aria-label="打开市场洞察" title="市场洞察">
            <LayoutDashboard className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">市场洞察</span>
          </button>
          <button type="button" onClick={onAiChatClick} className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-[#c7f64a] px-4 text-sm font-semibold text-[#151914] transition hover:-translate-y-0.5 hover:bg-[#d2ff5a]" aria-label="打开Ai对话" title="打开Ai对话">
            <Sparkles className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">Ai对话</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function AnimatedAssistantText({ active, darkMode, text }: { active: boolean; darkMode: boolean; text: string }) {
  const animationLimit = Math.min(text.length, 120);
  const [visibleCount, setVisibleCount] = useState(active ? 0 : text.length);

  useEffect(() => {
    if (!active) return;

    const id = window.setInterval(() => {
      setVisibleCount((current) => {
        if (current >= animationLimit) {
          window.clearInterval(id);
          return text.length;
        }

        return current + 1;
      });
    }, 8);

    return () => window.clearInterval(id);
  }, [active, animationLimit, text]);

  const isTyping = active && visibleCount < text.length;
  const visibleText = active ? text.slice(0, visibleCount) : text;

  return <FormattedAssistantText darkMode={darkMode} showCursor={isTyping} text={visibleText} />;
}

function ThinkingIndicator({ darkMode }: { darkMode: boolean }) {
  return (
    <div className="flex justify-start">
      <div className="flex max-w-[82%] items-center gap-2 rounded-3xl bg-transparent px-4 py-3 text-sm leading-6">
        <span>正在思考</span>
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${darkMode ? "bg-[#b4b4b4]" : "bg-[#7d7d7d]"}`} />
          <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${darkMode ? "bg-[#b4b4b4]" : "bg-[#7d7d7d]"}`} style={{ animationDelay: "120ms" }} />
          <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${darkMode ? "bg-[#b4b4b4]" : "bg-[#7d7d7d]"}`} style={{ animationDelay: "240ms" }} />
        </span>
      </div>
    </div>
  );
}

function ImageGenerationPlaceholder({ darkMode, prompt }: { darkMode: boolean; prompt: string }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[82%] px-4 py-3">
        <div className={`qyh-image-generating relative w-[min(26rem,72vw)] overflow-hidden rounded-2xl border ${darkMode ? "border-white/10 bg-[#2a2a2a]" : "border-black/10 bg-[#f4f4f4]"}`}>
          <div className="aspect-square">
            <div className="absolute inset-0 qyh-image-grid opacity-70" />
            <div className={`absolute left-4 top-4 flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium backdrop-blur ${darkMode ? "border-white/10 bg-black/24 text-[#ececec]" : "border-black/10 bg-white/70 text-[#171717]"}`}>
              <Sparkles className="h-3.5 w-3.5" />
              正在生成图片
            </div>
            <div className="absolute inset-x-8 top-1/2 h-24 -translate-y-1/2">
              <div className={`h-4 w-2/3 rounded-full ${darkMode ? "bg-white/12" : "bg-black/10"}`} />
              <div className={`mt-4 h-4 w-full rounded-full ${darkMode ? "bg-white/10" : "bg-black/8"}`} />
              <div className={`mt-4 h-4 w-1/2 rounded-full ${darkMode ? "bg-white/8" : "bg-black/6"}`} />
            </div>
            <div className="absolute inset-0 qyh-image-shimmer" />
          </div>
        </div>
        <div className={`mt-2 flex max-w-[min(26rem,72vw)] items-center justify-between gap-3 text-xs ${darkMode ? "text-[#b4b4b4]" : "text-[#7d7d7d]"}`}>
          <span className="truncate">{prompt || "正在准备画面"}</span>
          <span className="flex shrink-0 items-center gap-1">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" style={{ animationDelay: "150ms" }} />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" style={{ animationDelay: "300ms" }} />
          </span>
        </div>
      </div>
    </div>
  );
}

function GeneratedImageCard({ darkMode, imagePrompt, imageUrls = [], subtle, inputButton }: { darkMode: boolean; imagePrompt?: string; imageUrls?: string[]; subtle: string; inputButton: string }) {
  const [loadedUrls, setLoadedUrls] = useState<Record<string, boolean>>({});
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const multi = imageUrls.length > 1;
  const previewUrl = previewIndex === null ? "" : imageUrls[previewIndex] ?? "";
  const showPreviousImage = useCallback(() => setPreviewIndex((current) => (current === null ? current : (current - 1 + imageUrls.length) % imageUrls.length)), [imageUrls.length]);
  const showNextImage = useCallback(() => setPreviewIndex((current) => (current === null ? current : (current + 1) % imageUrls.length)), [imageUrls.length]);

  useEffect(() => {
    if (previewIndex === null) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewIndex(null);
      if (event.key === "ArrowLeft" && multi) showPreviousImage();
      if (event.key === "ArrowRight" && multi) showNextImage();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [multi, previewIndex, showNextImage, showPreviousImage]);

  if (!imageUrls.length) return null;

  const downloadAllImages = async () => {
    if (isDownloadingAll) return;

    setIsDownloadingAll(true);
    setDownloadError("");
    try {
      const response = await fetch("/api/images/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrls,
          name: imagePrompt || "generated-images",
        }),
      });

      if (!response.ok) throw new Error("批量下载失败");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${(imagePrompt || "generated-images").replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").slice(0, 60) || "generated-images"}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setDownloadError("批量下载失败");
    } finally {
      setIsDownloadingAll(false);
    }
  };

  return (
    <div className="mt-3 w-[min(42rem,78vw)] max-w-full">
      <div className={`${multi ? "grid grid-cols-2 gap-2 md:grid-cols-3" : "w-full max-w-md"}`}>
        {imageUrls.map((imageUrl, index) => {
          const loaded = loadedUrls[imageUrl] === true;

          return (
            <figure key={`${imageUrl}-${index}`} className={`group/image relative overflow-hidden rounded-2xl ${multi ? "aspect-square" : "w-full"} ${darkMode ? "bg-[#2a2a2a]" : "bg-[#f4f4f4]"}`}>
              {!loaded ? <div className="absolute inset-0 qyh-image-grid qyh-image-shimmer" aria-hidden="true" /> : null}
              <button type="button" onClick={() => setPreviewIndex(index)} className="block h-full w-full cursor-zoom-in text-left" aria-label={`放大查看第 ${index + 1} 张图片`}>
                <img
                  src={imageUrl}
                  alt={imagePrompt ? `${imagePrompt} ${index + 1}` : `AI 生成图片 ${index + 1}`}
                  onLoad={() => setLoadedUrls((current) => ({ ...current, [imageUrl]: true }))}
                  className={`${multi ? "h-full" : "max-h-[520px]"} w-full rounded-2xl object-cover shadow-[0_18px_52px_rgba(0,0,0,.22)] transition duration-500 ${loaded ? "scale-100 opacity-100 blur-0" : "scale-[1.015] opacity-0 blur-sm"} group-hover/image:scale-[1.012]`}
                />
              </button>
              <div className="absolute right-2 top-2 z-10 flex gap-1 opacity-100 transition md:opacity-0 md:group-hover/image:opacity-100">
                <button type="button" onClick={() => setPreviewIndex(index)} className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-sm backdrop-blur ${darkMode ? "border-white/10 bg-black/55 text-white hover:bg-black/70" : "border-black/10 bg-white/85 text-[#171717] hover:bg-white"}`} aria-label={`放大查看第 ${index + 1} 张图片`}>
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <a href={imageUrl} download className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-sm backdrop-blur ${darkMode ? "border-white/10 bg-black/55 text-white hover:bg-black/70" : "border-black/10 bg-white/85 text-[#171717] hover:bg-white"}`} aria-label={`下载第 ${index + 1} 张图片`}>
                  <Download className="h-3.5 w-3.5" />
                </a>
              </div>
            </figure>
          );
        })}
      </div>
      <div className={`mt-3 flex flex-wrap items-center justify-between gap-3 text-xs ${subtle}`}>
        <span className="min-w-0 flex-1 truncate">{imagePrompt}</span>
        {multi ? (
          <button type="button" onClick={downloadAllImages} disabled={isDownloadingAll} className={`flex h-9 shrink-0 items-center gap-1 rounded-full border px-3 font-semibold disabled:opacity-50 ${inputButton}`}>
            <Download className="h-3.5 w-3.5" />
            {isDownloadingAll ? "打包" : `全部下载 ${imageUrls.length} 张`}
          </button>
        ) : null}
        {downloadError ? <span className="w-full text-right text-xs text-red-400">{downloadError}</span> : null}
      </div>
      {previewUrl ? (
        <div className="fixed inset-0 z-[80] flex flex-col bg-black/92 p-3 text-white backdrop-blur-md md:p-5" role="dialog" aria-modal="true" aria-label="图片预览">
          <div className="flex h-12 shrink-0 items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">生成图片</p>
              {imagePrompt ? <p className="max-w-[64vw] truncate text-xs text-white/58">{imagePrompt}</p> : null}
            </div>
            <div className="flex items-center gap-2">
              <a href={previewUrl} download className="flex h-9 items-center gap-2 rounded-full border border-white/12 bg-white/10 px-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/16">
                <Download className="h-4 w-4" />
                下载
              </a>
              <button type="button" onClick={() => setPreviewIndex(null)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/10 text-white backdrop-blur transition hover:bg-white/16" aria-label="关闭预览">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="relative mt-3 flex min-h-0 flex-1 items-center justify-center rounded-2xl bg-black/20 p-2 md:p-6">
            {multi ? (
              <>
                <button
                  type="button"
                  onClick={showPreviousImage}
                  className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/12 bg-black/45 text-white shadow-lg backdrop-blur transition hover:bg-black/65 md:left-5"
                  aria-label="上一张"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={showNextImage}
                  className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/12 bg-black/45 text-white shadow-lg backdrop-blur transition hover:bg-black/65 md:right-5"
                  aria-label="下一张"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            ) : null}
            <button type="button" onClick={() => setPreviewIndex(null)} className="flex h-full w-full cursor-zoom-out items-center justify-center" aria-label="关闭图片预览">
            <img src={previewUrl} alt={imagePrompt ?? "生成图片预览"} className="max-h-full max-w-full rounded-xl object-contain shadow-[0_24px_90px_rgba(0,0,0,.45)]" />
            </button>
          </div>
          {multi ? (
            <div className="mx-auto mt-3 flex max-w-full shrink-0 gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/5 p-2">
              {imageUrls.map((imageUrl, index) => (
                <button
                  key={`preview-thumb-${imageUrl}-${index}`}
                  type="button"
                  onClick={() => setPreviewIndex(index)}
                  className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border transition ${previewIndex === index ? "border-white ring-2 ring-white/28" : "border-white/10 opacity-58 hover:opacity-100"}`}
                  aria-label={`查看第 ${index + 1} 张图片`}
                >
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ChatSearchPanel({
  darkMode,
  inputButton,
  onOpenSession,
  onQueryChange,
  query,
  results,
  subtle,
}: {
  darkMode: boolean;
  inputButton: string;
  onOpenSession: (sessionId: string) => void;
  onQueryChange: (value: string) => void;
  query: string;
  results: ChatSearchResult[];
  subtle: string;
}) {
  const hasQuery = query.trim().length > 0;

  return (
    <div className="mx-auto w-full max-w-3xl py-3">
      <div className="mb-5">
        <p className={`text-sm font-semibold ${subtle}`}>搜索聊天</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">{hasQuery ? "搜索结果" : "最近对话"}</h2>
      </div>

      <label className={`flex h-12 items-center gap-3 rounded-2xl border px-4 ${inputButton}`}>
        <Search className={`h-4 w-4 ${subtle}`} />
        <input
          autoFocus
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="搜索标题、提示词或回复内容"
          className={`min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#8f8f8f] ${darkMode ? "text-[#ececec]" : "text-[#171717]"}`}
        />
        {query ? (
          <button type="button" onClick={() => onQueryChange("")} className={`flex h-7 w-7 items-center justify-center rounded-full ${darkMode ? "hover:bg-white/10" : "hover:bg-black/5"}`} aria-label="清空搜索">
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </label>

      <div className="mt-5 space-y-2">
        {results.map((result) => (
          <button
            key={result.id}
            type="button"
            onClick={() => onOpenSession(result.sessionId)}
            className={`w-full rounded-2xl border p-4 text-left transition ${darkMode ? "border-[#343434] bg-[#252525] hover:border-[#5a5a5a] hover:bg-[#2b2b2b]" : "border-[#e7e7e7] bg-white hover:border-[#cfcfcf] hover:bg-[#f9f9f9]"}`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm font-semibold">{result.sessionTitle}</p>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${inputButton}`}>{result.label}</span>
            </div>
            <p className={`mt-2 line-clamp-2 text-sm leading-6 ${subtle}`}>{result.snippet}</p>
          </button>
        ))}
      </div>

      {results.length === 0 ? (
        <div className={`mt-5 flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-dashed px-6 text-center ${darkMode ? "border-white/12 bg-white/[0.03]" : "border-black/10 bg-black/[0.02]"}`}>
          <Search className={`h-10 w-10 ${subtle}`} />
          <h3 className="mt-4 text-lg font-semibold">没有找到聊天</h3>
          <p className={`mt-2 max-w-md text-sm leading-6 ${subtle}`}>换个关键词试试，可以搜索聊天标题、你输入过的内容、AI 回复和图片提示词</p>
        </div>
      ) : null}
    </div>
  );
}

function ImageHistoryPanel({
  darkMode,
  inputButton,
  items,
  onOpenSession,
  subtle,
}: {
  darkMode: boolean;
  inputButton: string;
  items: GeneratedImageHistoryItem[];
  onOpenSession: (sessionId: string) => void;
  subtle: string;
}) {
  return (
    <div className="mx-auto w-full max-w-5xl py-3">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className={`text-sm font-semibold ${subtle}`}>图片</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">生成图片历史</h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${inputButton}`}>{items.reduce((total, item) => total + item.imageUrls.length, 0)} 张图</span>
      </div>

      {items.length ? (
        <div className="space-y-8">
          {items.map((item) => (
            <section key={item.id} className="border-b border-black/10 pb-8 last:border-b-0 dark:border-white/10">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.sessionTitle}</p>
                  {item.prompt ? <p className={`mt-1 max-w-3xl truncate text-xs ${subtle}`}>{item.prompt}</p> : null}
                </div>
                <button type="button" onClick={() => onOpenSession(item.sessionId)} className={`h-9 rounded-full border px-3 text-xs font-semibold ${inputButton}`}>
                  打开对话
                </button>
              </div>
              <GeneratedImageCard darkMode={darkMode} imagePrompt={item.prompt} imageUrls={item.imageUrls} subtle={subtle} inputButton={inputButton} />
            </section>
          ))}
        </div>
      ) : (
        <div className={`flex min-h-[340px] flex-col items-center justify-center rounded-3xl border border-dashed px-6 text-center ${darkMode ? "border-white/12 bg-white/[0.03]" : "border-black/10 bg-black/[0.02]"}`}>
          <ImageIcon className={`h-10 w-10 ${subtle}`} />
          <h3 className="mt-4 text-lg font-semibold">还没有生成过图片</h3>
          <p className={`mt-2 max-w-md text-sm leading-6 ${subtle}`}>在对话里说“生成一张图片”，或点击“图片”后发送提示词，生成记录会出现在这里</p>
        </div>
      )}
    </div>
  );
}

function PersonaSelector({
  activePersonaId,
  basePersonas,
  darkMode,
  editingPersonaId,
  personas,
  imageGenerationDraft,
  promptDraft,
  titleDraft,
  workflowFontReferenceDraft,
  workflowFontReferenceImagesDraft,
  workflowReferencesDraft,
  showWorkflowReferences,
  allowDeleteBasePersonas,
  onCancelEdit,
  onDraftImageGenerationChange,
  onDraftPromptChange,
  onDraftTitleChange,
  onDraftWorkflowFontReferenceChange,
  onDraftWorkflowFontReferenceImagesChange,
  onDraftWorkflowReferencesChange,
  onCreatePersona,
  onDeletePersona,
  onOpenEditor,
  onResetPersona,
  onSavePersona,
  onStartPersonaChat,
}: {
  activePersonaId: string | null;
  basePersonas: Persona[];
  darkMode: boolean;
  editingPersonaId: string | null;
  personas: Persona[];
  imageGenerationDraft: boolean;
  promptDraft: string;
  titleDraft: string;
  workflowFontReferenceDraft: string;
  workflowFontReferenceImagesDraft: WorkflowReferenceImage[];
  workflowReferencesDraft: WorkflowReference[];
  showWorkflowReferences: boolean;
  allowDeleteBasePersonas: boolean;
  onCancelEdit: () => void;
  onDraftImageGenerationChange: (value: boolean) => void;
  onDraftPromptChange: (value: string) => void;
  onDraftTitleChange: (value: string) => void;
  onDraftWorkflowFontReferenceChange: (value: string) => void;
  onDraftWorkflowFontReferenceImagesChange: (value: WorkflowReferenceImage[]) => void;
  onDraftWorkflowReferencesChange: (value: WorkflowReference[]) => void;
  onCreatePersona: () => void;
  onDeletePersona: (personaId: string) => void;
  onOpenEditor: (personaId: string) => void;
  onResetPersona: (personaId: string) => void;
  onSavePersona: () => void;
  onStartPersonaChat: (personaId: string) => void;
}) {
  const personaIcons = [MessageCircle, LayoutDashboard, Video, Wand2, ShieldCheck];
  const handleWorkflowFontReferenceImageUpload = async (files: FileList | null) => {
    const selectedFiles = Array.from(files ?? []).filter((item) => item.type.startsWith("image/"));
    if (selectedFiles.length === 0) return;

    const uploadedImages = await Promise.all(
      selectedFiles.map(async (file, fileIndex) => ({
        id: `workflow-font-reference-image-${Date.now()}-${fileIndex}-${Math.random().toString(16).slice(2)}`,
        dataUrl: await readFileAsDataUrl(file),
        name: file.name,
      })),
    );

    onDraftWorkflowFontReferenceImagesChange([...workflowFontReferenceImagesDraft, ...uploadedImages].slice(0, 6));
  };
  const removeWorkflowFontReferenceImage = (imageId: string) => {
    onDraftWorkflowFontReferenceImagesChange(workflowFontReferenceImagesDraft.filter((image) => image.id !== imageId));
  };
  const updateWorkflowReference = (slotIndex: number, patch: Partial<WorkflowReference>) => {
    const nextReferences = normalizeWorkflowReferences(workflowReferencesDraft).map((reference, index) =>
      index === slotIndex ? { ...reference, ...patch } : reference,
    );
    onDraftWorkflowReferencesChange(nextReferences);
  };
  const handleWorkflowReferenceImageUpload = async (slotIndex: number, files: FileList | null) => {
    const selectedFiles = Array.from(files ?? []).filter((item) => item.type.startsWith("image/"));
    if (selectedFiles.length === 0) return;

    const uploadedImages = await Promise.all(
      selectedFiles.map(async (file, fileIndex) => ({
        id: `workflow-reference-image-${Date.now()}-${slotIndex}-${fileIndex}-${Math.random().toString(16).slice(2)}`,
        dataUrl: await readFileAsDataUrl(file),
        name: file.name,
      })),
    );
    const currentReference = normalizeWorkflowReferences(workflowReferencesDraft)[slotIndex];
    const images = [...(currentReference?.images ?? []), ...uploadedImages];
    updateWorkflowReference(slotIndex, {
      images,
      imageDataUrl: images[0]?.dataUrl,
      imageName: images[0]?.name,
    });
  };
  const removeWorkflowReferenceImage = (slotIndex: number, imageId: string) => {
    const currentReference = normalizeWorkflowReferences(workflowReferencesDraft)[slotIndex];
    const images = (currentReference?.images ?? []).filter((image) => image.id !== imageId);
    updateWorkflowReference(slotIndex, {
      images,
      imageDataUrl: images[0]?.dataUrl,
      imageName: images[0]?.name,
    });
  };

  return (
    <div className="mx-auto w-full max-w-3xl py-3">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-sm font-semibold ${darkMode ? "text-[#b4b4b4]" : "text-[#7d7d7d]"}`}>人设</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">编辑对话人设</h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onCreatePersona} className={`inline-flex rounded-full border px-3 py-1 text-xs transition ${darkMode ? "border-[#4a4a4a] text-[#b4b4b4] hover:bg-[#2f2f2f]" : "border-[#e3e3e3] text-[#7d7d7d] hover:bg-[#f7f7f7]"}`}>
            新建
          </button>
          {!showWorkflowReferences ? (
            <button type="button" onClick={() => onOpenEditor(activePersonaId ?? personas[0].id)} className={`inline-flex rounded-full border px-3 py-1 text-xs transition ${darkMode ? "border-[#4a4a4a] text-[#b4b4b4] hover:bg-[#2f2f2f]" : "border-[#e3e3e3] text-[#7d7d7d] hover:bg-[#f7f7f7]"}`}>
              内置
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-3">
        {personas.map((persona, index) => {
          const Icon = personaIcons[index] ?? Sparkles;
          const active = activePersonaId !== null && persona.id === activePersonaId;
          const editing = persona.id === editingPersonaId;
          const canDeletePersona = allowDeleteBasePersonas || !basePersonas.some((defaultPersona) => defaultPersona.id === persona.id);

          return (
            <div
              key={persona.id}
              className={`group rounded-2xl border p-4 text-left transition ${
                active || editing
                  ? darkMode
                    ? "border-[#ececec]/70 bg-[#2f2f2f]"
                    : "border-[#171717]/70 bg-[#f4f4f4]"
                  : darkMode
                    ? "border-[#343434] bg-[#252525] hover:border-[#5a5a5a] hover:bg-[#2b2b2b]"
                    : "border-[#e7e7e7] bg-white hover:border-[#cfcfcf] hover:bg-[#f9f9f9]"
              }`}
            >
              <div className="flex w-full items-center gap-3">
                <button type="button" onClick={() => onOpenEditor(persona.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${darkMode ? "border-white/10 bg-white/5" : "border-black/5 bg-black/[0.03]"}`}>
                    <Icon className={`h-4 w-4 ${active || editing ? "" : darkMode ? "text-[#b4b4b4]" : "text-[#7d7d7d]"}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{persona.name}</span>
                    <span className={`mt-1 block truncate text-sm leading-5 ${darkMode ? "text-[#b4b4b4]" : "text-[#7d7d7d]"}`}>{persona.desc}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {active ? (
                      <span className={`flex h-6 items-center gap-1 rounded-full px-2 text-xs font-semibold ${darkMode ? "bg-[#ececec] text-[#171717]" : "bg-[#171717] text-white"}`}>
                        <Check className="h-3.5 w-3.5" />
                        已启用
                      </span>
                    ) : null}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartPersonaChat(persona.id)}
                  className={`h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition ${
                    darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] text-[#ececec] hover:bg-[#343434]" : "border-[#d9d9d9] bg-white text-[#171717] hover:bg-[#f1f1f1]"
                  }`}
                >
                  开始对话
                </button>
              </div>

              {editing ? (
                <div className={`mt-4 space-y-4 border-t pt-4 ${darkMode ? "border-[#4a4a4a]" : "border-[#e3e3e3]"}`}>
                  <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
                    <div>
                      <label className="block text-sm font-semibold" htmlFor={`persona-title-${persona.id}`}>
                        名称
                      </label>
                      <input
                        id={`persona-title-${persona.id}`}
                        value={titleDraft}
                        onChange={(event) => onDraftTitleChange(event.target.value)}
                        className={`mt-2 h-10 w-full rounded-xl border px-3 text-sm outline-none ${darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] text-[#ececec]" : "border-[#e3e3e3] bg-white text-[#171717]"}`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onDraftImageGenerationChange(!imageGenerationDraft)}
                      className={`flex h-10 items-center justify-between gap-3 rounded-xl border px-3 text-sm font-semibold transition ${
                        darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] hover:bg-[#2a2a2a]" : "border-[#e3e3e3] bg-white hover:bg-[#f7f7f7]"
                      }`}
                      aria-pressed={imageGenerationDraft}
                    >
                      <span>{showWorkflowReferences ? "生成图片" : "生成图像"}</span>
                      <span className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${imageGenerationDraft ? "bg-[#7c5cff]" : darkMode ? "bg-[#4a4a4a]" : "bg-[#d9d9d9]"}`}>
                        <span className={`h-4 w-4 rounded-full bg-white shadow-sm transition ${imageGenerationDraft ? "translate-x-4" : "translate-x-0"}`} />
                      </span>
                    </button>
                  </div>

                  {!showWorkflowReferences ? (
                    <div>
                      <label className="block text-sm font-semibold" htmlFor={`persona-prompt-${persona.id}`}>
                        内置
                      </label>
                    <textarea
                      id={`persona-prompt-${persona.id}`}
                      value={promptDraft}
                      onChange={(event) => onDraftPromptChange(event.target.value)}
                      className={`mt-2 min-h-44 w-full resize-y rounded-xl border px-3 py-3 text-sm leading-6 outline-none ${darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] text-[#ececec]" : "border-[#e3e3e3] bg-white text-[#171717]"}`}
                    />
                      <p className={`mt-2 text-xs leading-5 ${darkMode ? "text-[#9b9b9b]" : "text-[#7d7d7d]"}`}>打开“生成图像”后，当前人设会按内置提示和上传图片直接出图。</p>
                    </div>
                  ) : null}

                  {showWorkflowReferences ? (
                    <div className="space-y-3">
                      <div className={`rounded-2xl border p-3 ${darkMode ? "border-[#4a4a4a] bg-[#1f1f1f]" : "border-[#e3e3e3] bg-white"}`}>
                        <label className="text-sm font-semibold" htmlFor={`workflow-font-reference-${persona.id}`}>
                          参考字体
                        </label>
                        <p className={`mt-1 text-xs leading-5 ${darkMode ? "text-[#9b9b9b]" : "text-[#7d7d7d]"}`}>
                          可填写字体名称或字体风格，例如：西语粗圆标题字、手写儿童感、Amazon 电商无衬线、复古 serif。生成图片时会参考这里的字体风格。
                        </p>
                        <textarea
                          id={`workflow-font-reference-${persona.id}`}
                          value={workflowFontReferenceDraft}
                          onChange={(event) => onDraftWorkflowFontReferenceChange(event.target.value)}
                          placeholder="输入参考字体或字体风格"
                          className={`mt-3 min-h-[76px] w-full resize-y rounded-xl border px-3 py-2 text-sm leading-6 outline-none ${
                            darkMode ? "border-[#4a4a4a] bg-[#252525] text-[#ececec] placeholder:text-[#696969]" : "border-[#e3e3e3] bg-[#fafafa] text-[#171717] placeholder:text-[#a0a0a0]"
                          }`}
                        />
                        <input
                          id={`workflow-font-reference-image-${persona.id}`}
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
                          className="hidden"
                          onChange={async (event) => {
                            await handleWorkflowFontReferenceImageUpload(event.target.files);
                            event.target.value = "";
                          }}
                        />
                        <div className="mt-3 grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))]">
                          {workflowFontReferenceImagesDraft.map((image, imageIndex) => (
                            <div key={image.id} className="relative h-[92px] overflow-hidden rounded-xl">
                              <img src={image.dataUrl} alt={`字体参考图 ${imageIndex + 1}`} className="h-full w-full object-cover" />
                              <button
                                type="button"
                                onClick={() => removeWorkflowFontReferenceImage(image.id)}
                                className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                                aria-label="移除字体参考图"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <label
                            htmlFor={`workflow-font-reference-image-${persona.id}`}
                            className={`flex h-[92px] cursor-pointer items-center justify-center rounded-xl border border-dashed text-xs transition ${
                              darkMode ? "border-[#4a4a4a] bg-[#252525] text-[#9b9b9b] hover:bg-[#303030]" : "border-[#e3e3e3] bg-[#fafafa] text-[#7d7d7d] hover:bg-[#f4f7fb]"
                            }`}
                          >
                            <span className="flex flex-col items-center gap-1">
                              <ImageIcon className="h-5 w-5" />
                              字体图
                            </span>
                          </label>
                        </div>
                        {workflowFontReferenceImagesDraft.length ? (
                          <p className={`mt-2 text-xs ${darkMode ? "text-[#9b9b9b]" : "text-[#7d7d7d]"}`}>已上传 {workflowFontReferenceImagesDraft.length} 张字体参考图</p>
                        ) : null}
                      </div>

                      <div className={`rounded-2xl border p-3 ${darkMode ? "border-[#4a4a4a] bg-[#1f1f1f]" : "border-[#e3e3e3] bg-white"}`}>
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">参考图与提示词</p>
                          <p className={`mt-1 text-xs ${darkMode ? "text-[#9b9b9b]" : "text-[#7d7d7d]"}`}>最多 10 组，每组可上传多张参考图，并对应一个提示词输入框。</p>
                        </div>
                      </div>
                      <div className="mt-3 grid gap-3">
                        {normalizeWorkflowReferences(workflowReferencesDraft).map((reference, slotIndex) => (
                          <div key={reference.id} className={`grid gap-3 rounded-xl border p-3 md:grid-cols-[184px_1fr] ${darkMode ? "border-[#3c3c3c] bg-[#252525]" : "border-[#ededed] bg-[#fafafa]"}`}>
                            <div>
                              <input
                                id={`workflow-reference-image-${persona.id}-${slotIndex}`}
                                type="file"
                                multiple
                                accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
                                className="hidden"
                                onChange={async (event) => {
                                  await handleWorkflowReferenceImageUpload(slotIndex, event.target.files);
                                  event.target.value = "";
                                }}
                              />
                              <div className="grid grid-cols-2 gap-2">
                                {(reference.images ?? []).map((image, imageIndex) => (
                                  <div key={image.id} className="relative h-[82px] overflow-hidden rounded-xl">
                                    <img src={image.dataUrl} alt={`参考图 ${slotIndex + 1}-${imageIndex + 1}`} className="h-full w-full object-cover" />
                                    <button
                                      type="button"
                                      onClick={() => removeWorkflowReferenceImage(slotIndex, image.id)}
                                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
                                      aria-label="移除参考图"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                ))}
                                <label
                                  htmlFor={`workflow-reference-image-${persona.id}-${slotIndex}`}
                                  className={`flex h-[82px] cursor-pointer items-center justify-center rounded-xl border border-dashed text-xs transition ${
                                    darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] text-[#9b9b9b] hover:bg-[#2f2f2f]" : "border-[#e3e3e3] bg-white text-[#7d7d7d] hover:bg-[#f4f7fb]"
                                  }`}
                                >
                                  <span className="flex flex-col items-center gap-1">
                                    <ImageIcon className="h-5 w-5" />
                                    {reference.images?.length ? "添加" : `图 ${slotIndex + 1}`}
                                  </span>
                                </label>
                              </div>
                              {reference.images?.length ? (
                                <p className={`mt-2 text-xs ${darkMode ? "text-[#9b9b9b]" : "text-[#7d7d7d]"}`}>已上传 {reference.images.length} 张</p>
                              ) : null}
                            </div>
                            <div className="min-w-0">
                              <label className={`text-xs font-semibold ${darkMode ? "text-[#b4b4b4]" : "text-[#7d7d7d]"}`} htmlFor={`workflow-reference-prompt-${persona.id}-${slotIndex}`}>
                                提示词 {slotIndex + 1}
                              </label>
                              <textarea
                                id={`workflow-reference-prompt-${persona.id}-${slotIndex}`}
                                value={reference.prompt}
                                onChange={(event) => updateWorkflowReference(slotIndex, { prompt: event.target.value })}
                                placeholder={`输入第 ${slotIndex + 1} 张参考图对应的提示词`}
                                className={`mt-2 min-h-[92px] w-full resize-y rounded-xl border px-3 py-2 text-sm leading-6 outline-none ${
                                  darkMode ? "border-[#4a4a4a] bg-[#1f1f1f] text-[#ececec] placeholder:text-[#696969]" : "border-[#e3e3e3] bg-white text-[#171717] placeholder:text-[#a0a0a0]"
                                }`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap justify-end gap-2">
                    {canDeletePersona ? (
                      <button type="button" onClick={() => onDeletePersona(persona.id)} className={`h-9 rounded-full border px-4 text-sm font-semibold ${darkMode ? "border-[#6b2a2a] text-[#ffb4b4] hover:bg-[#3a2323]" : "border-[#ffd0d0] text-[#b42318] hover:bg-[#fff2f2]"}`}>
                        删除
                      </button>
                    ) : (
                      <button type="button" onClick={() => onResetPersona(persona.id)} className={`h-9 rounded-full border px-4 text-sm font-semibold ${darkMode ? "border-[#4a4a4a] hover:bg-[#303030]" : "border-[#e3e3e3] hover:bg-[#f7f7f7]"}`}>
                        恢复默认
                      </button>
                    )}
                    <button type="button" onClick={onCancelEdit} className={`h-9 rounded-full border px-4 text-sm font-semibold ${darkMode ? "border-[#4a4a4a] hover:bg-[#303030]" : "border-[#e3e3e3] hover:bg-[#f7f7f7]"}`}>
                      取消
                    </button>
                    <button type="button" onClick={onSavePersona} className={`h-9 rounded-full px-4 text-sm font-semibold ${darkMode ? "bg-[#ececec] text-[#171717]" : "bg-[#171717] text-white"}`}>
                      保存
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AIChatWorkspace({ onBack, onCreateClick, embedded = false, active = true, launchDraft }: { onBack: () => void; onCreateClick: () => void; embedded?: boolean; active?: boolean; launchDraft?: StudioLaunchDraft }) {
  const [activeSessionId, setActiveSessionId] = useState(initialChatSessionId);
  const [sessions, setSessions] = useState<ChatSession[]>(getDefaultChatSessions);
  const [composerDrafts, setComposerDrafts] = useState<Record<string, ChatComposerDraft>>({});
  const [sessionRequestStates, setSessionRequestStates] = useState<Record<string, SessionRequestState>>({});
  const [greetingIndex, setGreetingIndex] = useState(() => Math.floor(Math.random() * chatGreetingMessages.length));
  const [openingIndex, setOpeningIndex] = useState(() => Math.floor(Math.random() * chatOpeningMessages.length));
  const { darkMode, cycleMode: cycleThemeMode } = useTheme();
  const [showSearch, setShowSearch] = useState(false);
  const [showImageLibrary, setShowImageLibrary] = useState(false);
  const [showPersonaPanel, setShowPersonaPanel] = useState(false);
  const [showEcommerceGenerator, setShowEcommerceGenerator] = useState(false);
  const [personaPanelSource, setPersonaPanelSource] = useState<"persona" | "custom">("persona");
  const [personaProfiles, setPersonaProfiles] = useState<Persona[]>(getLocalPersonaProfiles);
  const [customPersonaProfiles, setCustomPersonaProfiles] = useState<Persona[]>(getLocalCustomPersonaProfiles);
  const [workspaceUpdatedAt, setWorkspaceUpdatedAt] = useState(0);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [personaTitleDraft, setPersonaTitleDraft] = useState("");
  const [personaPromptDraft, setPersonaPromptDraft] = useState("");
  const [personaImageGenerationDraft, setPersonaImageGenerationDraft] = useState(false);
  const [personaWorkflowFontReferenceDraft, setPersonaWorkflowFontReferenceDraft] = useState("");
  const [personaWorkflowFontReferenceImagesDraft, setPersonaWorkflowFontReferenceImagesDraft] = useState<WorkflowReferenceImage[]>([]);
  const [personaWorkflowReferencesDraft, setPersonaWorkflowReferencesDraft] = useState<WorkflowReference[]>(getDefaultWorkflowReferences);
  const [searchQuery, setSearchQuery] = useState("");
  const [historyLimit, setHistoryLimit] = useState(30);
  const [chatHistoryExpanded, setChatHistoryExpanded] = useState(false);
  const [openSessionMenuId, setOpenSessionMenuId] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const lastSavedWorkspaceRef = useRef("");
  const currentWorkspaceSnapshotRef = useRef("");
  const skipNextWorkspaceSaveRef = useRef(true);
  const handledNewChatRequestRef = useRef("");
  const launchChatSessionIdRef = useRef(createChatId());
  const sessionRequestHandlesRef = useRef(new Map<string, SessionRequestHandle>());
  const requestSequenceRef = useRef(0);
  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? sessions[0];
  const messages = activeSession?.messages ?? emptyChatMessages;
  const activeComposerDraft = composerDrafts[activeSessionId] ?? createEmptyComposerDraft();
  const input = activeComposerDraft.input;
  const attachments = activeComposerDraft.attachments;
  const activeComposerTool = activeComposerDraft.activeTool;
  const imageSizePreset = activeComposerDraft.imageSizePreset;
  const activeRequestState = sessionRequestStates[activeSessionId];
  const isSending = Boolean(activeRequestState);
  const isGeneratingImage = activeRequestState?.phase === "image";
  const pendingImagePrompt = activeRequestState?.pendingImagePrompt ?? "";
  const hasPendingRequests = Object.keys(sessionRequestStates).length > 0;
  const showCenteredComposer = messages.length === 0 && !isSending && !showSearch && !showImageLibrary && !showPersonaPanel;
  const allPersonaProfiles = [...personaProfiles, ...customPersonaProfiles];
  const activePersona = activeSession?.personaId ? allPersonaProfiles.find((persona) => persona.id === activeSession.personaId) ?? null : null;
  const panelPersonas = personaPanelSource === "custom" ? customPersonaProfiles : personaProfiles;
  const panelBasePersonas = personaPanelSource === "custom" ? defaultCustomPersonas : defaultPersonas;
  const panelActivePersonaId = activePersona && panelPersonas.some((persona) => persona.id === activePersona.id) ? activePersona.id : null;
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const orderedSessions = sortChatSessions(sessions);
  const filteredSessions = normalizedSearchQuery ? orderedSessions.filter((session) => getSessionSearchText(session).includes(normalizedSearchQuery)) : orderedSessions;
  const visibleSidebarSessions = normalizedSearchQuery ? filteredSessions : filteredSessions.slice(0, historyLimit);
  const chatSearchResults = getChatSearchResults(orderedSessions, searchQuery);
  const generatedImageHistory = sessions.flatMap((session) =>
    session.messages.flatMap((message, messageIndex) => {
      const imageUrls = message.imageUrls?.length ? message.imageUrls : message.imageUrl ? [message.imageUrl] : [];

      if (!imageUrls.length) return [];

      return [
        {
          id: `${session.id}-${messageIndex}`,
          sessionId: session.id,
          sessionTitle: session.title,
          prompt: message.imagePrompt,
          imageUrls,
        },
      ];
    }),
  );

  useEffect(() => {
    if (!openSessionMenuId) return;

    const closeMenu = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-session-menu]")) return;
      setOpenSessionMenuId(null);
    };
    const closeMenuWithEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenSessionMenuId(null);
    };

    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeMenuWithEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeMenuWithEscape);
    };
  }, [openSessionMenuId]);

  const updateComposerDraft = useCallback((sessionId: string, updater: (current: ChatComposerDraft) => ChatComposerDraft) => {
    setComposerDrafts((currentDrafts) => {
      const currentDraft = currentDrafts[sessionId] ?? createEmptyComposerDraft();
      return {
        ...currentDrafts,
        [sessionId]: updater(currentDraft),
      };
    });
  }, []);

  const setInput = useCallback(
    (value: string | ((current: string) => string)) => {
      updateComposerDraft(activeSessionId, (current) => ({
        ...current,
        input: typeof value === "function" ? value(current.input) : value,
      }));
    },
    [activeSessionId, updateComposerDraft],
  );

  useStudioLaunchDraft(launchDraft, workspaceReady, (text, draft) => {
    updateComposerDraft(activeSessionId, current => ({
      ...current,
      input: text,
      attachments: mergeUniqueAttachments(current.attachments, (draft.referenceImages ?? []).map(image => ({ ...image, type: "image" as const }))),
    }));
  });

  const setAttachments = useCallback(
    (value: ChatAttachment[] | ((current: ChatAttachment[]) => ChatAttachment[])) => {
      updateComposerDraft(activeSessionId, (current) => ({
        ...current,
        attachments: typeof value === "function" ? value(current.attachments) : value,
      }));
    },
    [activeSessionId, updateComposerDraft],
  );

  const setActiveComposerTool = useCallback(
    (value: "image" | null | ((current: "image" | null) => "image" | null)) => {
      updateComposerDraft(activeSessionId, (current) => ({
        ...current,
        activeTool: typeof value === "function" ? value(current.activeTool) : value,
      }));
    },
    [activeSessionId, updateComposerDraft],
  );

  const setImageSizePreset = useCallback(
    (value: ImageSizePreset | ((current: ImageSizePreset) => ImageSizePreset)) => {
      updateComposerDraft(activeSessionId, (current) => ({
        ...current,
        imageSizePreset: typeof value === "function" ? value(current.imageSizePreset) : value,
      }));
    },
    [activeSessionId, updateComposerDraft],
  );

  const addFilesToChat = useCallback(async (incomingFiles: File[] | FileList | null | undefined) => {
    const files = Array.from(incomingFiles ?? []).filter((file) => file.type.startsWith("image/") || acceptedChatAttachmentExtensions.test(file.name));
    if (!files.length) return;

    const nextAttachments = await Promise.all(files.map((file) => readFileAttachment(file)));
    setAttachments((current) => mergeUniqueAttachments(current, nextAttachments));
  }, [setAttachments]);

  const handleComposerPaste = async (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files ?? []);
    const itemFiles = Array.from(event.clipboardData.items ?? [])
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    const pastedFiles = [...files, ...itemFiles].filter((file, index, allFiles) => allFiles.findIndex((item) => item.name === file.name && item.size === file.size && item.type === file.type) === index);
    const hasImage = pastedFiles.some((file) => file.type.startsWith("image/"));

    if (!hasImage) return;
    event.preventDefault();
    await addFilesToChat(pastedFiles);
  };

  const handleComposerDrop = async (event: DragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    await addFilesToChat(event.dataTransfer.files);
  };

  const handleComposerDragOver = (event: DragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
  };

  const applyWorkspaceState = useCallback((workspace: Partial<WorkspaceSyncState>, skipNextSave = true) => {
    const normalized = normalizeWorkspaceSyncState(workspace);
    const launchChatSessionId = launchChatSessionIdRef.current;
    const sessions = normalized.sessions.some((session) => session.id === launchChatSessionId)
      ? normalized.sessions
      : [createEmptyChatSession(null, launchChatSessionId), ...normalized.sessions];

    skipNextWorkspaceSaveRef.current = skipNextSave;
    const serializedWorkspace = JSON.stringify({
      sessions,
      personas: normalized.personas,
      personasReady: normalized.personasReady === true,
      customPersonas: normalized.customPersonas,
      customPersonasReady: normalized.customPersonasReady === true,
    });
    lastSavedWorkspaceRef.current = skipNextSave ? serializedWorkspace : "";
    setSessions(sessions);
    setPersonaProfiles(normalized.personas);
    setCustomPersonaProfiles(normalized.customPersonas);
    setWorkspaceUpdatedAt(normalized.updatedAt);
    setActiveSessionId((currentSessionId) => {
      if (currentSessionId !== initialChatSessionId && sessions.some((session) => session.id === currentSessionId)) return currentSessionId;
      return launchChatSessionId;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadWorkspace = async () => {
      try {
        const response = await fetch("/api/workspace", { cache: "no-store" });
        const data = (await response.json()) as Partial<WorkspaceSyncState>;
        if (cancelled) return;

        const normalized = normalizeWorkspaceSyncState(data);
        applyWorkspaceState(normalized, normalized.updatedAt > 0);
      } catch {
        skipNextWorkspaceSaveRef.current = false;
      } finally {
        if (!cancelled) setWorkspaceReady(true);
      }
    };

    void loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, [applyWorkspaceState]);

  useEffect(() => {
    if (!workspaceReady) return;

    const newChatId = new URLSearchParams(window.location.search).get("newChat");
    if (!newChatId || handledNewChatRequestRef.current === newChatId) return;

    handledNewChatRequestRef.current = newChatId;
    setGreetingIndex((currentIndex) => {
      if (chatGreetingMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatGreetingMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatGreetingMessages.length : nextIndex;
    });
    setOpeningIndex((currentIndex) => {
      if (chatOpeningMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatOpeningMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatOpeningMessages.length : nextIndex;
    });
    setSessions((currentSessions) => {
      if (currentSessions.some((session) => session.id === newChatId)) return currentSessions;
      return [createEmptyChatSession(null, newChatId), ...currentSessions];
    });
    setActiveSessionId(newChatId);
    setShowSearch(false);
    setShowImageLibrary(false);
    setShowPersonaPanel(false);
    setEditingPersonaId(null);

    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("newChat");
    window.history.replaceState({}, "", `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }, [workspaceReady]);

  useEffect(() => {
    if (!workspaceReady) return;

    const payload = {
      sessions,
      personas: personaProfiles,
      personasReady: true,
      customPersonas: customPersonaProfiles,
      customPersonasReady: true,
    };
    const serialized = JSON.stringify(payload);
    currentWorkspaceSnapshotRef.current = serialized;

    try {
      window.localStorage.setItem(personaStorageKey, JSON.stringify(personaProfiles));
      window.localStorage.setItem(customPersonaStorageKey, JSON.stringify(customPersonaProfiles));
    } catch {
      // Server sync remains the source of truth when browser storage is full.
    }

    if (skipNextWorkspaceSaveRef.current) {
      skipNextWorkspaceSaveRef.current = false;
      lastSavedWorkspaceRef.current = serialized;
      return;
    }

    if (serialized === lastSavedWorkspaceRef.current) return;

    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/workspace", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: serialized,
        });
        const data = (await response.json()) as Partial<WorkspaceSyncState>;
        if (!response.ok) throw new Error("工作区保存失败");

        if (currentWorkspaceSnapshotRef.current === serialized) {
          applyWorkspaceState(data, true);
        } else {
          lastSavedWorkspaceRef.current = serialized;
          if (typeof data.updatedAt === "number") setWorkspaceUpdatedAt(data.updatedAt);
        }
      } catch {
        // 保存失败时保留本地状态，下一次状态变化时再次尝试保存。
      }
    }, 600);

    return () => window.clearTimeout(timeoutId);
  }, [applyWorkspaceState, customPersonaProfiles, personaProfiles, sessions, workspaceReady]);

  useEffect(() => {
    if (!workspaceReady) return;

    const intervalId = window.setInterval(async () => {
      if (hasPendingRequests || editingPersonaId || input.trim() || attachments.length) return;

      try {
        const response = await fetch("/api/workspace", { cache: "no-store" });
        const data = (await response.json()) as Partial<WorkspaceSyncState>;
        const remoteUpdatedAt = typeof data.updatedAt === "number" ? data.updatedAt : 0;
        if (remoteUpdatedAt > workspaceUpdatedAt) applyWorkspaceState(data, true);
      } catch {
        // 同步失败时回退到当前本地状态，不打断用户操作。
      }
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [applyWorkspaceState, attachments.length, editingPersonaId, hasPendingRequests, input, workspaceReady, workspaceUpdatedAt]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, isSending, isGeneratingImage]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setGreetingIndex((currentIndex) => {
        if (chatGreetingMessages.length <= 1) return currentIndex;

        let nextIndex = Math.floor(Math.random() * chatGreetingMessages.length);
        if (nextIndex === currentIndex) nextIndex = (nextIndex + 1) % chatGreetingMessages.length;
        return nextIndex;
      });
    }, 8000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!active) return;
    const eventHasFiles = (event: globalThis.DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const handleWindowDragEnter = (event: globalThis.DragEvent) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFiles(true);
    };

    const handleWindowDragOver = (event: globalThis.DragEvent) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setIsDraggingFiles(true);
    };

    const handleWindowDragLeave = (event: globalThis.DragEvent) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDraggingFiles(false);
    };

    const handleWindowDrop = (event: globalThis.DragEvent) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      dragDepthRef.current = 0;
      setIsDraggingFiles(false);
      void addFilesToChat(event.dataTransfer?.files);
    };

    window.addEventListener("dragenter", handleWindowDragEnter);
    window.addEventListener("dragover", handleWindowDragOver);
    window.addEventListener("dragleave", handleWindowDragLeave);
    window.addEventListener("drop", handleWindowDrop);

    return () => {
      window.removeEventListener("dragenter", handleWindowDragEnter);
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("dragleave", handleWindowDragLeave);
      window.removeEventListener("drop", handleWindowDrop);
    };
  }, [addFilesToChat, active]);

  const updateSessionMessages = (sessionId: string, updater: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) => {
    setSessions((currentSessions) =>
      currentSessions.map((session) => {
        if (session.id !== sessionId) return session;

        const nextMessages = typeof updater === "function" ? updater(session.messages) : updater;

        return {
          ...session,
          title: getChatTitle(nextMessages, session.title),
          messages: nextMessages,
          updatedAt: Date.now(),
        };
      }),
    );
  };

  const beginSessionRequest = (sessionId: string): SessionRequestHandle => {
    const requestId = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestId;
    const handle = {
      requestId,
      controller: new AbortController(),
    };

    sessionRequestHandlesRef.current.set(sessionId, handle);
    setSessionRequestStates((current) => ({
      ...current,
      [sessionId]: {
        requestId,
        phase: "thinking",
        pendingImagePrompt: "",
      },
    }));

    return handle;
  };

  const isSessionRequestCurrent = (sessionId: string, requestId: number, controller: AbortController) => {
    const current = sessionRequestHandlesRef.current.get(sessionId);
    return !controller.signal.aborted && current?.requestId === requestId;
  };

  const setSessionRequestPhase = (sessionId: string, requestId: number, phase: SessionRequestState["phase"], pendingPrompt = "") => {
    setSessionRequestStates((current) => {
      const state = current[sessionId];
      if (!state || state.requestId !== requestId) return current;

      return {
        ...current,
        [sessionId]: {
          ...state,
          phase,
          pendingImagePrompt: pendingPrompt,
        },
      };
    });
  };

  const finishSessionRequest = (sessionId: string, requestId: number) => {
    const currentHandle = sessionRequestHandlesRef.current.get(sessionId);
    if (currentHandle?.requestId !== requestId) return;

    sessionRequestHandlesRef.current.delete(sessionId);
    setSessionRequestStates((current) => {
      if (current[sessionId]?.requestId !== requestId) return current;
      const next = { ...current };
      delete next[sessionId];
      return next;
    });
  };

  const stopSessionResponse = (sessionId: string) => {
    const handle = sessionRequestHandlesRef.current.get(sessionId);
    handle?.controller.abort();
    sessionRequestHandlesRef.current.delete(sessionId);
    setSessionRequestStates((current) => {
      if (!current[sessionId]) return current;
      const next = { ...current };
      delete next[sessionId];
      return next;
    });
  };

  useEffect(() => {
    const requestHandles = sessionRequestHandlesRef.current;
    return () => {
      requestHandles.forEach(({ controller }) => controller.abort());
      requestHandles.clear();
    };
  }, []);

  const requestAssistantMessage = async (nextMessages: ChatMessage[], signal?: AbortSignal, extraInstructions = "") => {
    const personaTaskInstructions = activePersona ? getPersonaTaskInstructions(activePersona) : "";
    const personaContext = activePersona ? `\n\n当前人设：${activePersona.name}\n内置提示词：\n${activePersona.prompt}\n\n${personaTaskInstructions}\n\n请在人设专业角度内回答，但不要违背上面的核心行为。` : "";
    const contextMessages = nextMessages.slice(-chatContextMessageLimit);
    let latestUserMessageIndex = -1;

    for (let index = contextMessages.length - 1; index >= 0; index -= 1) {
      if (contextMessages[index].role === "user") {
        latestUserMessageIndex = index;
        break;
      }
    }

    const apiMessages = [
      {
        role: "system",
        content: `${smartAssistantInstructions}${personaContext}${extraInstructions ? `\n\n${extraInstructions}` : ""}`,
      },
      ...contextMessages.map((message, messageIndex) => {
        const canSendImages = message.role === "user" && messageIndex === latestUserMessageIndex;
        const imageAttachments = canSendImages ? (message.referenceImages?.filter((attachment) => attachment.type === "image" && attachment.dataUrl) ?? []) : [];
        const historicalImageCount = message.referenceImages?.filter((attachment) => attachment.type === "image").length ?? 0;
        const generatedImageCount = message.imageUrls?.length ?? (message.imageUrl ? 1 : 0);

        if (message.role === "assistant" && generatedImageCount) {
          const generatedImageContext = [
            `上一条助手回复包含 ${generatedImageCount} 张已生成图片，用户可以在后续消息中继续指代或修改。`,
            message.imageContextPrompt || message.imagePrompt ? `上一轮图片任务：${message.imageContextPrompt ?? message.imagePrompt}` : "",
          ]
            .filter(Boolean)
            .join("\n");

          return {
            role: message.role,
            content: `${message.text}\n\n[${generatedImageContext}]`,
          };
        }

        if (message.role === "user" && imageAttachments.length) {
          const text = message.text.trim() || (personaTaskInstructions ? "请根据当前人设的内置提示词任务模板，结合我上传的图片/内容，直接输出最终结果" : getAttachmentOnlyPrompt(imageAttachments));

          return {
            role: message.role,
            content: [
              {
                type: "text",
                text,
              },
              ...imageAttachments.map((attachment) => ({
                type: "image_url",
                image_url: {
                  url: attachment.dataUrl,
                },
              })),
            ],
          };
        }

        if (message.role === "user" && historicalImageCount && !canSendImages) {
          return {
            role: message.role,
            content: [message.text.trim(), `[该轮用户上传过 ${historicalImageCount} 张参考图片，已在当时分析；后续的“这张、图1、上面的”等指代可能指向它们。]`].filter(Boolean).join("\n\n"),
          };
        }

        return {
          role: message.role,
          content: message.text,
        };
      }),
    ];

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        messages: apiMessages,
      }),
    });

    const data = (await response.json()) as { text?: string; error?: string };

    if (!response.ok || !data.text) {
      throw new Error(data.error ?? "模型暂时没有返回内容");
    }

    return data.text;
  };

  const requestAssistantTurn = async (
    nextMessages: ChatMessage[],
    localRoutingDecision: ImageRoutingDecision,
    composerTool: "image" | null,
    signal?: AbortSignal,
  ): Promise<AssistantTurnResult> => {
    const latestUserMessage = [...nextMessages].reverse().find((message) => message.role === "user");
    const userText = latestUserMessage?.text.trim() ?? "";
    const currentReferenceImages = latestUserMessage?.referenceImages?.filter((attachment) => attachment.type === "image" && attachment.dataUrl) ?? [];
    const previousGeneratedImageMessage = getPreviousGeneratedImageMessage(nextMessages.slice(0, -1));
    const hasPreviousGeneratedImage = Boolean(previousGeneratedImageMessage);
    const explicitOutputIntent = getExplicitOutputIntent(userText);

    // Explicit final-output commands do not need a second model vote. This also
    // prevents a slow or inconsistent gateway response from turning an image
    // execution request back into a block of image prompts.
    if (explicitOutputIntent === "image" || composerTool === "image" || localRoutingDecision.reusePreviousImagePrompt) {
      const reusePreviousImagePrompt = hasPreviousGeneratedImage && localRoutingDecision.reusePreviousImagePrompt;
      const usePreviousGeneratedImage =
        !reusePreviousImagePrompt && !currentReferenceImages.length && hasPreviousGeneratedImage && localRoutingDecision.usePreviousGeneratedImage;

      return {
        action: currentReferenceImages.length || usePreviousGeneratedImage ? "edit_image" : "generate_image",
        reply: "",
        imagePrompt: userText,
        usePreviousAssistantPlan: localRoutingDecision.usePreviousImagePlan,
        usePreviousGeneratedImage,
        routingDecision: {
          ...localRoutingDecision,
          shouldGenerate: true,
          usePreviousGeneratedImage,
          reusePreviousImagePrompt,
        },
      };
    }

    const forceText =
      explicitOutputIntent === "text" ||
      hasImageGenerationNegation(userText) ||
      (composerTool !== "image" && !localRoutingDecision.personaImagePrompt && hasTextOnlyCreativeIntent(userText));
    const forceImage =
      !forceText &&
      (explicitOutputIntent === "image" ||
        composerTool === "image" ||
        Boolean(localRoutingDecision.personaImagePrompt) ||
        hasDirectImageGenerationIntent(userText) ||
        shouldGenerateImageWithReferences(userText, currentReferenceImages) ||
        localRoutingDecision.usePreviousGeneratedImage ||
        localRoutingDecision.reusePreviousImagePrompt);
    const routingFacts = [
      assistantTurnRouterInstructions,
      "",
      "本轮已知事实：",
      `- 用户本轮上传图片：${currentReferenceImages.length} 张。`,
      `- 对话中存在上一轮生成图：${hasPreviousGeneratedImage ? "是" : "否"}。`,
      `- 用户是否主动开启图片工具：${composerTool === "image" ? "是" : "否"}。`,
      `- 当前人设是否强制根据上传图生成图像：${localRoutingDecision.personaImagePrompt ? "是" : "否"}。`,
      `- 本轮是否要求沿用上一轮生图提示重新生成：${localRoutingDecision.reusePreviousImagePrompt ? "是" : "否"}。`,
      forceText
        ? "- 硬约束：用户明确要文字结果或否定生图，本轮 action 必须为 text。"
        : forceImage
          ? "- 硬约束：用户已明确要求得到或修改最终图片，本轮 action 必须为 generate_image 或 edit_image。"
          : "- 没有硬约束，请依据完整上下文判断 action。",
    ].join("\n");
    const rawTurn = await requestAssistantMessage(nextMessages, signal, routingFacts);
    const parsedTurn = parseAssistantTurnPayload(rawTurn);

    if (!parsedTurn) {
      return {
        action: localRoutingDecision.shouldGenerate ? (currentReferenceImages.length || localRoutingDecision.usePreviousGeneratedImage ? "edit_image" : "generate_image") : "text",
        reply: localRoutingDecision.shouldGenerate ? "" : rawTurn,
        imagePrompt: "",
        usePreviousAssistantPlan: localRoutingDecision.usePreviousImagePlan,
        usePreviousGeneratedImage: localRoutingDecision.usePreviousGeneratedImage,
        routingDecision: localRoutingDecision,
      };
    }

    let action = parsedTurn.action;
    if (forceText) action = "text";
    else if (localRoutingDecision.reusePreviousImagePrompt) action = "generate_image";
    else if (forceImage) action = currentReferenceImages.length || localRoutingDecision.usePreviousGeneratedImage || parsedTurn.usePreviousGeneratedImage ? "edit_image" : "generate_image";

    const shouldGenerate = action !== "text";
    const usePreviousGeneratedImage =
      shouldGenerate &&
      !localRoutingDecision.reusePreviousImagePrompt &&
      !currentReferenceImages.length &&
      hasPreviousGeneratedImage &&
      (parsedTurn.usePreviousGeneratedImage || action === "edit_image" || localRoutingDecision.usePreviousGeneratedImage);
    const usePreviousImagePlan =
      shouldGenerate &&
      !usePreviousGeneratedImage &&
      (parsedTurn.usePreviousAssistantPlan || localRoutingDecision.usePreviousImagePlan);
    const reply = action === "text" && !parsedTurn.reply ? await requestAssistantMessage(nextMessages, signal) : parsedTurn.reply;

    return {
      ...parsedTurn,
      action,
      reply,
      usePreviousAssistantPlan: usePreviousImagePlan,
      usePreviousGeneratedImage,
      routingDecision: {
        ...localRoutingDecision,
        shouldGenerate,
        usePreviousImagePlan,
        usePreviousGeneratedImage,
      },
    };
  };

  const requestGeneratedImage = async (prompt: string, referenceImages: ChatAttachment[] = [], signal?: AbortSignal, countSource = prompt) => {
    const validReferenceImages = referenceImages.filter((attachment) => attachment.type === "image" && attachment.dataUrl);
    const finalPrompt = buildReferenceImageRolePrompt(prompt, validReferenceImages);
    const count = getRequestedImageCount(countSource);
    const response = await fetch("/api/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        prompt: finalPrompt,
        count,
        sizePreset: imageSizePreset,
        referenceImages: validReferenceImages
          .map((attachment, index) => ({
            name: `图${index + 1}-${attachment.name || `reference-${index + 1}.png`}`,
            mimeType: attachment.mimeType,
            dataUrl: attachment.dataUrl,
          })),
      }),
    });

    const data = (await response.json()) as { imageUrl?: string; imageUrls?: string[]; error?: string; usedReference?: boolean; fallbackUsed?: boolean };
    const imageUrls = data.imageUrls?.length ? data.imageUrls : data.imageUrl ? [data.imageUrl] : [];

    if (!response.ok || !imageUrls.length) {
      throw new Error(data.error ?? "图片生成暂时没有返回内容");
    }

    return {
      imageUrl: imageUrls[0],
      imageUrls,
      usedReference: data.usedReference === true,
      fallbackUsed: data.fallbackUsed === true,
    };
  };

  const startNewChat = useCallback(() => {
    const nextSessionId = createChatId();
    const nextSession = createEmptyChatSession(null, nextSessionId);
    setGreetingIndex((currentIndex) => {
      if (chatGreetingMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatGreetingMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatGreetingMessages.length : nextIndex;
    });
    setOpeningIndex((currentIndex) => {
      if (chatOpeningMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatOpeningMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatOpeningMessages.length : nextIndex;
    });
    setSessions((current) => [nextSession, ...current]);
    setActiveSessionId(nextSession.id);
    setShowSearch(false);
    setShowImageLibrary(false);
    setShowPersonaPanel(false);
    setEditingPersonaId(null);
    setMobileSidebarOpen(false);
  }, []);

  useEffect(() => {
    if (!active) return;
    const handleKeyboardShortcuts = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;

      if (!embedded && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setShowSearch(true);
        setChatHistoryExpanded(true);
        setShowImageLibrary(false);
        setShowPersonaPanel(false);
        setEditingPersonaId(null);
        setMobileSidebarOpen(true);
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        startNewChat();
      }
    };

    window.addEventListener("keydown", handleKeyboardShortcuts);
    return () => window.removeEventListener("keydown", handleKeyboardShortcuts);
  }, [startNewChat, active, embedded]);

  const startPersonaChat = (personaId: string) => {
    const persona = allPersonaProfiles.find((profile) => profile.id === personaId) ?? getPersona(panelPersonas, personaId);
    const nextSession = {
      ...createEmptyChatSession(persona.id),
      title: persona.name,
    };

    setGreetingIndex((currentIndex) => {
      if (chatGreetingMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatGreetingMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatGreetingMessages.length : nextIndex;
    });
    setOpeningIndex((currentIndex) => {
      if (chatOpeningMessages.length <= 1) return currentIndex;
      const nextIndex = Math.floor(Math.random() * chatOpeningMessages.length);
      return nextIndex === currentIndex ? (nextIndex + 1) % chatOpeningMessages.length : nextIndex;
    });
    setSessions((current) => [nextSession, ...current]);
    setActiveSessionId(nextSession.id);
    setShowSearch(false);
    setShowImageLibrary(false);
    setShowPersonaPanel(false);
    setEditingPersonaId(null);
    setMobileSidebarOpen(false);
  };

  const openPersonaEditor = (personaId: string) => {
    const persona = getPersona(panelPersonas, personaId);
    if (editingPersonaId === persona.id) {
      setEditingPersonaId(null);
      setPersonaTitleDraft("");
      setPersonaPromptDraft("");
      setPersonaImageGenerationDraft(false);
      setPersonaWorkflowFontReferenceDraft("");
      setPersonaWorkflowFontReferenceImagesDraft([]);
      setPersonaWorkflowReferencesDraft(getDefaultWorkflowReferences());
      return;
    }

    setEditingPersonaId(persona.id);
    setPersonaTitleDraft(persona.name);
    setPersonaPromptDraft(persona.prompt);
    setPersonaImageGenerationDraft(persona.generateImage === true);
    setPersonaWorkflowFontReferenceDraft(persona.workflowFontReference ?? "");
    setPersonaWorkflowFontReferenceImagesDraft(normalizeWorkflowReferenceImages({ images: persona.workflowFontReferenceImages }));
    setPersonaWorkflowReferencesDraft(normalizeWorkflowReferences(persona.workflowReferences));
  };

  const createPersona = () => {
    const persona: Persona = {
      id: `${personaPanelSource === "custom" ? "custom-persona" : "persona"}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name: "新建人设",
      desc: "自定义内置提示与对话方式",
      prompt: "请根据我的要求，以这个人设的专业角度进行分析和回答。",
      generateImage: false,
      workflowFontReference: "",
      workflowFontReferenceImages: [],
      workflowReferences: getDefaultWorkflowReferences(),
    };

    if (personaPanelSource === "custom") {
      setCustomPersonaProfiles((currentProfiles) => [...currentProfiles, persona]);
    } else {
      setPersonaProfiles((currentProfiles) => [...currentProfiles, persona]);
    }
    setEditingPersonaId(persona.id);
    setPersonaTitleDraft(persona.name);
    setPersonaPromptDraft(persona.prompt);
    setPersonaImageGenerationDraft(false);
    setPersonaWorkflowFontReferenceDraft("");
    setPersonaWorkflowFontReferenceImagesDraft([]);
    setPersonaWorkflowReferencesDraft(getDefaultWorkflowReferences());
  };

  const deletePersona = (personaId: string) => {
    const isCustomPersona = customPersonaProfiles.some((persona) => persona.id === personaId);

    if (isCustomPersona) {
      setCustomPersonaProfiles((currentProfiles) => currentProfiles.filter((persona) => persona.id !== personaId));
    } else {
      setPersonaProfiles((currentProfiles) => currentProfiles.filter((persona) => persona.id !== personaId));
    }
    setSessions((currentSessions) =>
      currentSessions.map((session) => (session.personaId === personaId ? { ...session, personaId: null } : session)),
    );
    setEditingPersonaId(null);
    setPersonaTitleDraft("");
    setPersonaPromptDraft("");
    setPersonaImageGenerationDraft(false);
    setPersonaWorkflowFontReferenceDraft("");
    setPersonaWorkflowFontReferenceImagesDraft([]);
    setPersonaWorkflowReferencesDraft(getDefaultWorkflowReferences());
  };

  const cancelPersonaEdit = () => {
    setEditingPersonaId(null);
    setPersonaTitleDraft("");
    setPersonaPromptDraft("");
    setPersonaImageGenerationDraft(false);
    setPersonaWorkflowFontReferenceDraft("");
    setPersonaWorkflowFontReferenceImagesDraft([]);
    setPersonaWorkflowReferencesDraft(getDefaultWorkflowReferences());
  };

  const savePersonaEdit = () => {
    if (!editingPersonaId) return;

    const isSavingWorkflowPersona = personaPanelSource === "custom" && customPersonaProfiles.some((persona) => persona.id === editingPersonaId);
    const normalizedWorkflowReferences = normalizeWorkflowReferences(personaWorkflowReferencesDraft);
    const workflowPrompt = buildWorkflowPromptFromReferences(normalizedWorkflowReferences);
    const updatePersona = (persona: Persona) =>
      persona.id === editingPersonaId
        ? {
            ...persona,
            name: personaTitleDraft.trim() || persona.name,
            prompt: isSavingWorkflowPersona ? workflowPrompt || persona.prompt : personaPromptDraft.trim() || persona.prompt,
            generateImage: personaImageGenerationDraft,
            workflowFontReference: isSavingWorkflowPersona ? personaWorkflowFontReferenceDraft.trim() : persona.workflowFontReference ?? "",
            workflowFontReferenceImages: isSavingWorkflowPersona ? personaWorkflowFontReferenceImagesDraft : persona.workflowFontReferenceImages ?? [],
            workflowReferences: normalizedWorkflowReferences,
          }
        : persona;

    if (customPersonaProfiles.some((persona) => persona.id === editingPersonaId)) {
      setCustomPersonaProfiles((currentProfiles) => currentProfiles.map(updatePersona));
    } else {
      setPersonaProfiles((currentProfiles) => currentProfiles.map(updatePersona));
    }
    setEditingPersonaId(null);
    setPersonaWorkflowReferencesDraft(getDefaultWorkflowReferences());
  };

  const resetPersona = (personaId: string) => {
    const isCustomPersona = customPersonaProfiles.some((persona) => persona.id === personaId);
    const defaultPersona = getPersona(isCustomPersona ? defaultCustomPersonas : defaultPersonas, personaId);
    if (isCustomPersona) {
      setCustomPersonaProfiles((currentProfiles) => currentProfiles.map((persona) => (persona.id === personaId ? defaultPersona : persona)));
    } else {
      setPersonaProfiles((currentProfiles) => currentProfiles.map((persona) => (persona.id === personaId ? defaultPersona : persona)));
    }
    setPersonaTitleDraft(defaultPersona.name);
    setPersonaPromptDraft(defaultPersona.prompt);
    setPersonaImageGenerationDraft(defaultPersona.generateImage === true);
    setPersonaWorkflowFontReferenceDraft(defaultPersona.workflowFontReference ?? "");
    setPersonaWorkflowFontReferenceImagesDraft(normalizeWorkflowReferenceImages({ images: defaultPersona.workflowFontReferenceImages }));
    setPersonaWorkflowReferencesDraft(normalizeWorkflowReferences(defaultPersona.workflowReferences));
  };

  const copyMessage = async (text: string) => {
    await navigator.clipboard?.writeText(text);
  };

  const toggleSessionPin = (sessionId: string) => {
    skipNextWorkspaceSaveRef.current = false;
    setSessions((currentSessions) =>
      sortChatSessions(
        currentSessions.map((session) =>
          session.id === sessionId
            ? {
                ...session,
                pinnedAt: session.pinnedAt ? null : Date.now(),
              }
            : session,
        ),
      ),
    );
    setOpenSessionMenuId(null);
  };

  const deleteSession = (sessionId: string) => {
    stopSessionResponse(sessionId);
    setOpenSessionMenuId((current) => (current === sessionId ? null : current));
    setComposerDrafts((current) => {
      if (!current[sessionId]) return current;
      const next = { ...current };
      delete next[sessionId];
      return next;
    });
    setSessions((current) => {
      const nextSessions = sortChatSessions(current.filter((session) => session.id !== sessionId));
      if (!nextSessions.length) {
        const nextSession = createEmptyChatSession();
        setActiveSessionId(nextSession.id);
        return [nextSession];
      }

      if (sessionId === activeSessionId) setActiveSessionId(nextSessions[0].id);
      return nextSessions;
    });
  };

  const stopActiveResponse = () => {
    stopSessionResponse(activeSessionId);
  };

  const editUserMessage = (index: number) => {
    const target = messages[index];
    if (!target || target.role !== "user") return;
    if (isSending) stopActiveResponse();
    updateSessionMessages(activeSessionId, messages.slice(0, index));
    setInput(target.text);
    setAttachments(target.referenceImages ?? []);
    setShowSearch(false);
    setShowImageLibrary(false);
    setShowPersonaPanel(false);
    setEditingPersonaId(null);
    setActiveComposerTool(null);
  };

  const regenerateResponse = async () => {
    if (isSending || sessionRequestHandlesRef.current.has(activeSessionId)) return;

    const sessionId = activeSessionId;
    const lastAssistantIndex = [...messages].map((message) => message.role).lastIndexOf("assistant");
    const baseMessages = lastAssistantIndex > 0 ? messages.slice(0, lastAssistantIndex) : messages;
    const hasUserMessage = baseMessages.some((message) => message.role === "user");
    if (!hasUserMessage) return;

    updateSessionMessages(sessionId, baseMessages);
    const { requestId, controller: requestController } = beginSessionRequest(sessionId);

    try {
      const lastUserMessage = [...baseMessages].reverse().find((message) => message.role === "user");
      const lastReferenceImages = lastUserMessage?.referenceImages?.filter((attachment) => attachment.type === "image" && attachment.dataUrl) ?? [];
      const previousGeneratedImageMessage = getPreviousGeneratedImageMessage(baseMessages);
      const previousGeneratedImageUrl = previousGeneratedImageMessage?.imageUrls?.[0] ?? previousGeneratedImageMessage?.imageUrl ?? "";
      const previousImageContextPrompt = previousGeneratedImageMessage?.imageContextPrompt ?? previousGeneratedImageMessage?.imagePrompt;
      const routingDecision = lastUserMessage
        ? getImageRoutingDecision({
            text: lastUserMessage.text,
            activeComposerTool: null,
            activePersona,
            referenceImages: lastReferenceImages,
            previousAssistantText: getPreviousAssistantText(baseMessages),
            previousGeneratedImageUrl,
          })
        : null;
      const assistantTurn = lastUserMessage && routingDecision ? await requestAssistantTurn(baseMessages, routingDecision, null, requestController.signal) : null;
      const effectiveRoutingDecision = assistantTurn?.routingDecision ?? routingDecision;

      if (lastUserMessage && effectiveRoutingDecision?.shouldGenerate) {
        try {
          const previousGeneratedReference = effectiveRoutingDecision.usePreviousGeneratedImage ? await imageUrlToReferenceAttachment(previousGeneratedImageUrl, requestController.signal) : null;
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          const imageReferences = previousGeneratedReference ? [previousGeneratedReference] : lastReferenceImages;
          const imagePrompt = effectiveRoutingDecision.personaImagePrompt
            ? effectiveRoutingDecision.personaImagePrompt
            : effectiveRoutingDecision.usePreviousImagePlan
              ? buildPromptFromPreviousImagePlan(lastUserMessage.text, getPreviousAssistantText(baseMessages))
              : effectiveRoutingDecision.reusePreviousImagePrompt
                ? buildPreviousImageRepeatPrompt(lastUserMessage.text, previousImageContextPrompt)
              : effectiveRoutingDecision.usePreviousGeneratedImage
                ? buildPromptFromPreviousGeneratedImageEdit(lastUserMessage.text, previousImageContextPrompt)
                : assistantTurn?.imagePrompt || lastUserMessage.text;
          setSessionRequestPhase(sessionId, requestId, "image", lastUserMessage.text || activePersona?.name || imagePrompt);
          const imageResult = await requestGeneratedImage(imagePrompt, imageReferences, requestController.signal, lastUserMessage.text || imagePrompt);
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          updateSessionMessages(sessionId, (current) => [
            ...current,
            {
              role: "assistant",
              text: imageResult.usedReference ? "已根据参考图完成改图" : "图片编辑通道暂时繁忙，已先按文字生成一张图。",
              imageUrl: imageResult.imageUrl,
              imageUrls: imageResult.imageUrls,
              imagePrompt: lastUserMessage.text || (effectiveRoutingDecision.personaImagePrompt ? activePersona?.name : imagePrompt),
              imageContextPrompt: imagePrompt,
              imageSizePreset,
              animate: true,
            },
          ]);
        } catch (imageError) {
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          const reason = imageError instanceof Error ? imageError.message : "图片生成失败";
          updateSessionMessages(sessionId, (current) => [...current, { role: "assistant", text: `图片生成失败：${reason}`, animate: true }]);
        }
      } else {
        const assistantText = assistantTurn?.reply || (await requestAssistantMessage(baseMessages, requestController.signal));
        if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
        updateSessionMessages(sessionId, (current) => [...current, { role: "assistant", text: assistantText, animate: true }]);
      }
    } catch (error) {
      if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
      const message = error instanceof Error ? error.message : "连接失败";
      updateSessionMessages(sessionId, (current) => [...current, { role: "assistant", text: `重新生成失败：${message}` }]);
    } finally {
      finishSessionRequest(sessionId, requestId);
    }
  };

  const sendMessage = async () => {
    const content = input.trim();
    if ((!content && attachments.length === 0) || isSending || sessionRequestHandlesRef.current.has(activeSessionId)) return;

    const currentComposerTool = activeComposerTool;
    const currentAttachments = attachments;
    const referenceImages = currentAttachments.filter((attachment) => attachment.type === "image" && attachment.dataUrl);
    const previousAssistantText = getPreviousAssistantText(messages);
    const previousGeneratedImageMessage = getPreviousGeneratedImageMessage(messages);
    const previousGeneratedImageUrl = previousGeneratedImageMessage?.imageUrls?.[0] ?? previousGeneratedImageMessage?.imageUrl ?? "";
    const previousImageContextPrompt = previousGeneratedImageMessage?.imageContextPrompt ?? previousGeneratedImageMessage?.imagePrompt;
    const routingDecision = getImageRoutingDecision({
      text: content,
      activeComposerTool: currentComposerTool,
      activePersona,
      referenceImages,
      previousAssistantText,
      previousGeneratedImageUrl,
    });
    const nextMessages: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        text: content,
        referenceImages: currentAttachments,
      },
    ];
    const sessionId = activeSessionId;
    updateSessionMessages(sessionId, nextMessages);
    updateComposerDraft(sessionId, (current) => ({
      ...current,
      input: "",
      attachments: [],
      activeTool: null,
    }));
    setShowSearch(false);
    setShowImageLibrary(false);
    setShowPersonaPanel(false);
    setEditingPersonaId(null);
    const { requestId, controller: requestController } = beginSessionRequest(sessionId);

    try {
      const assistantTurn = await requestAssistantTurn(nextMessages, routingDecision, currentComposerTool, requestController.signal);
      if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
      const effectiveRoutingDecision = assistantTurn.routingDecision;

      if (effectiveRoutingDecision.shouldGenerate) {
        try {
          const previousGeneratedReference = effectiveRoutingDecision.usePreviousGeneratedImage ? await imageUrlToReferenceAttachment(previousGeneratedImageUrl, requestController.signal) : null;
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          const imageReferences = previousGeneratedReference ? [previousGeneratedReference] : referenceImages;
          const imagePrompt = effectiveRoutingDecision.personaImagePrompt
            ? effectiveRoutingDecision.personaImagePrompt
            : effectiveRoutingDecision.usePreviousImagePlan
            ? buildPromptFromPreviousImagePlan(content, previousAssistantText)
            : effectiveRoutingDecision.reusePreviousImagePrompt
              ? buildPreviousImageRepeatPrompt(content, previousImageContextPrompt)
            : effectiveRoutingDecision.usePreviousGeneratedImage
              ? buildPromptFromPreviousGeneratedImageEdit(content, previousImageContextPrompt)
              : assistantTurn.imagePrompt || content || "请参考上传图片生成一张新图片。";
          setSessionRequestPhase(sessionId, requestId, "image", content || activePersona?.name || imagePrompt);
          const imageResult = await requestGeneratedImage(imagePrompt, imageReferences, requestController.signal, content || imagePrompt);
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          updateSessionMessages(sessionId, (current) => [
            ...current,
            {
              role: "assistant",
              text: imageReferences.length
                ? imageResult.usedReference
                  ? "已根据参考图完成改图"
                  : "图片编辑通道暂时繁忙，已先按文字生成一张图"
                : "已根据你的描述生成图片。",
              imageUrl: imageResult.imageUrl,
              imageUrls: imageResult.imageUrls,
              imagePrompt: content || (effectiveRoutingDecision.personaImagePrompt ? activePersona?.name : imagePrompt),
              imageContextPrompt: imagePrompt,
              imageSizePreset,
              animate: true,
            },
          ]);
        } catch (imageError) {
          if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
          const reason = imageError instanceof Error ? imageError.message : "图片生成失败";
          updateSessionMessages(sessionId, (current) => [...current, { role: "assistant", text: `图片生成失败：${reason}`, animate: true }]);
        }
      } else {
        const assistantText = assistantTurn.reply || (await requestAssistantMessage(nextMessages, requestController.signal));
        if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
        updateSessionMessages(sessionId, (current) => [...current, { role: "assistant", text: assistantText, animate: true }]);
      }
    } catch (error) {
      if (!isSessionRequestCurrent(sessionId, requestId, requestController)) return;
      const message = error instanceof Error ? error.message : "连接失败";
      updateSessionMessages(sessionId, (current) => [
        ...current,
        {
          role: "assistant",
          text: `请求失败：${message}`,
        },
      ]);
    } finally {
      finishSessionRequest(sessionId, requestId);
    }
  };

  const theme = {
    main: darkMode ? "bg-[#111216] text-[#f4f4f5]" : "bg-[#f4f4f6] text-[#18181b]",
    sidebar: darkMode ? "qyh-glass-sidebar border-white/8" : "qyh-glass-sidebar border-black/8",
    hover: darkMode ? "hover:bg-white/[.06]" : "hover:bg-black/[.045]",
    subtle: darkMode ? "text-[#adb0b8]" : "text-[#62636a]",
    card: darkMode ? "border-white/9 bg-[#18191d]" : "border-black/8 bg-[#ffffff]",
    headerHover: darkMode ? "hover:bg-white/[.06]" : "hover:bg-black/[.045]",
    input: darkMode ? "border-white/10 bg-[#1a1b20] shadow-[0_18px_52px_rgba(0,0,0,.28)]" : "border-black/9 bg-[#ffffff] shadow-[0_14px_38px_rgba(24,24,27,.08)]",
    inputButton: darkMode ? "border-white/11 hover:bg-white/[.06]" : "border-black/9 hover:bg-black/[.04]",
    userBubble: darkMode ? "bg-[#222329] text-[#f4f4f5]" : "bg-[#e8e9ed] text-[#18181b]",
    primaryButton: "bg-[#c7f64a] text-[#18181b]",
  };

  if (showEcommerceGenerator) {
    return (
      <main className={`qyh-chat-workspace ${embedded ? "studio-chat-embedded" : ""} qyh-page-enter relative flex h-[100dvh] overflow-hidden transition-colors duration-300 ${theme.main}`}>
        <EcommerceMainImageGenerator darkMode={darkMode} onBack={() => setShowEcommerceGenerator(false)} />
      </main>
    );
  }

  return (
    <main className={`qyh-chat-workspace ${embedded ? "studio-chat-embedded" : ""} qyh-page-enter relative flex h-[100dvh] overflow-hidden transition-colors duration-300 ${theme.main}`}>
      {isDraggingFiles ? (
        <div className="pointer-events-none fixed inset-0 z-[120] flex items-center justify-center bg-black/34 p-6 backdrop-blur-sm">
          <div className={`flex min-h-56 w-full max-w-lg flex-col items-center justify-center rounded-[20px] border-2 border-dashed p-8 text-center shadow-[0_28px_90px_rgba(0,0,0,.28)] ${darkMode ? "border-[#c7f64a]/36 bg-[#18191d]/94 text-white" : "border-[#9fbd38]/52 bg-[#ffffff]/96 text-[#18181b]"}`}>
            <UploadCloud className="h-12 w-12" />
            <p className="mt-4 text-xl font-semibold">松开即可添加到对话</p>
            <p className={`mt-2 text-sm ${darkMode ? "text-white/62" : "text-[#6f6f6f]"}`}>支持图片拖拽到页面任意位置，也可以直接粘贴截图或复制的图片</p>
          </div>
        </div>
      ) : null}
      {mobileSidebarOpen ? (
        <button type="button" onClick={() => setMobileSidebarOpen(false)} className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px]" aria-label="关闭侧栏" />
      ) : null}
      <aside className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-[264px] shrink-0 flex-col overflow-hidden border-r p-3 shadow-[18px_0_50px_rgba(0,0,0,.18)] transition-transform duration-300 lg:static lg:translate-x-0 lg:shadow-none ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"} ${theme.sidebar}`}>
        <div className="flex items-center justify-between px-2 py-2">
          <button type="button" onClick={onBack} className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold ${theme.hover}`}>
            <StudioBrandMark className="h-7 w-7" />
            内部工作台
          </button>
          <div className="flex items-center gap-1">
            <button type="button" onClick={startNewChat} className={`flex h-8 w-8 items-center justify-center rounded-lg ${theme.hover}`} aria-label="新建对话">
              <SquarePen className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setMobileSidebarOpen(false)} className={`flex h-8 w-8 items-center justify-center rounded-lg lg:hidden ${theme.hover}`} aria-label="关闭侧栏">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="mt-3 space-y-1 text-sm">
          {[
            [Plus, "新建聊天"],
            [Search, "搜索聊天"],
            [ImageIcon, "图片"],
            [LayoutDashboard, "人设"],
            [Settings, "工作流"],
          ].map(([Icon, label]) => (
            <button
              key={label as string}
              type="button"
              onClick={() => {
                if (label === "新建聊天") startNewChat();
                if (label === "搜索聊天") {
                  setShowSearch((value) => !value);
                  setChatHistoryExpanded(true);
                  setShowImageLibrary(false);
                  setShowPersonaPanel(false);
                  setEditingPersonaId(null);
                }
                if (label === "图片") {
                  setShowImageLibrary((value) => !value);
                  setShowSearch(false);
                  setShowPersonaPanel(false);
                  setEditingPersonaId(null);
                }
                if (label === "人设") {
                  setShowPersonaPanel((value) => (personaPanelSource === "persona" ? !value : true));
                  setPersonaPanelSource("persona");
                  setShowSearch(false);
                  setShowImageLibrary(false);
                  setEditingPersonaId(null);
                }
                if (label === "工作流") {
                  setShowEcommerceGenerator((value) => !value);
                  setShowPersonaPanel(false);
                  setShowSearch(false);
                  setShowImageLibrary(false);
                  setEditingPersonaId(null);
                }
                if (label !== "搜索聊天") setMobileSidebarOpen(false);
              }}
              className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left transition ${(label === "搜索聊天" && showSearch) || (label === "人设" && showPersonaPanel && personaPanelSource === "persona") || (label === "工作流" && showEcommerceGenerator) || (label === "图片" && showImageLibrary) ? (darkMode ? "bg-white/[.08]" : "bg-black/[.055]") : theme.hover}`}
            >
              <Icon className={`h-4 w-4 ${(label === "搜索聊天" && showSearch) || (label === "人设" && showPersonaPanel && personaPanelSource === "persona") || (label === "工作流" && showEcommerceGenerator) || (label === "图片" && showImageLibrary) ? "text-[#9fbd38] dark:text-[#c7f64a]" : theme.subtle}`} />
              <span>{label as string}</span>
            </button>
          ))}
        </nav>

        {showSearch ? (
          <div className={`mt-3 flex h-9 items-center gap-2 rounded-lg border px-3 ${theme.inputButton}`}>
            <Search className={`h-4 w-4 ${theme.subtle}`} />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="搜索聊天"
              className={`min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#8f8f8f] ${darkMode ? "text-[#ececec]" : "text-[#171717]"}`}
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => {
            setChatHistoryExpanded((current) => !current);
            setOpenSessionMenuId(null);
          }}
          className={`mt-6 flex h-9 w-full items-center justify-between rounded-lg px-3 text-xs font-semibold transition ${theme.hover} ${theme.subtle}`}
          aria-expanded={chatHistoryExpanded}
          aria-controls="chat-history-list"
        >
          <span className="flex items-center gap-2">
            <ChevronRight className={`h-3.5 w-3.5 transition-transform duration-200 ${chatHistoryExpanded ? "rotate-90" : ""}`} aria-hidden="true" />
            最近对话
          </span>
          <span className="font-normal tabular-nums">{filteredSessions.length}</span>
        </button>
        <div id="chat-history-list" className="min-h-0 flex-1 overflow-hidden">
          {chatHistoryExpanded ? (
            <div className="qyh-chat-scroll h-full space-y-1 overflow-y-auto pt-2 pr-1 text-sm">
              {visibleSidebarSessions.map((session) => (
                <div key={session.id} data-session-menu className="group relative">
                  <div className={`flex items-center rounded-lg transition ${session.id === activeSessionId ? (darkMode ? "bg-[linear-gradient(90deg,rgba(199,246,74,.13),transparent)] ring-1 ring-inset ring-[#c7f64a]/16" : "bg-[linear-gradient(90deg,rgba(24,24,27,.12),transparent)] ring-1 ring-inset ring-black/5") : theme.hover}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(session.id);
                        setShowSearch(false);
                        setShowImageLibrary(false);
                        setShowPersonaPanel(false);
                        setEditingPersonaId(null);
                        setOpenSessionMenuId(null);
                        setMobileSidebarOpen(false);
                      }}
                      className={`min-w-0 flex-1 overflow-hidden rounded-lg px-3 py-2 text-left ${session.id === activeSessionId ? "" : theme.hover}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {session.pinnedAt ? <Pin className={`h-3 w-3 shrink-0 ${theme.subtle}`} aria-hidden="true" /> : null}
                        <span className="truncate">{session.title}</span>
                      </span>
                    </button>
                    {sessionRequestStates[session.id] ? (
                      <span
                        className={`mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${theme.subtle}`}
                        title={sessionRequestStates[session.id].phase === "image" ? "正在生成图片" : "正在思考"}
                        aria-label={sessionRequestStates[session.id].phase === "image" ? "正在生成图片" : "正在思考"}
                      >
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenSessionMenuId((current) => (current === session.id ? null : session.id));
                      }}
                      className={`mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 transition hover:opacity-100 md:opacity-0 md:group-hover:opacity-100 ${theme.hover}`}
                      aria-label={`${session.title}的聊天选项`}
                      aria-expanded={openSessionMenuId === session.id}
                    >
                      <MoreHorizontal className={`h-4 w-4 ${theme.subtle}`} />
                    </button>
                  </div>
                  {openSessionMenuId === session.id ? (
                    <div
                      role="menu"
                      aria-label={`${session.title}的聊天选项`}
                      className={`absolute right-1 top-9 z-30 w-36 rounded-lg border p-1 shadow-xl ${darkMode ? "border-white/10 bg-[#2b2b2b] shadow-black/40" : "border-black/10 bg-white shadow-black/15"}`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => toggleSessionPin(session.id)}
                        className={`flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm ${darkMode ? "hover:bg-white/8" : "hover:bg-black/5"}`}
                      >
                        <Pin className="h-4 w-4" />
                        {session.pinnedAt ? "取消置顶" : "置顶"}
                      </button>
                      <div className={`my-1 h-px ${darkMode ? "bg-white/10" : "bg-black/8"}`} />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => deleteSession(session.id)}
                        className={`flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm text-[#e5484d] ${darkMode ? "hover:bg-white/8" : "hover:bg-black/5"}`}
                      >
                        <Trash2 className="h-4 w-4" />
                        删除
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
              {filteredSessions.length === 0 ? <p className={`px-3 py-2 text-xs ${theme.subtle}`}>没有找到聊天</p> : null}
              {!normalizedSearchQuery && filteredSessions.length > historyLimit ? (
                <button type="button" onClick={() => setHistoryLimit((current) => current + 30)} className={`mt-2 flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold ${theme.hover} ${theme.subtle}`}>
                  显示更多 · 还有 {filteredSessions.length - historyLimit} 条
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={`mt-4 rounded-xl border p-3 transition-colors duration-300 ${theme.card}`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">本机工作区</p>
              <p className={`mt-1 text-xs leading-5 ${theme.subtle}`}>对话、人设与工作流自动同步</p>
            </div>
            <WorkspaceStatus darkMode={darkMode} compact />
          </div>
          <button type="button" onClick={onCreateClick} className="mt-3 flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#c7f64a] px-4 text-sm font-semibold text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.18)] transition hover:-translate-y-0.5 hover:bg-[#d2ff5a]">
            <Sparkles className="h-4 w-4" />
            打开商品工作台
          </button>
        </div>
      </aside>

      <section className="flex h-[100dvh] min-w-0 flex-1 flex-col overflow-hidden">
        <header className={`qyh-glass-header flex h-14 shrink-0 items-center justify-between px-4 md:px-6 ${darkMode ? "" : ""}`}>
          <button type="button" onClick={() => setMobileSidebarOpen(true)} className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold lg:hidden ${theme.headerHover}`}>
            <Menu className="h-4 w-4" />
            菜单
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleThemeMode}
              className={`hidden h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition hover:-translate-y-0.5 hover:opacity-90 sm:flex ${theme.inputButton}`}
              title={darkMode ? "当前:深色(点击切换到浅色)" : "当前:浅色(点击切换到深色)"}
              aria-label={`切换主题,当前${darkMode ? "深色" : "浅色"}`}
            >
              {darkMode ? <Sun className="h-4 w-4 text-[#c7f64a]" /> : <Moon className="h-4 w-4 text-[#9fbd38]" />}
              {darkMode ? "深色" : "浅色"}
            </button>
            <WorkspaceStatus darkMode={darkMode} />
            <button type="button" onClick={onCreateClick} className={`rounded-full border px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 hover:opacity-90 ${theme.inputButton}`}>
              商品工作台
            </button>
          </div>
        </header>

        {activePersona ? (
          <div className={`flex h-11 shrink-0 items-center gap-2.5 border-b px-4 md:px-6 ${darkMode ? "border-white/6 bg-white/[.02]" : "border-black/5 bg-black/[.012]"}`}>
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">
              {activePersona.name.slice(0, 1)}
            </span>
            <span className="truncate text-sm font-semibold">{activePersona.name}</span>
            {activePersona.desc ? (
              <>
                <span className={`hidden shrink-0 sm:inline ${theme.subtle}`}>·</span>
                <span className={`hidden min-w-0 truncate text-xs sm:inline ${theme.subtle}`}>{activePersona.desc}</span>
              </>
            ) : null}
          </div>
        ) : null}

        <div className={`flex min-h-0 w-full flex-1 flex-col ${showCenteredComposer ? "qyh-chat-idle justify-center overflow-y-auto py-6" : ""}`}>
          <div className={`qyh-chat-scroll px-4 md:px-8 ${showCenteredComposer ? "flex-none overflow-visible py-0" : "min-h-0 flex-1 overflow-y-auto py-8"}`}>
            <div className={`mx-auto w-full ${showImageLibrary ? "max-w-6xl" : showPersonaPanel ? "max-w-5xl" : "max-w-4xl"}`}>
              {showSearch ? (
                <ChatSearchPanel
                  darkMode={darkMode}
                  inputButton={theme.inputButton}
                  onOpenSession={(sessionId) => {
                    setActiveSessionId(sessionId);
                    setShowSearch(false);
                    setShowImageLibrary(false);
                    setShowPersonaPanel(false);
                    setEditingPersonaId(null);
                  }}
                  onQueryChange={setSearchQuery}
                  query={searchQuery}
                  results={chatSearchResults}
                  subtle={theme.subtle}
                />
              ) : showImageLibrary ? (
                <ImageHistoryPanel
                  darkMode={darkMode}
                  inputButton={theme.inputButton}
                  items={generatedImageHistory}
                  onOpenSession={(sessionId) => {
                    setActiveSessionId(sessionId);
                    setShowImageLibrary(false);
                    setShowPersonaPanel(false);
                    setEditingPersonaId(null);
                  }}
                  subtle={theme.subtle}
                />
              ) : showPersonaPanel ? (
                <PersonaSelector
                  activePersonaId={panelActivePersonaId}
                  allowDeleteBasePersonas
                  basePersonas={panelBasePersonas}
                  darkMode={darkMode}
                  editingPersonaId={editingPersonaId}
                  personas={panelPersonas}
                  imageGenerationDraft={personaImageGenerationDraft}
                  promptDraft={personaPromptDraft}
                  titleDraft={personaTitleDraft}
                  workflowFontReferenceDraft={personaWorkflowFontReferenceDraft}
                  workflowFontReferenceImagesDraft={personaWorkflowFontReferenceImagesDraft}
                  workflowReferencesDraft={personaWorkflowReferencesDraft}
                  showWorkflowReferences={personaPanelSource === "custom"}
                  onCancelEdit={cancelPersonaEdit}
                  onCreatePersona={createPersona}
                  onDeletePersona={deletePersona}
                  onDraftImageGenerationChange={setPersonaImageGenerationDraft}
                  onDraftPromptChange={setPersonaPromptDraft}
                  onDraftTitleChange={setPersonaTitleDraft}
                  onDraftWorkflowFontReferenceChange={setPersonaWorkflowFontReferenceDraft}
                  onDraftWorkflowFontReferenceImagesChange={setPersonaWorkflowFontReferenceImagesDraft}
                  onDraftWorkflowReferencesChange={setPersonaWorkflowReferencesDraft}
                  onOpenEditor={openPersonaEditor}
                  onResetPersona={resetPersona}
                  onSavePersona={savePersonaEdit}
                  onStartPersonaChat={startPersonaChat}
                />
              ) : messages.length > 0 ? (
                <div className="space-y-6 pb-8">
                  {messages.map((message, index) => (
                    <div key={`${message.role}-${index}`} className={`group flex items-start gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                      {message.role === "user" ? (
                        <div className="mt-2 flex opacity-0 transition group-hover:opacity-100">
                          <button type="button" onClick={() => editUserMessage(index)} className={`flex h-7 w-7 items-center justify-center rounded-md ${theme.headerHover}`} aria-label="编辑消息">
                            <SquarePen className={`h-3.5 w-3.5 ${theme.subtle}`} />
                          </button>
                          <button type="button" onClick={() => copyMessage(message.text)} className={`flex h-7 w-7 items-center justify-center rounded-md ${theme.headerHover}`} aria-label="复制消息">
                            <Copy className={`h-3.5 w-3.5 ${theme.subtle}`} />
                          </button>
                        </div>
                      ) : null}
                      {message.role === "user" ? (
                        <div className="flex max-w-[min(90%,48rem)] flex-col items-end gap-2 text-sm leading-6">
                          {message.referenceImages?.length ? (
                            <div className="flex max-w-md flex-wrap justify-end gap-2">
                              {message.referenceImages.map((attachment) =>
                                attachment.type === "image" && attachment.dataUrl ? (
                                  <img key={attachment.id} src={attachment.dataUrl} alt={attachment.name} className={`h-20 w-20 rounded-2xl border object-cover ${darkMode ? "border-white/10 bg-[#2f2f2f]" : "border-black/10 bg-white"}`} />
                                ) : (
                                  <span key={attachment.id} className={`flex max-w-[180px] items-center gap-2 rounded-full border px-3 py-1 text-xs ${theme.inputButton}`}>
                                    <FileText className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{attachment.name}</span>
                                  </span>
                                ),
                              )}
                            </div>
                          ) : null}
                          {message.text ? (
                            <div className={`rounded-[16px] px-4 py-3 shadow-sm ${darkMode ? "bg-[#222329] text-[#f4f4f5]" : "bg-[#e8e9ed] text-[#18181b]"}`}>
                              <span>{message.text}</span>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex max-w-[min(92%,52rem)] gap-2.5">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">
                            {activePersona ? activePersona.name.slice(0, 1) : <Sparkles className="h-3.5 w-3.5" />}
                          </span>
                          <div className="min-w-0 flex-1 rounded-[18px] px-3.5 py-3 text-sm leading-7">
                            <p className={`mb-1 flex items-center gap-1.5 text-xs font-semibold ${theme.subtle}`}>
                              {activePersona ? activePersona.name : "内部工作台"}
                            </p>
                            <AnimatedAssistantText active={message.animate === true && index === messages.length - 1} darkMode={darkMode} text={message.text} />
                            {message.imageUrls?.length || message.imageUrl ? (
                              <GeneratedImageCard darkMode={darkMode} imageUrls={message.imageUrls?.length ? message.imageUrls : message.imageUrl ? [message.imageUrl] : []} imagePrompt={message.imagePrompt} subtle={theme.subtle} inputButton={theme.inputButton} />
                            ) : null}
                          </div>
                        </div>
                      )}
                      {message.role === "assistant" && index > 0 ? (
                        <div className="mt-2 flex opacity-0 transition group-hover:opacity-100">
                          <button type="button" onClick={() => copyMessage(message.text)} className={`flex h-7 w-7 items-center justify-center rounded-md ${theme.headerHover}`} aria-label="复制回复">
                            <Copy className={`h-3.5 w-3.5 ${theme.subtle}`} />
                          </button>
                          <button type="button" onClick={regenerateResponse} disabled={isSending} className={`flex h-7 w-7 items-center justify-center rounded-md disabled:opacity-40 ${theme.headerHover}`} aria-label="重新生成">
                            <RotateCcw className={`h-3.5 w-3.5 ${theme.subtle}`} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  {isSending ? isGeneratingImage ? <ImageGenerationPlaceholder darkMode={darkMode} prompt={pendingImagePrompt} /> : <ThinkingIndicator darkMode={darkMode} /> : null}
                  <div ref={messagesEndRef} />
                </div>
              ) : (
                <div key={activeSessionId} className="qyh-chat-opening mx-auto max-w-4xl text-center">
                  {activePersona ? (
                    <>
                      <p className={`mb-2 text-xs font-semibold ${theme.subtle}`}>当前人设</p>
                      <h1 className="min-h-[4rem] text-balance text-3xl font-semibold tracking-tight md:text-5xl">
                        <span className="qyh-gradient-text">{activePersona.name}</span>
                      </h1>
                      {activePersona.desc ? (
                        <p className="mx-auto mt-4 max-w-2xl text-balance text-sm leading-7 md:text-base">
                          <span className="font-semibold">{activePersona.desc}</span>
                        </p>
                      ) : null}
                      <p className={`mx-auto mt-3 max-w-2xl text-balance text-sm leading-7 ${theme.subtle}`}>
                        我是「{activePersona.name}」。告诉我你的产品、平台或素材，我会以这个身份帮你推进。
                      </p>
                    </>
                  ) : (
                    <>
                      <h1 key={embedded ? "studio-greeting" : greetingIndex} className="qyh-greeting-carousel min-h-[4rem] text-balance text-3xl font-semibold tracking-tight md:text-5xl">
                        <span className="qyh-gradient-text">{embedded ? "从一个想法开始。" : chatGreetingMessages[greetingIndex]}</span>
                      </h1>
                      <p key={embedded ? "studio-opening" : `opening-${openingIndex}`} className={`qyh-greeting-carousel mx-auto mt-4 max-w-2xl text-balance text-sm leading-7 md:text-base ${theme.subtle}`}>
                        {embedded ? "一张产品图、一句文案、一个方向。一起把灵感推敲成可执行的创作。" : chatOpeningMessages[openingIndex]}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className={`${showCenteredComposer ? "mt-8 shrink-0 px-4" : "shrink-0 px-4 pt-3"} ${showPersonaPanel ? "hidden" : ""} bg-transparent`}>
            {activePersona ? (
              <div className="mx-auto mb-2 flex w-full max-w-4xl items-center justify-center gap-2 text-xs">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#c7f64a] text-[10px] font-bold text-[#18181b]">
                  {activePersona.name.slice(0, 1)}
                </span>
                <span className={`${theme.subtle}`}>正在以 <span className="font-semibold text-foreground">{activePersona.name}</span> 身份对话</span>
                <button
                  type="button"
                  onClick={() => { setPersonaPanelSource("persona"); setShowPersonaPanel(true); setShowSearch(false); setShowImageLibrary(false); setEditingPersonaId(null); }}
                  className={`rounded-full border px-2 py-0.5 font-semibold transition hover:opacity-80 ${theme.inputButton}`}
                >
                  切换
                </button>
              </div>
            ) : null}
            <div
              className={`qyh-chat-composer ${showCenteredComposer ? "qyh-chat-composer-opening" : ""} relative mx-auto w-full max-w-4xl rounded-[16px] border p-2 transition-all duration-300 ${isDraggingFiles ? "ring-2 ring-[#c7f64a]/60" : ""} ${theme.input}`}
              onDrop={handleComposerDrop}
              onDragOver={handleComposerDragOver}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={chatFileInputAccept}
                className="hidden"
                onChange={async (event) => {
                  await addFilesToChat(event.target.files);
                  event.target.value = "";
                }}
              />
              {attachments.length ? (
                <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1">
                  {attachments.map((attachment) => (
                    attachment.type === "image" && attachment.dataUrl ? (
                      <span key={attachment.id} className={`group relative h-20 w-20 overflow-hidden rounded-2xl border ${theme.inputButton}`}>
                        <img src={attachment.dataUrl} alt={attachment.name} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))}
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition group-hover:opacity-100"
                          aria-label="移除参考图"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ) : (
                      <span key={attachment.id} className={`flex max-w-[220px] items-center gap-2 rounded-full border px-3 py-1 text-xs ${theme.inputButton}`}>
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{attachment.name}</span>
                        <button type="button" onClick={() => setAttachments((current) => current.filter((item) => item.id !== attachment.id))} aria-label="移除附件">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )
                  ))}
                </div>
              ) : null}
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onPaste={handleComposerPaste}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="描述产品、平台、市场或需要修改的图片"
                disabled={isSending}
                className={`qyh-chat-composer-textarea min-h-[58px] w-full resize-none bg-transparent px-4 py-3 text-[15px] leading-6 outline-none placeholder:text-[#8f8f8f] ${darkMode ? "text-[#ececec]" : "text-[#171717]"}`}
              />
              <div className="qyh-chat-composer-bar flex items-center justify-between px-2 pb-1">
                <div className="qyh-chat-composer-tools flex items-center gap-2">
                  <button type="button" onClick={() => fileInputRef.current?.click()} className={`flex h-9 w-9 items-center justify-center rounded-full border ${theme.inputButton}`} aria-label="添加附件">
                    <Paperclip className="h-5 w-5" strokeWidth={1.7} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveComposerTool((value) => (value === "image" ? null : "image"))}
                    className={`flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition ${
                      activeComposerTool === "image" ? "border-transparent bg-[#c7f64a] text-[#18181b] shadow-[0_5px_16px_rgba(24,24,27,.18)]" : theme.inputButton
                    }`}
                    aria-pressed={activeComposerTool === "image"}
                    aria-label={activeComposerTool === "image" ? "已选择图片，点击取消" : "图片"}
                    title={activeComposerTool === "image" ? "已选择图片，点击取消" : "图片"}
                  >
                    <ImageIcon className="h-4 w-4" />
                    图片
                  </button>
                  {activeComposerTool === "image" ? (
                    <div className={`flex h-9 items-center gap-1 rounded-full border p-1 ${theme.inputButton}`} aria-label="图片清晰度">
                      {(["1k", "2k", "4k"] as ImageSizePreset[]).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setImageSizePreset(preset)}
                          className={`h-7 rounded-full px-3 text-xs font-semibold transition ${
                            imageSizePreset === preset
                              ? "bg-[#c7f64a] text-[#18181b] shadow-sm"
                              : darkMode
                                ? "text-[#b4b4b4] hover:bg-[#2f2f2f]"
                                : "text-[#6f6f6f] hover:bg-[#f1f1f1]"
                          }`}
                          aria-pressed={imageSizePreset === preset}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className={`flex h-9 w-9 items-center justify-center rounded-full transition ${theme.headerHover}`} aria-label="语音">
                    <Mic className="h-4 w-4" />
                  </button>
                  {isSending ? (
                    <button type="button" onClick={stopActiveResponse} className={`flex h-9 w-9 items-center justify-center rounded-full transition hover:scale-105 ${theme.inputButton}`} aria-label="停止生成" title="停止生成">
                      <X className="h-4 w-4" />
                    </button>
                  ) : (
                    <button type="button" onClick={sendMessage} disabled={!input.trim() && attachments.length === 0} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#c7f64a] text-[#18181b] shadow-[0_7px_20px_rgba(24,24,27,.2)] transition hover:scale-105 hover:bg-[#d2ff5a] disabled:opacity-40 disabled:hover:scale-100" aria-label="发送">
                      <ArrowUp className="h-5 w-5" strokeWidth={1.8} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <p className={`mb-5 mt-3 shrink-0 px-4 text-center text-xs ${showPersonaPanel ? "hidden" : ""} ${theme.subtle}`}>
            AI 可能会出错，请核对产品参数、文字和平台要求。
          </p>
        </div>
      </section>
    </main>
  );
}

function Hero({
  onCreateClick,
  onHeaderAiChatClick,
  onOpenMarket,
}: {
  onCreateClick: () => void;
  onHeaderAiChatClick: () => void;
  onOpenMarket: () => void;
}) {
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [failedVideoSrc, setFailedVideoSrc] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeSlide = homeHeroSlides[activeSlideIndex];
  const videoFailed = failedVideoSrc === activeSlide.src;

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setReduceMotion(motionQuery.matches);

    updateMotionPreference();
    motionQuery.addEventListener("change", updateMotionPreference);
    return () => motionQuery.removeEventListener("change", updateMotionPreference);
  }, []);

  useEffect(() => {
    const updatePageVisibility = () => setIsPageVisible(!document.hidden);

    updatePageVisibility();
    document.addEventListener("visibilitychange", updatePageVisibility);
    return () => document.removeEventListener("visibilitychange", updatePageVisibility);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || videoFailed) return;

    if (reduceMotion || !isPageVisible) {
      video.pause();
      return;
    }

    void video.play().catch(() => undefined);
  }, [activeSlideIndex, isPageVisible, reduceMotion, videoFailed]);

  const showNextSlide = () => {
    if (reduceMotion || !isPageVisible) return;
    setActiveSlideIndex((currentIndex) => (currentIndex + 1) % homeHeroSlides.length);
  };

  const handleSlideKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") nextIndex = (index + 1) % homeHeroSlides.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + homeHeroSlides.length) % homeHeroSlides.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = homeHeroSlides.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    setActiveSlideIndex(nextIndex);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-hero-slide-index="${nextIndex}"]`)?.focus();
    });
  };

  return (
    <section id="top" className="relative isolate min-h-[100dvh] overflow-hidden bg-[#111410] text-[#f1f4ef]">
      <Header onAiChatClick={onHeaderAiChatClick} onOpenMarket={onOpenMarket} />
      <div id="qyh-hero-slide-panel" role="tabpanel" aria-label={activeSlide.label} className="absolute inset-0 z-0 overflow-hidden bg-[#111410]">
        {videoFailed || reduceMotion ? (
          <img src={activeSlide.poster} alt="" className={`absolute inset-0 h-full w-full object-cover ${activeSlide.objectClass}`} />
        ) : (
          <video
            key={activeSlide.src}
            ref={videoRef}
            className={`qyh-hero-video pointer-events-none absolute inset-0 h-full w-full object-cover ${activeSlide.objectClass}`}
            src={activeSlide.src}
            poster={activeSlide.poster}
            muted
            playsInline
            preload={activeSlideIndex === 0 ? "auto" : "metadata"}
            aria-hidden="true"
            onEnded={showNextSlide}
            onError={() => setFailedVideoSrc(activeSlide.src)}
          />
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,rgba(8,11,8,.82)_0%,rgba(8,11,8,.62)_42%,rgba(8,11,8,.18)_72%,rgba(8,11,8,.32)_100%)]" />
      <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(180deg,rgba(8,11,8,.46)_0%,rgba(8,11,8,.08)_34%,rgba(8,11,8,.78)_100%)]" />
      <div className="relative z-20 mx-auto flex min-h-[100dvh] max-w-[1440px] flex-col justify-end gap-7 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-24 md:px-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12 xl:px-12">
        <div className="qyh-hero-copy w-full max-w-[42rem] text-white lg:pb-14">
          <h1 className="max-w-[12ch] text-balance text-[clamp(2.5rem,11vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-6xl lg:text-[4.6rem]">
            上传产品图，完成整套电商视觉
          </h1>
          <p className="mt-5 max-w-[38rem] text-base leading-7 text-white/76 md:text-lg">
            从真实产品出发，规划、生成、精修一整套卖货视觉。
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onCreateClick} className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-[#c7f64a] px-6 text-sm font-semibold text-[#151914] shadow-[0_14px_36px_rgba(4,8,4,.28)] transition hover:-translate-y-0.5 hover:bg-[#d2ff5a]">
              开始创作
              <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
            </button>
            <a href="#cases" className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-white/22 bg-[#0c0f0c]/36 px-6 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:border-white/38 hover:bg-[#0c0f0c]/54">
              看生成案例
            </a>
          </div>
        </div>
        <div role="tablist" aria-label="选择首页案例视频" className="grid w-full grid-cols-5 gap-2 lg:w-[500px] lg:shrink-0">
          {homeHeroSlides.map((slide, index) => {
            const isActive = index === activeSlideIndex;

            return (
              <button
                key={slide.src}
                type="button"
                role="tab"
                aria-controls="qyh-hero-slide-panel"
                aria-selected={isActive}
                aria-label={`播放${slide.label}`}
                data-hero-slide-index={index}
                onClick={() => setActiveSlideIndex(index)}
                onKeyDown={(event) => handleSlideKeyDown(event, index)}
                className={`qyh-hero-thumbnail relative h-12 min-w-0 overflow-hidden rounded-[12px] border bg-[#111410] transition-[border-color,opacity] duration-300 sm:h-14 ${
                  isActive
                    ? "border-[#c7f64a] opacity-100 ring-2 ring-[#c7f64a]"
                    : "border-white/18 opacity-55 hover:border-white/34 hover:opacity-100"
                }`}
              >
                <img src={slide.poster} alt="" className="h-full w-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LoginModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: (identity: LoginIdentity) => void;
}) {
  const [mode, setMode] = useState<"phone" | "password" | "qr">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    if (countdown <= 0) return;

    const id = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [countdown]);

  if (!open) return null;

  const normalizedPhone = phone.replace(/\D/g, "");
  const canSendCode = normalizedPhone.length === 11 && countdown === 0;

  const sendCode = () => {
    if (!canSendCode) {
      setMessage("请输入 11 位手机号");
      return;
    }

    setMessage("验证码已发送，演示环境可输入任意 6 位数。");
    setCountdown(60);
  };

  const submitLogin = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!agreed) {
      setMessage("请先阅读并勾选用户协议和隐私政策");
      return;
    }

    if (mode === "qr") {
      onSuccess({ method: "qr", label: "内部工作台用户" });
      onClose();
      return;
    }

    if (mode === "password") {
      if (account.trim().length < 3) {
        setMessage("请输入账号、手机号或邮。");
        return;
      }

      if (password.length < 6) {
        setMessage("密码至少需要 6 位。");
        return;
      }

      onSuccess({ method: "password", label: account.trim() });
      onClose();
      return;
    }

    if (normalizedPhone.length !== 11) {
      setMessage("请输入 11 位手机号");
      return;
    }

    if (!/^\d{6}$/.test(code)) {
      setMessage("请输入 6 位验证码");
      return;
    }

    onSuccess({ method: "phone", label: normalizedPhone });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 px-4 py-8 text-white backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <button type="button" aria-label="关闭登录弹窗" onClick={onClose} className="absolute inset-0 cursor-default" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[8px] border border-white/12 bg-[linear-gradient(135deg,rgba(7,19,36,.96),rgba(3,8,17,.98))] shadow-[0_40px_120px_rgba(0,0,0,.65)] md:grid-cols-[.95fr_1.05fr]">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/8 text-white/70 transition hover:bg-white/14 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative hidden min-h-[560px] overflow-hidden border-r border-white/10 bg-[linear-gradient(126deg,rgba(78,188,255,.18),rgba(78,188,255,0)_34%),linear-gradient(236deg,rgba(137,96,255,.16),rgba(137,96,255,0)_42%),linear-gradient(rgba(10,22,42,.98),rgba(4,10,22,.98)_56%,rgba(3,6,15,.98))] p-10 md:block">
          <div className="absolute inset-0 opacity-22">
            <img src={asset("login-left-bigImg-3f4758d9.png")} alt="" className="h-full w-full object-cover" />
          </div>
          <div className="relative">
            <span className="text-3xl font-black tracking-tight text-white">个人ai工作</span>
            <p className="mt-8 max-w-sm bg-[linear-gradient(90deg,#9edcff,#b98cff)] bg-clip-text text-2xl font-bold leading-tight text-transparent">
              新一代 AI 智能体创作引擎
            </p>
            <p className="mt-4 max-w-sm text-sm leading-7 text-white/62">
              从灵感到成品，一站式 AI 视频/图片创作空间。登录后即可继续整理草稿、素材和创作记录。
            </p>
            <div className="mt-10 grid gap-3">
              {["AI视频生成", "AI图片精修", "个人素材管理", "创作记录空间"].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-[8px] border border-white/10 bg-white/[.045] px-4 py-3">
                  <span className="h-2 w-2 rounded-full bg-[#39baff]" />
                  <span className="text-sm text-white/78">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <form onSubmit={submitLogin} className="p-6 md:p-10">
          <div className="flex items-center gap-3">
            <img src={asset("qyh-icon-ae8e4e43.svg")} alt="" className="h-9 w-9" />
            <div>
              <h2 id="login-title" className="text-2xl font-bold">登录个人ai工作</h2>
              <p className="mt-1 text-sm text-white/48">继续使用 AI 视频/图片创作工具</p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 rounded-full border border-white/10 bg-white/[.045] p-1">
            <button
              type="button"
              onClick={() => setMode("phone")}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition ${mode === "phone" ? "bg-white text-[#06101a]" : "text-white/62 hover:text-white"}`}
            >
              <Smartphone className="h-4 w-4" /> 验证码登录
            </button>
            <button
              type="button"
              onClick={() => setMode("password")}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition ${mode === "password" ? "bg-white text-[#06101a]" : "text-white/62 hover:text-white"}`}
            >
              <KeyRound className="h-4 w-4" /> 密码登录
            </button>
            <button
              type="button"
              onClick={() => setMode("qr")}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-sm font-semibold transition ${mode === "qr" ? "bg-white text-[#06101a]" : "text-white/62 hover:text-white"}`}
            >
              <QrCode className="h-4 w-4" /> 扫码登录
            </button>
          </div>

          {mode === "phone" ? (
            <div className="mt-8 space-y-4">
              <label className="block">
                <span className="text-sm font-semibold text-white/74">手机</span>
                <input
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setMessage("");
                  }}
                  inputMode="numeric"
                  placeholder="请输入手机号"
                  className="mt-2 h-12 w-full rounded-[8px] border border-white/10 bg-white/[.055] px-4 text-white outline-none transition placeholder:text-white/28 focus:border-[#39baff]"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-white/74">验证</span>
                <div className="mt-2 flex gap-3">
                  <input
                    value={code}
                    onChange={(event) => {
                      setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                      setMessage("");
                    }}
                    inputMode="numeric"
                    placeholder="6 位验证码"
                    className="h-12 min-w-0 flex-1 rounded-[8px] border border-white/10 bg-white/[.055] px-4 text-white outline-none transition placeholder:text-white/28 focus:border-[#39baff]"
                  />
                  <button
                    type="button"
                    onClick={sendCode}
                    disabled={!canSendCode}
                    className="h-12 shrink-0 rounded-[8px] border border-white/12 bg-white/8 px-4 text-sm font-semibold text-white transition hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {countdown > 0 ? `${countdown}s` : "发送验证码"}
                  </button>
                </div>
              </label>
            </div>
          ) : mode === "password" ? (
            <div className="mt-8 space-y-4">
              <label className="block">
                <span className="text-sm font-semibold text-white/74">账号</span>
                <input
                  value={account}
                  onChange={(event) => {
                    setAccount(event.target.value);
                    setMessage("");
                  }}
                  placeholder="手机</ 邮箱 / 用户"
                  className="mt-2 h-12 w-full rounded-[8px] border border-white/10 bg-white/[.055] px-4 text-white outline-none transition placeholder:text-white/28 focus:border-[#39baff]"
                />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-white/74">密码</span>
                <div className="mt-2 flex h-12 items-center rounded-[8px] border border-white/10 bg-white/[.055] px-4 transition focus-within:border-[#39baff]">
                  <input
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setMessage("");
                    }}
                    type={showPassword ? "text" : "password"}
                    placeholder="请输入密"
                    className="min-w-0 flex-1 bg-transparent text-white outline-none placeholder:text-white/28"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    className="ml-3 flex h-8 w-8 items-center justify-center rounded-full text-white/52 transition hover:bg-white/10 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
              <div className="flex items-center justify-between text-xs text-white/48">
                <button type="button" className="hover:text-white">忘记密码</button>
                <button type="button" className="hover:text-white">注册账号</button>
              </div>
            </div>
          ) : (
            <div className="mt-8 flex flex-col items-center rounded-[8px] border border-white/10 bg-white/[.045] p-7">
              <img src={asset("qr-code-48cc3cfe.png")} alt="扫码登录二维" className="h-40 w-40 rounded-[8px] bg-white p-2" />
              <p className="mt-5 text-sm font-semibold text-white">使用 内部工作台 App 扫码登录</p>
              <p className="mt-2 text-center text-xs leading-5 text-white/46">演示环境点击下方登录按钮即可模拟扫码成功</p>
            </div>
          )}

          <label className="mt-6 flex cursor-pointer items-start gap-3 text-xs leading-5 text-white/50">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => {
                setAgreed(event.target.checked);
                setMessage("");
              }}
              className="mt-1 h-4 w-4 rounded border-white/20 bg-white/8 accent-[#7c3cff]"
            />
            <span>
              我已阅读并同意 <a href="#" className="text-white/82 hover:text-white">用户协议</a> 和{" "}
              <a href="#" className="text-white/82 hover:text-white">隐私政策</a>
            </span>
          </label>

          {message ? <p className="mt-4 rounded-[8px] border border-white/10 bg-white/[.045] px-4 py-3 text-sm text-white/72">{message}</p> : null}

          <button type="submit" className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#39baff,#7d58ff)] text-sm font-bold text-white shadow-[0_18px_48px_rgba(93,88,255,.32)]">
            <ShieldCheck className="h-4 w-4" />
            {mode === "qr" ? "模拟扫码登录" : "立即登录"}
          </button>
        </form>
      </div>
    </div>
  );
}

function maskAccount(value: string) {
  const normalized = value.trim();

  if (/^\d{11}$/.test(normalized)) {
    return `${normalized.slice(0, 3)}****${normalized.slice(7)}`;
  }

  if (normalized.includes("@")) {
    const [name, domain] = normalized.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
  }

  return normalized || "内部工作台用户";
}

export function LoggedInWorkspace({
  identity,
  onLogout,
}: {
  identity: LoginIdentity;
  onLogout: () => void;
}) {
  const tools = [
    { title: "AI 视频生成", desc: "输入脚本或上传图片，快速生成创意短片", icon: Video },
    { title: "AI 图片整理", desc: "换背景、消除、扩图和风格调整", icon: Images },
    { title: "作品长图", desc: "上传图片，整理成一页作品说明", icon: LayoutDashboard },
    { title: "素材空间", desc: "管理参考图、视频片段和生成记录", icon: FolderKanban },
  ];

  const projects = [
    ["雪山氛围短片", "视频草稿", "今天 14:20", "处理中"],
    ["夏日海滩封面", "AI 换背景", "今天 11:08", "已完成"],
    ["美妆套装长图", "长图整理", "昨天 19:36", "已完成"],
  ];

  return (
    <main className="min-h-screen bg-[#05070d] text-white">
      <aside className="fixed bottom-0 left-0 top-0 hidden w-64 border-r border-white/8 bg-[#070a12] px-5 py-6 lg:block">
        <span className="text-lg font-black tracking-tight text-white">内部工作台</span>
        <nav className="mt-10 space-y-1 text-sm">
          {[
            [Home, "工作台", true],
            [Video, "视频创作", false],
            [ImageIcon, "图片工具", false],
            [FolderKanban, "素材空间", false],
            [Sparkles, "创作记录", false],
            [Settings, "设置", false],
          ].map(([Icon, label, active]) => {
            const NavIcon = Icon as typeof Home;
            return (
              <button
                key={label as string}
                type="button"
                className={`flex h-11 w-full items-center gap-3 rounded-[8px] px-3 text-left transition ${
                  active ? "bg-white text-[#07101c]" : "text-white/56 hover:bg-white/[.06] hover:text-white"
                }`}
              >
                <NavIcon className="h-4 w-4" />
                {label as string}
              </button>
            );
          })}
        </nav>
        <div className="absolute bottom-5 left-5 right-5 rounded-[8px] border border-white/10 bg-white/[.045] p-4">
          <p className="text-sm font-semibold">个人空间</p>
          <p className="mt-2 text-xs leading-5 text-white/48">保存你的参考、草稿和生成记录</p>
        </div>
      </aside>

      <section className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/8 bg-[#05070d]/88 px-5 backdrop-blur md:px-8">
          <div>
            <p className="text-xs text-white/42">内部工作台</p>
            <h1 className="text-lg font-bold">商品视觉工作区</h1>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[.045] text-white/62">
              <Bell className="h-4 w-4" />
            </button>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{maskAccount(identity.label)}</p>
              <p className="text-xs text-white/42">{identity.method === "phone" ? "手机号登录" : identity.method === "password" ? "账号密码登录" : "扫码登录"}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/[.045] px-4 text-sm text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              退出
            </button>
          </div>
        </header>

        <div className="px-5 py-6 md:px-8 md:py-8">
          <section className="overflow-hidden rounded-[8px] border border-white/10 bg-[radial-gradient(circle_at_20%_0%,rgba(57,186,255,.20),transparent_32%),radial-gradient(circle_at_82%_20%,rgba(125,88,255,.22),transparent_36%),linear-gradient(135deg,#0b1425,#080b15)] p-6 md:p-8">
            <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/8 px-3 py-1 text-xs text-white/62">
                  <Sparkles className="h-3.5 w-3.5" />
                  欢迎回来，{maskAccount(identity.label)}
                </p>
                <h2 className="mt-5 text-balance text-3xl font-bold leading-tight md:text-5xl">今天想创作什么？</h2>
                <p className="mt-4 max-w-2xl text-sm leading-7 text-white/58 md:text-base">
                  上传真实产品资料并选择目标平台，内部工作台会帮你规划主图、详情页、场景图和商品短视频。
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <button className="inline-flex h-11 items-center gap-2 rounded-full bg-[linear-gradient(90deg,#39baff,#7d58ff)] px-6 text-sm font-bold text-white">
                    <Rocket className="h-4 w-4" />
                    开始创作
                  </button>
                  <button className="inline-flex h-11 items-center gap-2 rounded-full border border-white/12 bg-white/[.045] px-6 text-sm font-semibold text-white/74">
                    <UploadCloud className="h-4 w-4" />
                    上传素材
                  </button>
                </div>
              </div>
              <div className="rounded-[8px] border border-white/10 bg-black/20 p-5">
                <p className="text-sm font-semibold">今日状态</p>
                <div className="mt-5 space-y-4">
                  {[["视频草稿", "1 个"], ["图片版本", "3 个"], ["待整理", "2 个"]].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between border-b border-white/8 pb-3 last:border-b-0 last:pb-0">
                      <span className="text-sm text-white/52">{label}</span>
                      <span className="font-bold">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {tools.map((tool) => (
              <article key={tool.title} className="rounded-[8px] border border-white/10 bg-white/[.035] p-5 transition hover:bg-white/[.06]">
                <div className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-white/8">
                  <tool.icon className="h-5 w-5 text-[#9edcff]" />
                </div>
                <h3 className="mt-5 font-bold">{tool.title}</h3>
                <p className="mt-2 min-h-10 text-sm leading-5 text-white/48">{tool.desc}</p>
                <button className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-white/72">
                  进入工具 <ChevronRight className="h-4 w-4" />
                </button>
              </article>
            ))}
          </section>

          <section className="mt-6 grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
            <div className="rounded-[8px] border border-white/10 bg-white/[.035]">
              <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
                <h2 className="font-bold">最近项目</h2>
                <button className="text-sm text-white/48 hover:text-white">查看全部</button>
              </div>
              <div className="divide-y divide-white/8">
                {projects.map(([name, type, time, status]) => (
                  <div key={name} className="grid grid-cols-[1fr_auto] gap-4 px-5 py-4 md:grid-cols-[1fr_120px_120px_90px]">
                    <p className="font-semibold">{name}</p>
                    <p className="text-sm text-white/48">{type}</p>
                    <p className="hidden text-sm text-white/48 md:block">{time}</p>
                    <span className={`justify-self-start rounded-full px-3 py-1 text-xs ${status === "已完成" ? "bg-emerald-400/12 text-emerald-200" : "bg-sky-400/12 text-sky-200"}`}>
                      {status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[8px] border border-white/10 bg-white/[.035] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-bold">创作动态</h2>
                <Clock className="h-4 w-4 text-white/36" />
              </div>
              <div className="mt-5 space-y-4">
                {["已同步 5 个首页轮播视频素材。", "第二板块视频已接入本地真实资源。", "工作区同步能力已启用。"].map((item) => (
                  <div key={item} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-[#39baff]" />
                    <p className="text-sm leading-6 text-white/58">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

export function LoggedInDashboard() {
  const navPrimary = [
    { label: "首页", icon: Home, active: true },
    { label: "创作草稿", icon: Wand2 },
    { label: "图片整理", icon: LayoutDashboard, chevron: true },
    { label: "人像参。", icon: Sparkles, chevron: true },
    { label: "视频笔记", icon: Video, chevron: true },
    { label: "无限画布", icon: Images, chevron: true },
    { label: "模板中心", icon: FolderKanban },
  ];

  const navSecondary = [
    { label: "我的素材", icon: FolderKanban },
    { label: "账户设置", icon: Settings },
    { label: "分享工作。", icon: Rocket },
    { label: "本地配置", icon: Settings },
  ];

  const featureCards = [
    {
      title: "灵感整理",
      desc: "把想法拆成可继续的草。",
      image: "dashboard-first-head.svg",
      small: true,
    },
    {
      title: "视频笔记",
      desc: "保存片段、参考和分镜",
      image: "dashboard-advertisement.png",
      featured: true,
    },
    {
      title: "封面草图",
      desc: "快速试几个画面方向",
      image: "6page-demo-img-2-db9ec256.jpg",
    },
    {
      title: "图层分层导出psd",
      desc: "把图片拆开，方便改细节",
      image: "6page-demo-img-6-3be373a6.jpg",
    },
    {
      title: "文字编辑",
      desc: "智能编辑图片中的文字内容",
      image: "6page-demo-img-9-4f239f77.jpg",
    },
  ];

  const cases = [
    { title: "MAVIC 3", src: "example-1.png" },
    { title: "520L 大容。", src: "example-2.png" },
    { title: "DELL XPS 15", src: "6page-demo-img-1-f9c956c2.jpg" },
    { title: "GNC 健安。", src: "6page-demo-img-8-2347ff73.jpg" },
    { title: "XIAOMI Watch 5", src: "6page-demo-img-10-b8b46f52.jpg" },
  ];

  const renderNav = (items: typeof navPrimary) =>
    items.map((item) => {
      const Icon = item.icon;
      return (
        <button
          key={item.label}
          type="button"
          className={`relative flex h-11 w-full items-center gap-3 rounded-[8px] px-4 text-sm transition ${
            item.active
              ? "bg-[#e5e9f4] font-semibold text-[#151a28] shadow-[0_10px_28px_rgba(88,107,148,.12)]"
              : "text-[#687284] hover:bg-[#edf3fb] hover:text-[#151a28]"
          }`}
        >
          <Icon className="h-5 w-5" />
          <span>{item.label}</span>
          {item.chevron ? <ChevronRight className="ml-auto h-4 w-4 text-[#8d96a5]" /> : null}
        </button>
      );
    });

  return (
    <main className="min-h-screen bg-[#f7fbff] text-[#121826]">
      <aside className="fixed bottom-0 left-0 top-0 hidden w-60 border-r border-[#dfe8f3] bg-[linear-gradient(256deg,#f1f8ff,#eff7ff_61%)] px-3 py-6 xl:block">
        <div className="flex items-center gap-2 px-6">
          <img src={asset("qyh-icon-ae8e4e43.svg")} alt="" className="h-9 w-9" />
          <span className="text-lg font-black tracking-tight text-[#151a28]">个人ai工作</span>
        </div>

        <nav className="mt-7 space-y-1 border-b border-[#dbe6f2] pb-5">{renderNav(navPrimary)}</nav>
        <nav className="mt-5 space-y-1 border-b border-[#dbe6f2] pb-5">{renderNav(navSecondary)}</nav>
        <nav className="absolute bottom-8 left-3 right-3 space-y-1">
          {renderNav([
            { label: "消息中心", icon: Bell },
            { label: "更多工具", icon: LayoutDashboard },
          ])}
        </nav>
      </aside>

      <section className="xl:pl-60">
        <div className="mx-auto max-w-[1484px] px-5 pb-16 pt-8 md:px-10">
          <section className="relative mx-auto max-w-[980px] text-center">
            <h1 className="text-4xl font-black tracking-tight md:text-5xl">
              <span className="bg-[linear-gradient(90deg,#60a3ff,#8b6dff)] bg-clip-text text-transparent">个人ai工作</span> · 我的创作空间
            </h1>
            <p className="mt-5 text-base text-[#111827]">把参考图、视频想法、提示词和生成结果放在一起，像整理自己的书桌一样整理创作</p>

            <div className="mt-16 overflow-hidden rounded-[18px] bg-white shadow-[0_22px_70px_rgba(103,119,154,.15)]">
              <div className="grid h-[58px] grid-cols-3 bg-[#f1f1f1] text-lg font-bold text-[#666d7a]">
                <button className="rounded-tl-[18px] bg-white text-[#151a28]">视频</button>
                <button>主图</button>
                <button>详情页</button>
              </div>
              <div className="p-5">
                <div className="flex min-h-[104px] gap-5 rounded-[16px] border border-[#edf1f7] bg-white p-4 text-left">
                  <button className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-[14px] bg-[#f3f4f6]">
                    <ImageIcon className="h-7 w-7 text-[#aab3c0]" />
                  </button>
                  <p className="pt-2 text-sm leading-7 text-[#9aa3af]">
                    @参考内容，自由组合图片、文字、音频和视频片段，写下你想继续发展的灵感方向。
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {["视频", "qyh-dance-fast", "智能参。", "16:9 · 720p · 5s", "@"].map((item) => (
                    <button key={item} className="h-8 rounded-[8px] border border-[#b7d7ee] bg-white px-4 text-sm text-[#384354]">
                      {item}
                    </button>
                  ))}
                  <span className="ml-auto text-sm text-[#9aa3af]">175/?</span>
                  <button className="h-8 rounded-[8px] bg-[linear-gradient(90deg,#39baff,#7d58ff)] px-6 text-sm font-bold text-white shadow-[0_8px_20px_rgba(125,88,255,.28)]">
                    开始生成
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="mt-20 flex gap-4 overflow-hidden">
            {featureCards.map((card, index) => (
              <article key={card.title} className={`relative h-[190px] shrink-0 rounded-[12px] bg-white p-5 shadow-[0_14px_42px_rgba(98,112,142,.12)] ${card.featured ? "w-[280px]" : "w-[270px]"}`}>
                {card.featured ? (
                  <>
                    <img src={asset("dashboard-advertisement.png")} alt="" className="absolute inset-0 h-full w-full rounded-[12px] object-cover" />
                    <img src={asset("dashboard-advertisement-top.png")} alt="" className="absolute right-3 top-3 h-7 w-auto" />
                    <p className="absolute bottom-5 left-5 rounded-full bg-[#4d69ff] px-4 py-1 text-sm font-bold text-white">打开</p>
                  </>
                ) : (
                  <>
                    <div className="absolute right-4 top-4 h-20 w-20 overflow-hidden rounded-[10px] bg-[#f4f7fb]">
                      <img src={asset(card.image)} alt="" className="h-full w-full object-cover" />
                    </div>
                    {index === 0 ? <img src={asset("dashboard-first-arrow.svg")} alt="" className="absolute left-20 top-8 h-14 w-14" /> : null}
                    <h3 className="mt-24 font-semibold">{card.title}</h3>
                    <p className="mt-2 text-sm text-[#7c8798]">{card.desc}</p>
                  </>
                )}
              </article>
            ))}
          </section>

          <section className="mt-9">
            <h2 className="text-xl font-bold">生成案例</h2>
            <div className="mt-4 flex gap-4 text-sm">
              {["灵感", "封面", "场景", "人物", "产品", "长图"].map((tab, index) => (
                <button key={tab} className={`h-9 rounded-[8px] px-5 ${index === 0 ? "bg-[#eef2f7] font-semibold text-[#151a28]" : "text-[#687284]"}`}>
                  {tab}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              {cases.map((item) => (
                <article key={item.title} className="overflow-hidden rounded-[14px] bg-white shadow-[0_16px_40px_rgba(97,111,140,.12)]">
                  <img src={asset(item.src)} alt={item.title} className="h-[330px] w-full object-cover object-top" />
                </article>
              ))}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}

function VideoFeature() {
  const factSources = [
    [asset("secondpage-demo-video-icon-1-1-3ccc64c4.jpg"), "产品实拍", "外观、颜色与包装文字"],
    [asset("secondpage-demo-video-icon-1-2-2eb7b30d.png"), "结构与配件", "组合关系与真实细节"],
    [asset("secondpage-demo-video-icon-1-3-bd31ddae.jpg"), "场景与品牌", "目标平台与视觉规则"],
  ];

  return (
    <section id="video" className="bg-[#f3f5f1] px-5 py-20 text-[#151914] dark:bg-[#111410] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto grid max-w-[1440px] gap-10 lg:grid-cols-[minmax(0,.82fr)_minmax(0,1.18fr)] lg:items-stretch lg:gap-16">
        <div className="flex flex-col">
          <SectionTitle
            title={
              <>
                <span className="inline-block whitespace-nowrap">先确认真实产品，</span>
                <br />
                再开始生成
              </>
            }
          >
            上传的产品图片和明确填写的资料，是整套视觉唯一的事实来源。所有不确定信息都会先标记，避免 AI 虚构参数与配件。
          </SectionTitle>
          <div className="mt-10 border-t border-[#151914]/14 dark:border-white/14 lg:mt-auto">
            {factSources.map(([src, title, description]) => (
              <article key={title} className="qyh-reveal grid grid-cols-[72px_1fr] items-center gap-5 border-b border-[#151914]/12 py-5 dark:border-white/12">
                <img src={src} alt="" loading="lazy" decoding="async" className="h-[72px] w-[72px] rounded-[14px] bg-white object-cover dark:bg-white/8" />
                <div>
                  <h3 className="font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-[#697166] dark:text-[#9fa99b]">{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className="qyh-reveal relative min-h-[420px] overflow-hidden rounded-[16px] bg-[#171b17] shadow-[0_24px_64px_rgba(18,22,18,.14)] dark:bg-[#080a08] dark:shadow-[0_24px_64px_rgba(0,0,0,.32)] md:min-h-[560px]">
          <video className="absolute inset-0 h-full w-full object-cover" src={asset("secondpage-demo-vide-1.mp4")} autoPlay muted loop playsInline />
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_48%,rgba(7,10,7,.38))] ring-1 ring-inset ring-white/10" />
        </div>
      </div>
    </section>
  );
}

function CreativeGrid({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const cellClasses = [
    "md:col-span-7 md:row-span-2 bg-[#171b17] text-white",
    "md:col-span-5 bg-[#c7f64a] text-[#151914]",
    "md:col-span-5 bg-[#e4e8e2] text-[#151914] dark:bg-[#20241f] dark:text-[#f1f4ef]",
    "md:col-span-12 bg-[#cdd3cc] text-[#151914] dark:bg-[#1b1f1a] dark:text-[#f1f4ef]",
  ];

  return (
    <section id="capabilities" className="bg-[#eef1ed] px-5 py-20 text-[#151914] dark:bg-[#0e110e] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto max-w-[1440px]">
        <div className="flex flex-col items-start justify-between gap-7 lg:flex-row lg:items-end">
          <SectionTitle eyebrow="核心能力" title="让一整套商品图共用同一套事实" />
          <button type="button" onClick={onOpenWorkspace} className="qyh-reveal inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full border border-[#151914]/15 px-5 text-sm font-semibold transition-colors hover:border-[#151914]/30 hover:bg-white/60 dark:border-white/15 dark:hover:border-white/30 dark:hover:bg-white/6">
            开始创作
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
        <div className="mt-12 grid auto-rows-[minmax(220px,auto)] gap-4 md:grid-cols-12">
          {featureCards.map((card, index) => {
            const Icon = featureIcon[card.icon];
            return (
              <article key={card.title} className={`qyh-reveal qyh-editorial-cell relative min-h-[230px] overflow-hidden rounded-[16px] p-6 md:p-8 ${cellClasses[index]}`}>
                {index === 0 ? <img src="/images/ai-workbench-hero-studio.jpg" alt="商品视觉场景规划效果" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover opacity-58" /> : null}
                {index === 0 ? <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,16,13,.08),rgba(13,16,13,.88))]" /> : null}
                {index === 3 ? <img src={asset("6page-demo-img-2-db9ec256.jpg")} alt="多语言商品视觉示例" loading="lazy" decoding="async" className="absolute inset-y-0 right-0 hidden h-full w-[46%] object-cover object-top opacity-78 md:block" /> : null}
                {index === 3 ? <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(205,211,204,1)_0%,rgba(205,211,204,.92)_48%,rgba(205,211,204,.08)_82%)] md:block dark:bg-[linear-gradient(90deg,rgba(27,31,26,1)_0%,rgba(27,31,26,.94)_48%,rgba(27,31,26,.12)_82%)]" /> : null}
                <div className="relative z-10 flex h-full max-w-sm flex-col">
                  <span className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${index === 0 ? "bg-white/14 text-white" : index === 1 ? "bg-[#151914] text-[#c7f64a]" : "bg-[#151914]/8 text-current dark:bg-white/10"}`}>
                    <Icon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <div className="mt-auto pt-12">
                    <h3 className="text-2xl font-semibold tracking-[-0.035em]">{card.title}</h3>
                    <p className={`mt-3 text-sm leading-6 ${index === 0 ? "text-white/72" : "opacity-70"}`}>{card.eyebrow}，{card.description}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ToolsSection({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const tools = ["白底精修", "自动抠图", "自然阴影", "透视修正", "AI 换背景", "局部改色", "删除物体", "修改文字", "扩展画面", "清晰放大"];
  const toolImages = [
    [asset("forthpage-demo-img-1-2-51630850.jpg"), "保留产品主体并替换背景"],
    [asset("forthpage-demo-img-1-3-e0b8c4a1.jpg"), "白底商品精修"],
    [asset("forthpage-demo-img-1-4-e2597ff9.jpg"), "商品图片多比例扩展"],
  ];

  return (
    <section id="tools" className="bg-[#f3f5f1] px-5 py-20 text-[#151914] dark:bg-[#111410] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto max-w-[1440px]">
        <SectionTitle title="生成之后，还能继续精修">
          锁定产品主体，只修改背景、颜色、文字或指定区域，也可以输出白底主图与不同平台比例。
        </SectionTitle>
        <div className="mt-12 grid gap-4 md:grid-cols-12 md:grid-rows-[280px_280px]">
          {toolImages.map(([src, alt], index) => (
            <figure key={src} className={`qyh-reveal qyh-editorial-media relative h-[300px] overflow-hidden rounded-[16px] md:h-full ${index === 0 ? "md:col-span-8 md:row-span-2" : "md:col-span-4"}`}>
              <img src={src} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </figure>
          ))}
        </div>
        <div className="qyh-reveal mt-8 flex flex-col gap-5 border-t border-[#151914]/12 pt-6 dark:border-white/12 lg:flex-row lg:items-center lg:justify-between">
          <div className="qyh-tool-scroll flex gap-2 overflow-x-auto pb-2">
            {tools.map((tool) => (
              <span key={tool} className="shrink-0 rounded-full border border-[#151914]/12 bg-white/45 px-4 py-2 text-sm text-[#4f574d] dark:border-white/12 dark:bg-white/5 dark:text-[#b8c0b4]">
                {tool}
              </span>
            ))}
          </div>
          <button type="button" onClick={onOpenWorkspace} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#151914] px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#293026] dark:bg-[#c7f64a] dark:text-[#151914] dark:hover:bg-[#d2ff5a]">
            开始创作
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </section>
  );
}

function ProductSection({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  const products = ["5page-demo-img-1-f25f25e8.png", "5page-demo-img-2-4c622e4e.png", "5page-demo-img-3-271dee8e.png", "5page-demo-img-4-e0fa1f37.png", "5page-demo-img-5-62554f6c.png"];
  const gallery = [
    { label: "主视觉", imageClass: "object-top" },
    { label: "功能卖点", imageClass: "object-[center_48%]" },
    { label: "工艺细节", imageClass: "object-bottom" },
  ];

  return (
    <section id="product" className="overflow-hidden bg-[#eef1ed] px-5 py-20 text-[#151914] dark:bg-[#0e110e] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto max-w-[1440px]">
        <div className="qyh-reveal max-w-4xl">
          <h2 className="text-balance text-4xl font-semibold leading-[1.04] tracking-[-0.05em] md:text-6xl">一件产品，生成统一的整套视觉</h2>
          <p className="mt-6 max-w-2xl text-base leading-7 text-[#596157] dark:text-[#aeb7aa] md:text-lg">主视觉、核心卖点、细节、场景、材质与尺寸各有不同构图，同时继承同一套产品事实与品牌规则。</p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          {gallery.map((item, index) => (
            <figure key={item.label} className={`qyh-reveal ${index === 1 ? "sm:mt-14" : "sm:mb-14"}`}>
              <div className="qyh-editorial-media overflow-hidden rounded-[16px] bg-white dark:bg-[#1b1f1a]">
                <img
                  src={asset("example-1.png")}
                  alt={`统一商品视觉${item.label}`}
                  loading="lazy"
                  decoding="async"
                  className={`aspect-[3/4] h-full w-full object-cover ${item.imageClass}`}
                />
              </div>
              <figcaption className="mt-3 text-sm font-semibold text-[#596157] dark:text-[#aeb7aa]">{item.label}</figcaption>
            </figure>
          ))}
        </div>
        <div className="qyh-reveal mt-10 flex flex-col gap-6 border-t border-[#151914]/12 pt-6 sm:flex-row sm:items-center sm:justify-between dark:border-white/12">
          <div className="flex flex-wrap gap-2">
            {products.map((name) => <img key={name} src={asset(name)} alt="" loading="lazy" decoding="async" className="h-14 w-14 rounded-[16px] border border-[#151914]/10 bg-white object-contain p-1.5 dark:border-white/10 dark:bg-white/6" />)}
          </div>
          <button type="button" onClick={onOpenWorkspace} className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#151914]/15 px-5 text-sm font-semibold transition-colors hover:border-[#151914]/30 hover:bg-white/60 dark:border-white/15 dark:hover:border-white/30 dark:hover:bg-white/6">
            开始创作
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </section>
  );
}

function CommerceSection() {
  const gallery = Array.from({ length: 10 }, (_, index) => asset(`6page-demo-img-${index + 1}-${["f9c956c2", "db9ec256", "8e6c3654", "514548ed", "3b8a4e23", "3be373a6", "04673e38", "2347ff73", "4f239f77", "b8b46f52"][index]}.jpg`));
  const selectedCases = [gallery[4], gallery[1], gallery[2], gallery[3], gallery[5]];
  const caseClasses = [
    "md:col-span-7 md:row-span-2",
    "md:col-span-5",
    "md:col-span-5",
    "md:col-span-4",
    "md:col-span-8",
  ];

  return (
    <section id="cases" className="overflow-hidden bg-[#f3f5f1] px-5 py-20 text-[#151914] dark:bg-[#111410] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto max-w-[1440px]">
        <SectionTitle eyebrow="生成案例" title="适配不同品类，也适配不同市场">
        家居、服装、美妆、电子、宠物与户外用品，都可以按目标平台和市场生成对应视觉。
        </SectionTitle>
        <div className="mt-12 grid gap-4 md:grid-cols-12 md:grid-rows-[290px_290px_320px]">
          {selectedCases.map((src, index) => (
            <figure key={src} className={`qyh-reveal qyh-editorial-media relative h-[340px] overflow-hidden rounded-[16px] bg-[#dfe3dd] dark:bg-[#1b1f1a] md:h-full ${caseClasses[index]}`}>
              <img src={src} alt={`跨品类商品视觉案例 ${index + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover object-top" />
            </figure>
          ))}
        </div>
        <div className="qyh-reveal mt-10 grid border-y border-[#151914]/12 sm:grid-cols-2 lg:grid-cols-5 dark:border-white/12">
          {["Amazon", "TikTok Shop", "Mercado Libre", "Shopify", "国内电商"].map((platform) => (
            <p key={platform} className="border-b border-[#151914]/12 py-4 text-sm font-semibold tracking-[-0.015em] last:border-b-0 sm:px-5 sm:even:border-l lg:border-b-0 lg:border-l lg:first:border-l-0 dark:border-white/12">
              {platform}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeedbackSection() {
  return (
    <section className="bg-[#e4e8e2] px-5 py-20 text-[#151914] dark:bg-[#151914] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto grid max-w-[1440px] gap-14 lg:grid-cols-[.76fr_1.24fr] lg:gap-24">
        <div className="qyh-reveal lg:sticky lg:top-28 lg:self-start">
          <h2 className="max-w-xl text-balance text-4xl font-semibold leading-[1.04] tracking-[-0.05em] md:text-6xl">可控，比随机漂亮更重要</h2>
          <p className="mt-6 max-w-lg text-base leading-7 text-[#596157] dark:text-[#aeb7aa]">每一步都围绕产品保真、套图一致性、平台规范与后续可修改性展开。</p>
          <div className="mt-10 h-1 w-20 rounded-full bg-[#97bb35] dark:bg-[#c7f64a]" />
        </div>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {feedback.map((item) => (
            <article key={item.title} className="qyh-reveal border-t border-[#151914]/16 py-7 dark:border-white/14">
              <div className="flex items-start gap-4">
                <img src={item.icon} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-[14px] bg-[#c7f64a] object-contain p-1" />
                <div>
                  <h3 className="text-lg font-semibold tracking-[-0.025em]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#596157] dark:text-[#aeb7aa]">{item.description}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function WorkflowSection() {
  const steps = [
    ["上传产品", "正面、背面、细节、包装和配件图"],
    ["确认事实", "核对颜色、材质、结构与不确定信息"],
    ["规划套图", "选择平台、市场、语言与图片数量"],
    ["逐张生成", "继承产品事实与统一品牌视觉"],
    ["修改导出", "局部调整并按平台批量导出"],
  ];

  return (
    <section id="workflow" className="bg-[#eef1ed] px-5 py-20 text-[#151914] dark:bg-[#0e110e] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="mx-auto max-w-[1440px]">
        <SectionTitle title="从真实产品到完整商品套图">
          先确认、再规划、后生成。用户可以在每一步审核内容，避免直接批量产出不可控的图片。
        </SectionTitle>
        <div className="qyh-tool-scroll mt-12 flex snap-x snap-mandatory overflow-x-auto border-y border-[#151914]/14 md:grid md:grid-cols-5 dark:border-white/14">
          {steps.map(([title, description], index) => (
            <article key={title} className="qyh-reveal relative flex min-h-52 min-w-[260px] snap-start flex-col border-r border-[#151914]/14 px-5 py-6 last:border-r-0 md:min-w-0 md:first:pl-0 dark:border-white/14">
              {index < steps.length - 1 ? <ArrowRight className="absolute right-5 top-6 h-4 w-4 text-[#899184] dark:text-[#6f786b]" strokeWidth={1.6} aria-hidden="true" /> : null}
              <h3 className="pr-8 text-xl font-semibold tracking-[-0.03em]">{title}</h3>
              <p className="mt-auto pt-10 text-sm leading-6 text-[#636b60] dark:text-[#a7b0a3]">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function CtaSection({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  return (
    <section className="bg-[#f3f5f1] px-5 py-20 text-[#151914] dark:bg-[#111410] dark:text-[#f1f4ef] md:px-8 md:py-28 xl:px-12">
      <div className="qyh-reveal relative mx-auto min-h-[460px] max-w-[1440px] overflow-hidden rounded-[16px] bg-[#151914] px-6 py-20 text-white md:flex md:items-end md:px-12 md:py-12">
        <video className="absolute inset-0 h-full w-full object-cover opacity-60" src={asset("11page-demo-video-1-59dc1289.mp4")} autoPlay muted loop playsInline />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(12,15,12,.9),rgba(12,15,12,.2)_65%,rgba(12,15,12,.05))]" />
        <div className="relative max-w-2xl">
          <h2 className="text-balance text-4xl font-semibold leading-[1.04] tracking-[-0.05em] md:text-6xl">从一张产品图，开始整套视觉</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/68 md:text-lg">创建商品项目，先让 AI 整理产品事实与套图规划。</p>
          <button type="button" onClick={onOpenWorkspace} className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-[#c7f64a] px-6 text-sm font-semibold text-[#151914] transition hover:-translate-y-0.5 hover:bg-[#d2ff5a]">
            开始创作
            <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const footerGroups = [
    { title: "产品", links: [["商品套图", "#product"], ["白底精修", "#tools"], ["局部改图", "#tools"], ["生成案例", "#cases"]] },
    { title: "工作台", links: [["产品事实", "#video"], ["核心能力", "#capabilities"], ["工作流程", "#workflow"]] },
    { title: "支持", links: [["平台规格", "#cases"], ["隐私安全", "#video"], ["商用视觉", "#cases"]] },
  ] satisfies Array<{ title: string; links: Array<[string, string]> }>;

  return (
    <footer className="bg-[#eef1ed] px-5 py-14 text-[#151914] dark:bg-[#0e110e] dark:text-[#f1f4ef] md:px-8 xl:px-12">
      <div className="qyh-reveal mx-auto grid max-w-[1440px] gap-12 md:grid-cols-[1.3fr_2fr]">
        <div>
          <div className="flex items-center gap-2">
            <StudioBrandMark className="h-9 w-9" />
            <span className="text-lg font-semibold tracking-[-0.03em]">内部工作台</span>
          </div>
          <p className="mt-6 max-w-sm text-sm leading-6 text-[#636b60] dark:text-[#a7b0a3]">为电商美工、跨境卖家与设计团队生成可控、统一、可继续修改的商品套图。</p>
        </div>
        <div className="grid gap-8 sm:grid-cols-3">
          {footerGroups.map((group) => (
            <nav key={group.title}>
              <h3 className="text-sm font-semibold">{group.title}</h3>
              <div className="mt-4 space-y-2.5 text-sm text-[#636b60] dark:text-[#a7b0a3]">
                {group.links.map(([label, href]) => <a key={label} href={href} className="block w-fit transition-colors hover:text-[#151914] dark:hover:text-white">{label}</a>)}
              </div>
            </nav>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-12 flex max-w-[1440px] flex-col gap-2 border-t border-[#151914]/12 pt-6 text-xs text-[#767e73] sm:flex-row sm:items-center sm:justify-between dark:border-white/12 dark:text-[#879083]">
        <p>内部工作台 © 2026</p>
        <p>Product facts first</p>
      </div>
    </footer>
  );
}

type QingyehuiHomeProps = {
  initialWorkspace?: "home" | "dashboard" | "chat" | string;
};

export function QingyehuiHome({ initialWorkspace = "home" }: QingyehuiHomeProps) {
  useQyhMotion();
  useSystemDarkMode();
  const [workspace, setWorkspace] = useState<"home" | "dashboard" | "chat" | "market">(
    initialWorkspace === "dashboard" || initialWorkspace === "chat" ? initialWorkspace : "home",
  );
  const identity: LoginIdentity = { method: "qr", label: "内部工作台用户" };
  const openHome = useCallback(() => setWorkspace("home"), []);
  const openDashboard = useCallback(() => {
    setWorkspace("dashboard");
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
  }, []);
  const openChat = useCallback(() => setWorkspace("chat"), []);
  const openMarket = useCallback(() => setWorkspace("market"), []);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("newChat")) return;

    const timeoutId = window.setTimeout(openChat, 0);
    return () => window.clearTimeout(timeoutId);
  }, [openChat]);

  if (workspace === "dashboard") {
    return (
      <QingyehuiDashboard
        identity={identity}
        onLogout={openHome}
        onOpenChat={openChat}
      />
    );
  }

  if (workspace === "chat") {
    return <AIChatWorkspace onBack={openHome} onCreateClick={openDashboard} />;
  }

  if (workspace === "market") {
    return <MarketAnalysisPanel onBack={openHome} />;
  }

  return (
    <main className="qyh-home-shell qyh-editorial-shell qyh-motion-root min-h-[100dvh] bg-[#f3f5f1] font-sans dark:bg-[#111410]">
      <Hero onCreateClick={openDashboard} onHeaderAiChatClick={openChat} onOpenMarket={openMarket} />
      <VideoFeature />
      <CreativeGrid onOpenWorkspace={openDashboard} />
      <ToolsSection onOpenWorkspace={openDashboard} />
      <ProductSection onOpenWorkspace={openDashboard} />
      <CommerceSection />
      <FeedbackSection />
      <WorkflowSection />
      <CtaSection onOpenWorkspace={openDashboard} />
      <Footer />
    </main>
  );
}
