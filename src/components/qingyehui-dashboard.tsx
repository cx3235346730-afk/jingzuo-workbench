"use client";

/* eslint-disable @next/next/no-img-element */
import dynamic from "next/dynamic";
import { createClientId } from "@/lib/client-id";
import { VideoModelPicker } from "./video-model-picker";
import { GeneratedVideo } from "./generated-video";
import { StudioBrandMark } from "./studio-brand-mark";
import { useStudioLaunchDraft, type StudioLaunchDraft } from "./use-studio-launch-draft";
import { defaultVideoDraftSettings, videoDraftSettingOptions, videoModelOptions, type VideoDraftSettings } from "@/lib/video/composer-settings";
import { adaptVideoModelSettings, getVideoModelSettingOptions } from "@/lib/video/model-catalog";
import {
  Archive,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Files,
  FolderKanban,
  Home,
  ImageIcon,
  LayoutDashboard,
  LoaderCircle,
  Maximize2,
  Menu,
  MoreHorizontal,
  Palette,
  Plus,
  RefreshCcw,
  Settings,
  Sparkles,
  Video,
  Wand2,
  X,
} from "lucide-react";
import type { ChangeEvent, ReactNode, RefObject } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatVisualWorkbenchAnalysis,
  normalizeVisualWorkbenchAnalysis,
  VISUAL_WORKBENCH_PROMPT_PROFILE,
  type VisualWorkbenchAnalysis,
} from "@/lib/image/visual-workbench";
import { videoSpanishLanguageConstraint, videoSpanishLanguageLabel } from "@/lib/video/language";
import { buildDirectVideoDownloadTargets, cleanVideoOutputTitle, inferVideoProductName } from "@/lib/video/batch";
import { fetchDownloadBlob, getResponseDownloadFilename, saveBlobAsDownload } from "@/lib/video/browser-download";
import {
  appendVideoGenerationBatch,
  collapseVideoGenerationBatches,
  getVideoDraftBatchPageIndex,
  type VideoGenerationBatch,
} from "@/lib/video/generation-batches";
import {
  buildVideoDraftDifferenceConstraint,
  getVideoDraftPage,
  parseVideoDraftVersions,
  setVideoDraftPageSelection,
  videoDraftPageSize,
} from "@/lib/video/drafts";
import { reconcileVideoPollingUpdates, type VideoPollingUpdate } from "@/lib/video/polling";
import { getPublicVideoErrorMessage } from "@/lib/video/public-error";
import {
  buildReplicateDraftDifferenceConstraint,
  buildReplicateDurationConstraint,
  formatReplicateDuration,
  formatReplicateFileSize,
  getReplicateVideoFrameTimes,
  getReplicateVideoValidationError,
  maxReplicateProductImages,
  replicateVideoFrameCount,
} from "@/lib/video/replicate";
import { findClosestVideoTimelineFrame, getCachedVideoTimelinePreview, type VideoTimelinePreview } from "@/lib/video/timeline-preview";
import { resolveIndependentVideoWindowSession } from "@/lib/video/window-session";
import { EcommerceMainImageGenerator } from "./ecommerce-main-image-generator";
import { ProductRetouch } from "./product-retouch";
import { WorkflowStudio } from "./workflow-studio";
import { useSystemDarkMode } from "./use-system-color-scheme";
import { useQyhMotion } from "./use-qyh-motion";
import { useTaskTabAttention } from "./use-task-tab-attention";
import { WorkspaceStatus } from "./workspace-status";

const CanvasProjectLibrary = dynamic(
  () => import("./canvas-project-library").then((module) => module.CanvasProjectLibrary),
  {
    ssr: false,
    loading: () => <div className="min-h-[640px] rounded-[8px] border border-black/10 bg-white/60" />,
  },
);

type LoginIdentity = {
  method: "phone" | "password" | "qr";
  label: string;
};

type PageKey =
  | "home"
  | "create"
  | "imageTools"
  | "modelTools"
  | "videoTools"
  | "templates"
  | "assets"
  | "settings"
  | "invite"
  | "membership"
  | "messages"
  | "more";

type CaseItem = {
  id: number | string;
  draftId?: string;
  title: string;
  category: string;
  source: string;
  prompt: string;
  videoUrl?: string;
  error?: string;
  status?: "completed" | "submitted" | "failed" | "cancelled";
  createdAt?: number;
  mode?: string;
  model?: string;
  duration?: string;
  ratio?: string;
  quality?: string;
  attempts?: number;
  lastSubmittedAt?: number;
  libtvProjectUrl?: string;
  libtvProjectName?: string;
  slotIndex?: number;
};

type ModeKey = "视频" | "主图" | "详情页";

const commercePlatformOptions = [
  { value: "amazon", label: "Amazon" },
  { value: "tiktok-shop", label: "TikTok Shop" },
  { value: "temu", label: "Temu" },
  { value: "shopee", label: "Shopee" },
  { value: "lazada", label: "Lazada" },
  { value: "mercado-libre", label: "Mercado Libre" },
  { value: "ebay", label: "eBay" },
  { value: "aliexpress", label: "AliExpress" },
] as const;

type CommercePlatform = (typeof commercePlatformOptions)[number]["value"];

const outputLanguageOptions = [
  { value: "en", label: "英语", nativeLabel: "English", code: "EN" },
  { value: "es", label: "西班牙语", nativeLabel: "Español", code: "ES" },
  { value: "pt-BR", label: "葡萄牙语", nativeLabel: "Português", code: "PT" },
  { value: "fr", label: "法语", nativeLabel: "Français", code: "FR" },
  { value: "de", label: "德语", nativeLabel: "Deutsch", code: "DE" },
  { value: "it", label: "意大利语", nativeLabel: "Italiano", code: "IT" },
  { value: "ja", label: "日语", nativeLabel: "日本語", code: "JA" },
  { value: "ko", label: "韩语", nativeLabel: "한국어", code: "KO" },
  { value: "ar", label: "阿拉伯语", nativeLabel: "العربية", code: "AR" },
  { value: "ru", label: "俄语", nativeLabel: "Русский", code: "RU" },
  { value: "id", label: "印尼语", nativeLabel: "Bahasa Indonesia", code: "ID" },
  { value: "th", label: "泰语", nativeLabel: "ภาษาไทย", code: "TH" },
  { value: "vi", label: "越南语", nativeLabel: "Tiếng Việt", code: "VI" },
  { value: "zh-CN", label: "简体中文", nativeLabel: "简体中文", code: "简" },
  { value: "zh-TW", label: "繁体中文", nativeLabel: "繁體中文", code: "繁" },
] as const;

type OutputLanguage = (typeof outputLanguageOptions)[number]["value"];

function CommercePlatformLogo({ platform, className = "h-4 w-4" }: { platform: CommercePlatform; className?: string }) {
  if (platform === "amazon") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
        <path fill="#ff9900" d="M.045 18.02c.072-.116.187-.124.348-.022 3.636 2.11 7.594 3.166 11.87 3.166 2.852 0 5.668-.533 8.447-1.595l.315-.14c.138-.06.234-.1.293-.13.226-.088.39-.046.525.13.12.174.09.336-.12.48-.256.19-.6.41-1.006.654-1.244.743-2.64 1.316-4.185 1.726a17.617 17.617 0 0 1-10.951-.577 17.88 17.88 0 0 1-5.43-3.35c-.1-.074-.151-.15-.151-.22 0-.047.021-.09.051-.13zm6.565-6.218c0-1.005.247-1.863.743-2.577.495-.71 1.17-1.25 2.04-1.615.796-.335 1.756-.575 2.912-.72.39-.046 1.033-.103 1.92-.174v-.37c0-.93-.105-1.558-.3-1.875-.302-.43-.78-.65-1.44-.65h-.182c-.48.046-.896.196-1.246.46-.35.27-.575.63-.675 1.096-.06.3-.206.465-.435.51l-2.52-.315c-.248-.06-.372-.18-.372-.39 0-.046.007-.09.022-.15.247-1.29.855-2.25 1.82-2.88.976-.616 2.1-.975 3.39-1.05h.54c1.65 0 2.957.434 3.888 1.29.135.15.27.3.405.48.12.165.224.314.283.45.075.134.15.33.195.57.06.254.105.42.135.51.03.104.062.3.076.615.01.313.02.493.02.553v5.28c0 .376.06.72.165 1.036.105.313.21.54.315.674l.51.674c.09.136.136.256.136.36 0 .12-.06.226-.18.314-1.2 1.05-1.86 1.62-1.963 1.71-.165.135-.375.15-.63.045a6.062 6.062 0 0 1-.526-.496l-.31-.347a9.391 9.391 0 0 1-.317-.42l-.3-.435c-.81.886-1.603 1.44-2.4 1.665-.494.15-1.093.227-1.83.227-1.11 0-2.04-.343-2.76-1.034-.72-.69-1.08-1.665-1.08-2.94l-.05-.076zm3.753-.438c0 .566.14 1.02.425 1.364.285.34.675.512 1.155.512.045 0 .106-.007.195-.02.09-.016.134-.023.166-.023.614-.16 1.08-.553 1.424-1.178.165-.28.285-.58.36-.91.09-.32.12-.59.135-.8.015-.195.015-.54.015-1.005v-.54c-.84 0-1.484.06-1.92.18-1.275.36-1.92 1.17-1.92 2.43l-.035-.02zm9.162 7.027c.03-.06.075-.11.132-.17.362-.243.714-.41 1.05-.5a8.094 8.094 0 0 1 1.612-.24c.14-.012.28 0 .41.03.65.06 1.05.168 1.172.33.063.09.099.228.099.39v.15c0 .51-.149 1.11-.424 1.8-.278.69-.664 1.248-1.156 1.68-.073.06-.14.09-.197.09-.03 0-.06 0-.09-.012-.09-.044-.107-.12-.064-.24.54-1.26.806-2.143.806-2.64 0-.15-.03-.27-.087-.344-.145-.166-.55-.257-1.224-.257-.243 0-.533.016-.87.046-.363.045-.7.09-1 .135-.09 0-.148-.014-.18-.044-.03-.03-.036-.047-.02-.077 0-.017.006-.03.02-.063v-.06z" />
      </svg>
    );
  }

  if (platform === "tiktok-shop") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
        <path fill="#fe2c55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
      </svg>
    );
  }

  if (platform === "temu") {
    return (
      <svg viewBox="0.49 1.56 68.38 16.47" className={className} aria-hidden="true" focusable="false">
        <path fill="#fb7701" d="M37.513 1.559c.377 0 .731.182.949.49l4.385 6.587 4.389-6.593c.214-.301.568-.484.945-.484h1.188c.921 0 1.668.747 1.668 1.668v13.136c0 .921-.747 1.668-1.668 1.668-.922 0-1.669-.747-1.669-1.668v-9.4l-3.684 5.188c-.571.805-1.766.805-2.338 0l-3.684-5.188v9.4c0 .921-.747 1.668-1.668 1.668s-1.668-.747-1.668-1.668V3.227c0-.921.747-1.668 1.668-1.668h1.187zm29.688 0c.922 0 1.669.747 1.669 1.669v7.879c0 4.517-2.678 6.924-7.394 6.924-4.666 0-7.295-2.385-7.295-6.81V3.228c0-.922.747-1.669 1.669-1.669.921 0 1.668.747 1.668 1.669v7.902c0 2.671 1.479 4.174 4.008 4.174 2.529 0 4.006-1.457 4.006-4.061V3.228c0-.922.748-1.669 1.669-1.669zm-53.841 0c.921 0 1.668.747 1.668 1.668s-.747 1.668-1.668 1.668H9.427v11.45c0 .921-.747 1.668-1.669 1.668-.921 0-1.668-.747-1.668-1.668V4.895H2.158c-.921 0-1.668-.747-1.668-1.668s.747-1.668 1.668-1.668H13.36zm16.57 0c.921 0 1.668.747 1.668 1.668s-.747 1.668-1.668 1.668h-8.708v3.223h7.615c.922 0 1.669.747 1.669 1.668 0 .922-.747 1.668-1.669 1.668h-7.615v3.223h8.708c.921 0 1.668.747 1.668 1.668 0 .922-.747 1.668-1.668 1.668H19.553c-.921 0-1.668-.747-1.668-1.668V3.227c0-.921.747-1.668 1.668-1.668H29.93z" />
      </svg>
    );
  }

  if (platform === "shopee") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
        <path fill="#ee4d2d" d="M15.941 17.963c.229-1.879-.981-3.077-4.175-4.097-1.548-.528-2.277-1.22-2.26-2.172.065-1.056 1.048-1.825 2.352-1.85a5.29 5.29 0 0 1 2.884.89c.116.072.197.06.263-.039.09-.145.315-.494.39-.62.051-.081.061-.187-.068-.281-.185-.137-.704-.415-.983-.532a6.47 6.47 0 0 0-2.512-.514c-1.909.008-3.413 1.215-3.539 2.826-.082 1.163.494 2.108 1.73 2.828.262.152 1.68.716 2.244.892 1.774.552 2.695 1.542 2.478 2.697-.197 1.047-1.299 1.724-2.818 1.744-1.204-.046-2.288-.537-3.128-1.19l-.141-.11c-.104-.08-.218-.075-.287.03-.05.077-.376.547-.458.67-.077.108-.035.168.045.234.35.293.817.613 1.134.775a6.71 6.71 0 0 0 2.829.727 4.905 4.905 0 0 0 2.076-.354c1.095-.465 1.803-1.394 1.945-2.554zM12 1.401c-2.068 0-3.754 1.95-3.833 4.39h7.665c-.08-2.44-1.765-4.39-3.833-4.39zM19.85 24l-.08.001-15.784-.002c-1.074-.04-1.863-.91-1.971-1.991l-.01-.195-.707-15.527a.459.459 0 0 1 .45-.494h4.975C6.845 2.568 9.161 0 12 0c2.839 0 5.154 2.569 5.276 5.79h4.968a.459.459 0 0 1 .458.483l-.773 15.588-.007.131c-.094 1.094-.979 1.977-2.071 2.006z" />
      </svg>
    );
  }

  if (platform === "lazada") {
    return (
      <svg viewBox="0 0 68 55" className={className} aria-hidden="true" focusable="false">
        <path fill="#f36d21" d="M33.737 54.716c-.479.003-.95-.119-1.366-.355C28.806 52.299 2.404 35.744 1.407 35.239.648 34.885.13 34.16.041 33.327v-23.22c-.02-.866.409-1.682 1.134-2.158l.191-.109C3.92 6.256 12.47 1.038 13.822.287 14.133.103 14.486.004 14.847 0c.338.004.671.088.97.246 0 0 11.965 7.799 13.795 8.496 1.284.59 2.684.884 4.097.86 1.601.033 3.183-.353 4.589-1.12C40.088 7.54 51.52.287 51.643.287c.288-.174.619-.264.956-.26.361.002.715.101 1.024.287 1.557.861 12.156 7.348 12.607 7.635.746.45 1.198 1.26 1.189 2.131v23.22c-.084.834-.604 1.562-1.366 1.912-.997.546-27.317 17.1-30.95 19.122-.414.246-.885.378-1.366.382" />
        <path fill="#f83c72" d="M33.6 54.716h.137c.478.003.949-.119 1.365-.355 3.565-2.062 29.953-18.617 30.951-19.122.762-.35 1.282-1.077 1.366-1.912v-23.22a2.49 2.49 0 0 0-.26-1.133L33.6 27.399v27.317" />
      </svg>
    );
  }

  if (platform === "mercado-libre") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="11" fill="#ffe600" />
        <path d="m4.9 11.1 2.7-2.2a3.3 3.3 0 0 1 3.8-.2l.6.4.6-.4a3.3 3.3 0 0 1 3.8.2l2.7 2.2-4.7 4.4a3.5 3.5 0 0 1-4.8 0l-4.7-4.4Z" fill="none" stroke="#2d3277" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="m8.2 10.7 2.5 2.2a1.9 1.9 0 0 0 2.6 0l2.5-2.2M9.6 14.5l1.1-1M11.1 15.7l1-1M12.8 15.7l-1-1" fill="none" stroke="#2d3277" strokeWidth="1.15" strokeLinecap="round" />
      </svg>
    );
  }

  if (platform === "ebay") {
    return (
      <svg viewBox="0 7 24 10" className={className} aria-hidden="true" focusable="false">
        <path fill="#e53238" d="M6.056 12.132v-4.92h1.2v3.026c.59-.703 1.402-.906 2.202-.906 1.34 0 2.828.904 2.828 2.855 0 .233-.015.457-.06.668.24-.953 1.274-1.305 2.896-1.344.51-.018 1.095-.018 1.56-.018v-.135c0-.885-.556-1.244-1.53-1.244-.72 0-1.245.3-1.305.81h-1.275c.136-1.29 1.5-1.62 2.686-1.62 1.064 0 1.995.27 2.415 1.02l-.436-.84h1.41l2.055 4.125 2.055-4.126H24l-3.72 7.305h-1.346l1.07-2.04-2.33-4.38c.13.255.2.555.2.93v2.46c0 .346.01.69.04 1.005H16.8a6.543 6.543 0 0 1-.046-.765c-.603.734-1.32.96-2.32.96-1.48 0-2.272-.78-2.272-1.695 0-.15.015-.284.037-.405-.3 1.246-1.36 2.086-2.767 2.086-.87 0-1.694-.315-2.2-.93 0 .24-.015.494-.04.734h-1.18c.02-.39.04-.855.04-1.245v-1.05h-4.83c.065 1.095.818 1.74 1.853 1.74.718 0 1.355-.3 1.568-.93h1.24c-.24 1.29-1.61 1.725-2.79 1.725C.95 15.009 0 13.822 0 12.232c0-1.754.982-2.91 3.116-2.91 1.688 0 2.93.886 2.94 2.806v.005zm9.137.183c-1.095.034-1.77.233-1.77.95 0 .465.36.97 1.305.97 1.26 0 1.935-.69 1.935-1.814v-.13c-.45 0-.99.006-1.484.022h.012zm-6.06 1.875c1.11 0 1.876-.806 1.876-2.02s-.768-2.02-1.893-2.02c-1.11 0-1.89.806-1.89 2.02s.765 2.02 1.875 2.02h.03zm-4.35-2.514c-.044-1.125-.854-1.546-1.725-1.546-.944 0-1.694.474-1.815 1.546z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 8.5 24 5.5" className={className} aria-hidden="true" focusable="false">
      <path fill="#ff4747" d="M5.166 9.096a.022.022 0 0 0-.022.021c0 .396-.32.717-.713.717a.021.021 0 0 0 0 .043c.394 0 .713.322.713.718 0 .012.01.021.022.021.011 0 .021-.01.021-.021A.717.717 0 0 1 5.9 9.88a.021.021 0 0 0 0-.043.716.716 0 0 1-.713-.718.021.021 0 0 0-.021-.023zM1.473 9.622 0 13.462h.48l.355-.922h1.782l.354.922h.481L1.98 9.622zm2.264.002v3.838h.491V9.624zm2.375 0v3.838h2.413v-.502H6.613v-1.19H8.19v-.477H6.613v-1.166h1.773v-.502zm-4.386.592.698 1.82H1.028zm14.689.402a1.466 1.466 0 0 0-.966.366V10.7h-.491v2.763h.49c.002-.477 0-.955.002-1.433a.969.969 0 0 1 .965-.918zm4.18.007c-.053 0-.105.003-.158.01-.315.031-.606.175-.753.377a.689.689 0 0 0-.14.465c.007.2.066.357.233.496.184.147.42.2.657.259.311.067.426.095.546.186.08.07.133.127.136.27 0 .25-.221.372-.42.41a.89.89 0 0 1-.894-.344l-.371.288c.33.382.777.505 1.09.5.54-.01.891-.217 1.029-.534.066-.153.063-.309.063-.38a.677.677 0 0 0-.267-.545c-.228-.177-.583-.228-.636-.242-.437-.078-.658-.196-.697-.341-.043-.192.102-.35.297-.411a.76.76 0 0 1 .857.277l.367-.247a1.166 1.166 0 0 0-.939-.494zm2.387 0c-.052 0-.105.003-.157.01-.316.031-.607.175-.753.377a.689.689 0 0 0-.14.465c.006.2.065.357.233.496.183.147.42.2.657.259.31.067.426.095.545.186.081.07.134.127.136.27.001.25-.221.372-.42.41a.89.89 0 0 1-.894-.344l-.371.288c.33.382.777.505 1.09.5.541-.01.891-.217 1.03-.534.065-.153.062-.309.062-.38a.677.677 0 0 0-.267-.545c-.227-.177-.583-.228-.636-.242-.437-.078-.658-.196-.696-.341-.043-.192.101-.35.297-.411a.76.76 0 0 1 .857.277l.367-.247a1.167 1.167 0 0 0-.94-.494zm-9.84.002a1.461 1.461 0 0 0-1.42 1.117 1.305 1.305 0 0 0-.041.327v2.833h.491v-1.813c.17.18.487.42.96.454a1.447 1.447 0 0 0 1.208-.627 1.457 1.457 0 0 0-1.199-2.292zm4.804 0a1.448 1.448 0 0 0-1.288 2.08c.255.53.811.87 1.412.833a1.452 1.452 0 0 0 1.012-.51l-.363-.291a.968.968 0 0 1-1.106.273 1.01 1.01 0 0 1-.602-.69h2.239l.002-.427a1.295 1.295 0 0 0-1.306-1.268zm-9.2.08 1.062 1.377-1.062 1.378h.581l.779-1.01.778 1.01h.581l-1.062-1.378 1.062-1.378h-.581l-.778 1.01-.779-1.01zm-3.825.015v2.74h.49v-2.74zm8.233.37a.96.96 0 0 1 .95.993.963.963 0 0 1-.863.998.962.962 0 0 1-1.034-.739c-.074-.382 0-.746.307-1.019a.959.959 0 0 1 .64-.233zm4.79.015a.823.823 0 0 1 .819.755h-1.76a.964.964 0 0 1 .94-.755z" />
    </svg>
  );
}

type ReferenceImage = {
  id: string;
  name: string;
  url: string;
  dataUrl?: string;
  frameDataUrls?: string[];
  frameTimesSeconds?: number[];
  mimeType?: string;
  referenceId?: string;
  processingStatus?: "processing" | "ready" | "error";
  processingError?: string;
  sizeBytes?: number;
  durationSeconds?: number;
};

type MainImageCreativeMode = "创意" | "复刻";

type MainImageSellingPoint = {
  order: number;
  title: string;
  mcpEvidence: string;
};

type MainImageMarketSource = {
  provider: string;
  benchmark: string;
  broadCategorySearchTerm?: string;
  toolsUsed: string[];
  competitorCount: number;
  reviewSampleCount: number;
  generatedAt: string;
  degraded?: boolean;
  notice?: string;
};

type MainImageGeneratedAsset = {
  index: number;
  imageUrl: string;
  prompt: string;
  revision: number;
  confirmed: boolean;
};

type VideoDraftVersion = {
  id: string;
  title: string;
  content: string;
  /** Whether the user has ticked this version for video generation. */
  selected: boolean;
  /** Whether this version has already been submitted for video generation. */
  confirmed: boolean;
};

type VideoDraftCopyState = {
  draftId: string;
  status: "copied" | "failed";
};

type ChatContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

type VideoAnalysisTaskState = {
  id: string;
  status: "queued" | "analyzing" | "completed" | "failed";
  context: { startIndex: number; append: boolean };
  resultText?: string;
  blueprintText?: string;
  error?: string;
};

type VideoGenerationPlaceholder = {
  id: string;
  draftId?: string;
  title: string;
  status: "submitted" | "cancelled";
  videoUrl?: string;
  error?: string;
  mode?: string;
  model: string;
  duration: string;
  ratio: string;
  quality: string;
  attempts?: number;
  libtvProjectUrl?: string;
  libtvProjectName?: string;
};

type WorkflowProfile = {
  id: string;
  name: string;
  desc?: string;
  prompt: string;
  generateImage?: boolean;
  workflowReferences?: WorkflowPromptReference[];
  workflowFontReference?: string;
  workflowFontReferenceImages?: WorkflowPromptReferenceImage[];
};

type WorkflowPromptReference = {
  id: string;
  prompt: string;
  images?: WorkflowPromptReferenceImage[];
};

type WorkflowPromptReferenceImage = {
  id: string;
  dataUrl: string;
  name?: string;
};

const asset = (name: string) => `/qingyehui/${name}`;
const customPersonaStorageKey = "qyh-custom-persona-profiles";
const creativeDraftStorageKey = "qyh-creative-draft-state";
const videoDraftSessionStorageKey = "qyh-video-draft-session-state";
const videoAnalysisTaskSessionStorageKey = "qyh-active-video-analysis-task";
const videoAnalysisWindowSessionStorageKey = "qyh-video-analysis-window-session";
const videoAnalysisWindowChannelName = "qyh-video-analysis-window-ownership";
const videoAnalysisReconnectMessage = "后台分析仍在继续，当前窗口正在自动重新连接…";
const imageUploadAccept = "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif";

type VideoAnalysisWindowChannelMessage =
  | { type: "probe"; sessionId: string; probeId: string }
  | { type: "occupied"; sessionId: string; probeId: string };

function createVideoAnalysisWindowSessionId() {
  return `video-window-${Date.now()}-${createClientId()}`;
}

async function claimIndependentVideoAnalysisWindow() {
  const storedSessionId = window.sessionStorage.getItem(videoAnalysisWindowSessionStorageKey);
  if (typeof window.BroadcastChannel !== "function") {
    const resolved = resolveIndependentVideoWindowSession(storedSessionId, false, createVideoAnalysisWindowSessionId);
    window.sessionStorage.setItem(videoAnalysisWindowSessionStorageKey, resolved.sessionId);
    return { ...resolved, channel: null as BroadcastChannel | null };
  }

  const channel = new window.BroadcastChannel(videoAnalysisWindowChannelName);
  const probeId = createVideoAnalysisWindowSessionId();
  let isOwnedByAnotherWindow = false;
  const detectOwner = (event: MessageEvent<unknown>) => {
    const message = event.data as Partial<VideoAnalysisWindowChannelMessage> | null;
    if (!message || typeof message !== "object") return;
    if (message.type === "probe" && message.sessionId === storedSessionId && typeof message.probeId === "string") {
      channel.postMessage({ type: "occupied", sessionId: storedSessionId, probeId: message.probeId } satisfies VideoAnalysisWindowChannelMessage);
    }
    if (message.type === "occupied" && message.sessionId === storedSessionId && message.probeId === probeId) {
      isOwnedByAnotherWindow = true;
    }
  };

  channel.addEventListener("message", detectOwner);
  if (storedSessionId) {
    channel.postMessage({ type: "probe", sessionId: storedSessionId, probeId } satisfies VideoAnalysisWindowChannelMessage);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 120));
  }
  channel.removeEventListener("message", detectOwner);

  const resolved = resolveIndependentVideoWindowSession(storedSessionId, isOwnedByAnotherWindow, createVideoAnalysisWindowSessionId);
  window.sessionStorage.setItem(videoAnalysisWindowSessionStorageKey, resolved.sessionId);
  channel.addEventListener("message", (event: MessageEvent<unknown>) => {
    const message = event.data as Partial<VideoAnalysisWindowChannelMessage> | null;
    if (message?.type !== "probe" || message.sessionId !== resolved.sessionId || typeof message.probeId !== "string") return;
    channel.postMessage({ type: "occupied", sessionId: resolved.sessionId, probeId: message.probeId } satisfies VideoAnalysisWindowChannelMessage);
  });
  return { ...resolved, channel };
}

const fallbackWorkflowProfiles: WorkflowProfile[] = [
  {
    id: "custom-general",
    name: "产品事实卡",
    desc: "识别结构、材质、包装文字与不确定信息",
    prompt: "你是 内部工作台 的产品事实助手。用户上传的产品图和明确填写的资料是唯一事实来源。请识别颜色、材质、结构、可见文字、包装与配件；所有不确定信息必须标记，不得虚构参数、功能、Logo、认证或额外配件。",
  },
  {
    id: "custom-ecommerce",
    name: "电商套图策划",
    desc: "主图、卖点图、场景图与详情页规划",
    prompt: "你是电商套图策划助手。请基于已确认的产品事实、目标平台、市场和语言，规划整套图片的销售顺序，并为每张图输出主题、构图、文案、产品视角与禁止内容。保持产品外观和整套品牌视觉一致。",
  },
  {
    id: "custom-short-video",
    name: "短视频编导",
    desc: "脚本、分镜、口播与爆款结构",
    prompt: "你是短视频编导和内容增长顾问。请优先从开场钩子、冲突反转、镜头调度、口播节奏、画面参考和完播率优化角度回答。",
  },
  {
    id: "custom-image-retouch",
    name: "修图顾问",
    desc: "参考图、改图、提示词与视觉质感",
    prompt: "你是AI修图和视觉提示词专家。请关注主体保留、构图、光影、材质、色彩、风格一致性和负面提示词。",
  },
  {
    id: "custom-brand",
    name: "品牌顾问",
    desc: "定位、调性、命名与传播表达",
    prompt: "你是品牌策略顾问。请从品牌定位、用户心智、语言调性、差异化表达、传播口号和视觉风格一致性出发分析。",
  },
];

function normalizeWorkflowPromptReferenceImages(value: unknown): WorkflowPromptReferenceImage[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index): WorkflowPromptReferenceImage | null => {
      if (!item || typeof item !== "object") return null;
      const image = item as Partial<WorkflowPromptReferenceImage>;
      if (typeof image.dataUrl !== "string" || !image.dataUrl) return null;

      return {
        id: typeof image.id === "string" && image.id.trim() ? image.id : `workflow-reference-image-${index + 1}`,
        dataUrl: image.dataUrl,
        ...(typeof image.name === "string" && image.name.trim() ? { name: image.name } : {}),
      };
    })
    .filter((item): item is WorkflowPromptReferenceImage => Boolean(item));
}

function normalizeWorkflowPromptReferences(value: unknown): WorkflowPromptReference[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index): WorkflowPromptReference | null => {
      if (!item || typeof item !== "object") return null;
      const reference = item as Partial<WorkflowPromptReference>;
      return {
        id: typeof reference.id === "string" && reference.id.trim() ? reference.id : `workflow-prompt-${index + 1}`,
        prompt: typeof reference.prompt === "string" ? reference.prompt : "",
        images: normalizeWorkflowPromptReferenceImages((item as { images?: unknown }).images),
      };
    })
    .filter((item): item is WorkflowPromptReference => Boolean(item))
    .slice(0, 10);
}

function getWorkflowPromptBundle(workflow: WorkflowProfile | null) {
  if (!workflow) return "";

  const prompts = normalizeWorkflowPromptReferences(workflow.workflowReferences)
    .map((reference, index) => ({ index: index + 1, prompt: reference.prompt.trim() }))
    .filter((reference) => reference.prompt);

  if (prompts.length > 0) {
    return prompts.map((reference) => `提示词 ${reference.index}:\n${reference.prompt}`).join("\n\n");
  }

  return workflow.prompt.trim();
}

const workflowImageAngles = [
  "核心主视觉：突出产品识别与第一眼吸引力",
  "真实使用场景：表现产品融入目标用户生活的状态",
  "细节特写：强调材质、结构、纹理或关键工艺",
  "核心卖点：用清晰视觉层级表达一个最重要利益点",
  "尺寸与结构：通过自然参照物表现比例、容量或组成",
  "材质与品质：突出触感、耐用性、安全感或品质证据",
  "适用人群：表现目标用户与产品之间的真实关系",
  "生活方式：营造符合品牌气质的情绪与使用氛围",
  "礼赠与情绪价值：强调陪伴、惊喜、关爱或分享感",
  "品牌收束：形成适合作为整套结尾的完整品牌主图",
];

/**
 * 内置电商主图工作流: 当用户未自定义工作流时兜底使用。
 * 覆盖跨境电商主图的高规格要求：西班牙语、1:1、字体统一、风格统一、
 * 多场景多模块多亮点、复杂排版、不套版。
 */
const builtinEcommerceWorkflow: WorkflowProfile = {
  id: "builtin-ecommerce-main-image",
  name: "跨境电商主图套图",
  desc: "上传产品图自动生成 10 张高规格电商主图",
  prompt:
    "请基于上传的产品图，先分析产品的色调、图案、材质、形态与品类特征，再设计 10 张风格统一但每张构图、场景、卖点都不同的高规格跨境电商主图。要求：画面比例 1:1；所有标题、副标题、文案字体风格统一；整体视觉风格、色彩体系、光线质感保持一致；每张都要有多样的场景使用展示、多模块、多亮点的复杂主图设计，具有高级感且精美，具备美观与复杂的视觉排版性；每张设计都要足够精致，不要像套版，每张排版不要过于相似。文案语言为西班牙语（español），适配拉美/西班牙市场。",
  generateImage: true,
  workflowReferences: [],
  workflowFontReference: "",
  workflowFontReferenceImages: [],
};

function getWorkflowImagePromptJobs(workflow: WorkflowProfile | null, count: number) {
  if (!workflow) return [];

  const configuredPrompts = normalizeWorkflowPromptReferences(workflow.workflowReferences)
    .map((reference, index) => ({
      sourceIndex: index + 1,
      prompt: reference.prompt.trim(),
      images: reference.images ?? [],
    }))
    .filter((reference) => reference.prompt);

  const fallbackPrompt = workflow.prompt.trim();
  if (!configuredPrompts.length && !fallbackPrompt) return [];

  return Array.from({ length: Math.max(1, Math.min(10, count)) }, (_, index) => {
    const source = configuredPrompts[index % Math.max(1, configuredPrompts.length)];
    return {
      index: index + 1,
      sourceIndex: source?.sourceIndex ?? 0,
      prompt: source?.prompt || fallbackPrompt,
      images: source?.images ?? [],
      angle: workflowImageAngles[index % workflowImageAngles.length],
    };
  });
}

function normalizeWorkflowProfiles(value: unknown): WorkflowProfile[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is Partial<WorkflowProfile> => Boolean(item) && typeof item === "object")
    .map((item, index) => ({
      id: typeof item.id === "string" && item.id ? item.id : `workflow-${index + 1}`,
      name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : `工作流 ${index + 1}`,
      desc: typeof item.desc === "string" ? item.desc : "来自自定义的人设工作流",
      prompt: typeof item.prompt === "string" && item.prompt.trim() ? item.prompt.trim() : "请根据上传素材和用户补充要求，直接输出可用结果。",
      generateImage: item.generateImage === true,
      workflowReferences: normalizeWorkflowPromptReferences((item as { workflowReferences?: unknown }).workflowReferences),
      workflowFontReference: typeof item.workflowFontReference === "string" ? item.workflowFontReference : "",
      workflowFontReferenceImages: normalizeWorkflowPromptReferenceImages((item as { workflowFontReferenceImages?: unknown }).workflowFontReferenceImages),
    }));
}

function readLocalWorkflowProfiles() {
  if (typeof window === "undefined") return fallbackWorkflowProfiles;

  try {
    const saved = window.localStorage.getItem(customPersonaStorageKey);
    if (!saved) return fallbackWorkflowProfiles;
    const parsed = JSON.parse(saved) as unknown;
    const profiles = normalizeWorkflowProfiles(parsed);
    return profiles.length ? profiles : fallbackWorkflowProfiles;
  } catch {
    return fallbackWorkflowProfiles;
  }
}

const videoDraftAnalysisPrompt = `开头黄金时段的钩子要足够吸引人 (Hook)：钩子最长不超过 3 秒，并且必须根据用户选择的总时长按比例压缩；短视频优先控制在总时长前 20%。（如：如果你忽略狗狗的口臭，那你将失去你最好的朋友）（如：我想把这个空气净化器给退了，不是因为它彻底清除了我家的宠物味，不是因为它能过滤大部分灰尘，而是因为正在大促。）（如：我真没预料到这么便宜，效果这么好）
封面标题硬要求：封面标题必须提炼“这个产品能解决的最具体、最有共鸣的问题”，写成 3-7 个自然的拉美西班牙语单词，优先使用疑问句或痛点短句（例如“¿Pelos por todo el sofá?”）。不要把产品名称、方案名称、功能列表、优惠口号或空泛卖点直接当作封面标题；不得虚构产品无法证明能解决的问题。
封面排版硬要求：标题必须在第一帧立即出现，放在画面上方安全区域，使用醒目的超粗展示字体（ExtraBold/Black）、大字号、高对比配色和紧凑字距；复杂背景下可使用克制的描边或实色底衬保证手机端一眼可读，但不能遮挡产品、人物面部或关键动作。核心卖点另作视频上方的固定字幕，不与封面问题标题重复。

Step 2: 核心策略分析 (Core Strategy)
钩子 (Hook): [时间] - 类型分析（如：视觉悬念、情绪共鸣、痛点直击）。
产品演示 (Demo): 展示逻辑（如：开箱即用、横向对比、沉浸式体验）。
价值主张 (Value Prop): 核心卖点及其在美国生活场景下的实际用途。
行动号召 (CTA): 转化策略（如：口头引导、评论区埋点、原生购买动机）。
Step 3: 深度道具与环境拆解 (Prop & Environment Audit)
此部分旨在复刻“美区原生感 (US Native Feel)”，请详细列出所有细节。
核心产品 (Primary Product): 品牌、颜色、型号、质感描述。
原生感辅助道具 (Native Vibe Props): 列出增加美国本土生活气息的细节物品。
例如：Trader Joe's 的购物袋、Target 的香薰蜡烛、特定品牌的洗手液、美式咖啡外带杯、Hydro Flask 水壶、特定的厨具品牌（如 Le Creuset）。
背景环境细节 (Environment Details):
硬装风格: (如：白色石英石台面、深色实木地板、带踢脚线的墙面)。
软装陈设: (如：美式冰箱贴、开放式挂架上的调料罐、整洁但不“空洞”的生活痕迹)。
原生要素: 强调哪些环境细节能让美区观众一眼认定这是“本地生活”。
Step 4: 镜头、灯光与节奏 (Technicals)
拍摄手法 (Cinematography): (如：手持抖动感、微距特写、平滑推拉)。
灯光设计 (Lighting): (如：利用窗户自然光、暖色氛围灯、还是明亮的冷色厨房光)。
剪辑节奏 (Rhythm): 视频帧率、转场频率、背景音乐 (BGM) 的流行度分析。
Step 5: 美区画像与深度心理 (US Persona & Psychology)
受众画像定位 (Demographics):
世代: (如：Gen Z, Young Millennial, Gen X)。
建议年龄段: (如：18-24, 25-34, 35-45)。
人设原型: (如：“理想暖男/Provider Boyfriend”、“精致极简主义者”、“硬核 DIY 家长”)。
隐藏心理触发点 (Hidden Triggers):
触发点 1: [如：身份认同 - 我也是这种追求生活品质的人]。
触发点 2: [如：损失厌恶 - 如果不买这个配件，我的主产品就不完美]。
触发点 3: [如：社群货币 - 拥有这个产品能让我成为社交话题中心]。
Step 6: 爆火总结与矩阵建议 (Virality Verdict)
角色定位： 专注于美国 TikTok Shop 市场的高转化广告专家与脚本分析师。
核心目标： 基于 “病毒式转化环”（5步结构），创作 10 个高转化率的 TikTok 脚本。
“病毒式转化环” 5步结构 (The Viral Conversion Loop)
每个脚本必须严格等于用户当前选择的目标时长；旁白字数、镜头数量与节奏都要按该时长压缩或扩展，严格遵循以下结构：
开头钩子 (The Hook): 视觉+语言双重冲击。在总时长前 20% 内点破一个“谎言”、一个痛点或一种特定的生活状态。
信任桥梁 (The Bridge): 解释发现产品的过程（例如：“我一直被推这个...”、“我终于没忍住拔草了”）。让推荐显得真实可信。
价值锚点 (The Anchor): 强烈对比。“旧方案”（贵/乱/麻烦）vs “新方案”（本产品）。确立购买的合理性。
事实证明 (The Proof): 展示核心效益并消除潜在疑虑（例如：展示其极简的清洗过程）。
行动号召 (The CTA): 制造紧迫感。引导点击 左下角小黄车 (Orange Cart)，给出必须现在买的理由。
语言风格与调性
闺蜜/好友感： 语气亲昵、带点“疯感”，像是在和闺蜜分享一个惊人的秘密。
本土节奏： 短句、快节奏。抛弃刻板的营销词汇，使用自然的拉美西语表达（例如：no, porque...、literalmente、es una locura、me entiende perfecto、cómpralo ya）。
排版逻辑： 文本要体现语感，使用换行表示停顿和重音。
品牌/产品输入 (变量)
品牌 (Brand): [填入]
产品 (Product): [填入]
核心效益 ( Benefit): [产品做什么 + 为什么比别的强]
合规要求 (Compliance): [禁忌词/规则]
目标受众 (Target Audience): [例如：职场女生、新手妈妈、健身达人]
人群痛点 (Pain Point): [痛点可视化，即时见效，或者强社交属性]
切入视角 (Hook Angle): [特定的视觉画面或开场氛围]
输出要求
每种方案必须包含：
画面标题 (Text Hook): 3-7 个西班牙语单词，必须是产品能解决的具体问题，并以疑问句或痛点短句呈现；第一帧使用醒目的超粗大字展示。
旁白脚本: 按用户选择的目标时长拆解为上述 5 个环节，所有时间段之和必须等于目标时长。
文案 (Caption): 1-3 行短句 + 软性 CTA。
标签 (Hashtags): 4-6 个（包含 #TikTokShopFinds #TikTokMadeMeBuyIt 以及垂直领域标签）。
输出模板 (Output Template)
版本 X - [切入角度名称，中英文对照]
画面标题: [3-7 个西班牙语单词；产品能解决的问题；疑问句或痛点短句]
旁白脚本:
目标时长: [必须与用户选择的时长完全一致]
开头钩子: [约占总时长 0%-20%，痛点/反常识叙述]
信任桥梁: [约占总时长 20%-35%，发现故事/被种草过程]
价值锚点: [约占总时长 35%-60%，传统方式 vs 本产品的降维打击]
事实证明: [约占总时长 60%-82%，核心展示 + 解决疑虑]
行动号召: [约占总时长 82%-100%，引导点击小黄车 + 合规 CTA]
文案: [简短 + 走心表情包]
标签: [#标签1 #标签2 #标签3 #标签4]
TikTok Shop 美国站最佳实践
价格锚点： 暗示优惠是限时的或限量的。
微瑕真实感： 脚本可以带一点点自然的、非完美的表达，增加 UGC（用户原创内容）的真实感。
原生感： 听起来要像是一个达人在厨房或卧室里对着前置摄像头聊天，而不是在读写好的稿子。
最后用以下设定给到我最终可复用的 10 份提示词，不要输出任何多余介绍或制作思路。每个版本都必须完整包含上述脚本结构和以下字段：
风格设定：\
光线：\
音效：\
人物：\
场景：\
字幕：\
背景音乐：\
产品：\
环境音：\
动作/台词/时间轴：`;

const videoDraftReplicatePrompt = `你会收到第一阶段已经锁定的“参考视频唯一剧情事件链”，以及带原片时间标记的关键帧和替换产品图。请严格沿用这条事件链，输出 10 份可以选择的视频复刻执行方案。视频时长以用户当前选择的目标时长为准。

任务目标：
1. 第一阶段锁定的事件链是最高优先级：保留相同的开场事件、人物行动动机、动作先后、因果关系、冲突/反差、产品介入时机、转折和结局功能。不得自行补写另一套剧情。
2. “不用完全一样”只代表更换产品、人物外观/身份、相似功能场景、美术陈设、镜头细节和具体台词，不代表可以更换故事。人物数量、关系功能和每个关键动作在剧情中的作用应与原片对应。
3. 必须把上传产品作为新视频的核心因果道具：人物要真实拿取、使用、展示或因产品产生结果，不能只把产品贴在画面角落。
4. 产品外观、颜色、材质、结构和包装文字以产品图片为唯一事实来源；看不清或未提供的型号、功效、参数、认证、价格、优惠和库存不得虚构。
5. 10 个版本必须是“同一剧情的 10 种执行”，不是 10 个创意故事。它们只能在替换产品的交互细节、相似场景、演员气质/造型、表演力度、机位、光线、字幕措辞和声音设计上形成差异。
6. 每个版本都要能独立直接用于视频生成，描述具体到景别、机位、运镜、人物动作、产品交互、台词、字幕、声音和连续时间轴。
7. 每个版本必须严格等于用户当前选择的目标时长。

复刻要求：
- 剧情：逐项映射第一阶段事件链；只替换原剧情中的产品/道具，不改变每个事件的目的、顺序与结果。
- 镜头：尽量对应原片每个剧情节点的景别、机位节拍、推拉摇移、特写频率和转场功能，同时避免逐像素复制构图。
- 人物：保留原片人物数量、关系功能、出场顺序、动作逻辑与互动节奏，但更换成相似而不同的年龄气质、身份和造型。
- 场景：选择用途和动线与原场景对应、但视觉设计不同的真实空间，不得因为换场景而改写人物要完成的事件。
- 字幕/声音：借鉴出现频率与情绪节点，所有具体字幕、台词、音效组合和音乐描述重新创作。
- 禁止项：不要添加原片不存在的痛点、发现故事、达人口播、购买理由、功能演示、反转、CTA 或结局；不要套用通用 AIDA 带货模板。

输出要求：
只输出 10 个版本，不要输出前言、总结或额外制作思路。
每个版本标题格式为“版本 X - 中文标题 / Título en español”。
每个版本都必须完整包含以下字段，并且字段不能为空：

锁定剧情事件链：\\
与原片逐节点对应：\\
核心改编差异：\\
风格设定：\\
光线：\\
音效：\\
人物：\\
人物身材：\\
场景：\\
产品：\\
镜头设计：\\
字幕：\\
背景音乐：\\
环境音：\\
剧情未改动检查：\\
动作/台词/时间轴：\\`;

const videoDraftTvcPrompt = `分析我上传的产品图片，为这个产品制作 10 份 TVC 广告视频提示词。每份视频时长必须以用户当前选择的目标时长为准。目标是让画面更像品牌广告片，而不是普通口播短视频。

创作目标：
1. 识别产品的外观、材质、核心用途、卖点和适合的消费场景。
2. 用 TVC 广告片方式表达产品价值：高级感、情绪氛围、品牌记忆点、视觉冲击和购买欲。
3. 每个版本都要有清晰广告结构：开场视觉钩子、产品出现、卖点展示、情绪升华、品牌式收尾。
4. 画面要适合直接用于视频生成模型，描述必须具体到镜头、场景、人物、动作、灯光、声音和时间轴。
5. 不要写制作思路，不要输出解释，只输出 10 个可复用、且与用户选择时长完全一致的视频提示词。

输出要求：
每个版本标题必须是中文，格式为“版本 X - 中文标题”。
每个版本都必须包含以下字段，并且字段不能为空：

风格设定：\\
光线：\\
音效：\\
人物：\\
人物身材：\\
场景：\\
字幕：\\
背景音乐：\\
环境音：\\
动作/台词/时间轴：\\`;

function readDashboardImageAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("图片读取失败"));
    };
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

async function readDashboardReferenceImageAsDataUrl(file: File) {
  if (!file.type.startsWith("image/") || (file.size <= 1_500_000 && !file.type.includes("bmp"))) {
    return readDashboardImageAsDataUrl(file);
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 2048;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("无法处理参考图片");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const optimizedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("参考图片压缩失败"))), "image/webp", 0.9);
    });
    return readDashboardImageAsDataUrl(optimizedBlob);
  } catch {
    return readDashboardImageAsDataUrl(file);
  }
}

async function copyTextWithFallback(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Some embedded browsers expose Clipboard API but still deny writes.
      // Fall through to the selection-based copy path in that case.
    }
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.setAttribute("readonly", "");
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  let copied = false;
  try {
    textArea.focus();
    textArea.select();
    copied = document.execCommand("copy");
  } finally {
    textArea.remove();
  }
  if (!copied) throw new Error("浏览器拒绝了复制操作。");
}

type DashboardVideoFrames = {
  frameDataUrls: string[];
  frameTimesSeconds: number[];
  durationSeconds: number;
};

async function stageDashboardVideoReference(file: File) {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetch("/api/video-references", { method: "POST", body: form });
  const data = await response.json().catch(() => ({})) as {
    referenceId?: string;
    sizeBytes?: number;
    error?: string;
  };
  if (!response.ok || !data.referenceId) {
    throw new Error(data.error || "参考视频上传失败，请检查文件后重试。");
  }
  return { referenceId: data.referenceId, sizeBytes: data.sizeBytes ?? file.size };
}

async function extractDashboardVideoFrames(file: File, maxFrames = replicateVideoFrameCount): Promise<DashboardVideoFrames> {
  const videoUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  video.src = videoUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("视频读取失败"));
      video.load();
    });

    const width = video.videoWidth || 720;
    const height = video.videoHeight || 1280;
    const scale = Math.min(1, 640 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法提取视频关键帧");

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const times = getReplicateVideoFrameTimes(duration, maxFrames);
    const frames: string[] = [];
    const capturedTimes: number[] = [];

    for (const time of times) {
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          resolve();
        };
        // 某些 MOV/WebM 编码在特定时间点不会触发 seeked；超时后仍尝试读取当前可用帧。
        const timer = window.setTimeout(finish, 3500);
        video.onseeked = () => {
          finish();
        };
        try {
          video.currentTime = time;
        } catch {
          finish();
        }
      });

      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        frames.push(canvas.toDataURL("image/jpeg", 0.72));
        capturedTimes.push(time);
      } catch {
        // A damaged or unsupported frame is skipped; other timestamps remain usable.
      }
    }

    if (frames.length < Math.min(6, times.length)) {
      throw new Error("没有提取到足够的关键帧，请换成 MP4、WebM 或 MOV 视频后重试。");
    }
    return { frameDataUrls: frames, frameTimesSeconds: capturedTimes, durationSeconds: duration };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(videoUrl);
  }
}

function parseMainImageSellingPoints(text: string): MainImageSellingPoint[] {
  const normalized = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const objectStart = normalized.indexOf("{");
  const objectEnd = normalized.lastIndexOf("}");
  const arrayStart = normalized.indexOf("[");
  const arrayEnd = normalized.lastIndexOf("]");
  const startsWithArray = arrayStart >= 0 && (objectStart < 0 || arrayStart < objectStart);
  const jsonText = startsWithArray && arrayEnd > arrayStart
    ? normalized.slice(arrayStart, arrayEnd + 1)
    : objectStart >= 0 && objectEnd > objectStart
      ? normalized.slice(objectStart, objectEnd + 1)
      : normalized;

  try {
    const parsed = JSON.parse(jsonText) as unknown;
    const parsedRecord = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsedRecord && Array.isArray(parsedRecord.sellingPoints)
        ? parsedRecord.sellingPoints
        : [];

    const points = rawItems.flatMap<MainImageSellingPoint>((item, index) => {
      if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
      const record = item as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title.trim() : "";
      const evidenceValue = record.mcpEvidence ?? record.mcpBasis ?? record.evidenceExplanation ?? record.evidence;
      const mcpEvidence = typeof evidenceValue === "string" ? evidenceValue.trim() : "";
      if (!title || !mcpEvidence) return [];

      return [{ order: index + 1, title, mcpEvidence }];
    }).slice(0, 10);

    return points.length === 10 ? points : [];
  } catch {
    return [];
  }
}

function waitForReplicationRetry(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
}

function isRetryableReplicationFailure(status: number, message: string) {
  return status === 408
    || status === 409
    || status === 425
    || status === 429
    || status >= 500
    || /超时|繁忙|稍后|重试|限流|额度|连接|网络|temporar|timeout|rate.?limit|overload|unavailable|ECONN|fetch failed|failed to fetch/i.test(message);
}

function maskAccount(value: string) {
  const normalized = value.trim();
  if (/^\d{11}$/.test(normalized)) return `${normalized.slice(0, 3)}****${normalized.slice(7)}`;
  if (normalized.includes("@")) {
    const [name, domain] = normalized.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return normalized || "内部工作台用户";
}

const navTop = [
  { key: "home", label: "首页", icon: Home },
  { key: "create", label: "工作流", icon: Wand2 },
  { key: "imageTools", label: "主图制作", icon: LayoutDashboard, chevron: true },
  { key: "modelTools", label: "精修", icon: Sparkles, chevron: true },
  { key: "videoTools", label: "画布模式", icon: Video, chevron: true },
  { key: "templates", label: "作品记录", icon: FolderKanban },
] satisfies Array<{ key: PageKey; label: string; icon: typeof Home; chevron?: boolean; badge?: string }>;

const navMid = [
  { key: "assets", label: "Ai对话", icon: FolderKanban },
  { key: "settings", label: "账户设置", icon: Settings },
] satisfies Array<{ key: PageKey; label: string; icon: typeof Home }>;

const categories = ["主图", "详情页", "视频"];

const cases: CaseItem[] = Array.from({ length: 12 }, (_, index) => {
  const titles = [
    "家居产品主视觉",
    "服装卖点详情页",
    "TikTok 商品短视频",
    "美妆白底主图",
    "宠物用品场景图",
    "电子产品参数页",
    "户外用品主视觉",
    "母婴材质细节图",
    "节日用品场景套图",
    "Amazon 产品短片",
    "Shopify 品牌商品图",
    "Mercado Libre 西语套图",
  ];
  return {
    id: index + 1,
    title: titles[index],
    category: categories[index % categories.length],
    source: asset(`dashboard-case-${index + 1}.webp`),
    prompt: "保持产品真实结构、材质与包装文字，采用统一品牌视觉和清晰电商信息层级。",
  };
});

const modeOptions: ModeKey[] = ["主图", "详情页", "视频"];
const modeLabels: Record<ModeKey, string> = {
  主图: "作图模式",
  详情页: "创意模式",
  视频: "视频模式",
};


function getVideoPreviewAspectClass(ratio?: string) {
  if (ratio === "21:9") return "aspect-[21/9]";
  if (ratio === "16:9" || ratio === "adaptive") return "aspect-video";
  if (ratio === "4:3") return "aspect-[4/3]";
  if (ratio === "1:1") return "aspect-square";
  if (ratio === "3:4") return "aspect-[3/4]";
  return "aspect-[9/16]";
}

function getVideoPreviewGridClass(ratio?: string) {
  if (ratio === "9:16" || ratio === "3:4") return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";
  if (ratio === "1:1") return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";
  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
}

function isCreativeVideoMode(value?: string) {
  return value === "创意" || value?.toLowerCase() === "creative";
}

function formatVideoTimestamp(seconds: number) {
  const totalSeconds = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function CreativeVideoPlayer({
  item,
  className = "",
  exclusivePreview = false,
}: {
  item: Pick<CaseItem, "id" | "title" | "videoUrl">;
  className?: string;
  exclusivePreview?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressRef = useRef<HTMLProgressElement | null>(null);
  const seekRef = useRef<HTMLInputElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [timelinePreview, setTimelinePreview] = useState<VideoTimelinePreview | null>(null);
  const [timelineHoverTime, setTimelineHoverTime] = useState<number | null>(null);
  const [isTimelinePreviewVisible, setIsTimelinePreviewVisible] = useState(false);
  const [isTimelinePreviewLoading, setIsTimelinePreviewLoading] = useState(false);
  const [isDownloadingVideo, setIsDownloadingVideo] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const timelineRequestIdRef = useRef(0);
  const downloadTarget = buildDirectVideoDownloadTargets([{ id: item.id, title: item.title, videoUrl: item.videoUrl }])[0];
  const closestTimelineFrame = timelineHoverTime === null
    ? undefined
    : findClosestVideoTimelineFrame(timelinePreview?.frames ?? [], timelineHoverTime);

  useEffect(() => {
    return () => {
      timelineRequestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    let animationFrameId = 0;

    const syncTimeline = () => {
      const video = videoRef.current;
      if (!video) return;
      const nextTime = Math.min(video.currentTime, video.duration || 0);
      if (progressRef.current) progressRef.current.value = nextTime;
      if (seekRef.current && document.activeElement !== seekRef.current) seekRef.current.value = String(nextTime);
      animationFrameId = window.requestAnimationFrame(syncTimeline);
    };

    animationFrameId = window.requestAnimationFrame(syncTimeline);
    return () => window.cancelAnimationFrame(animationFrameId);
  }, [isPlaying]);

  const togglePlayback = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      await video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  };

  const seekVideo = (event: ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(event.target.value);
    const video = videoRef.current;
    if (!video || !Number.isFinite(nextTime)) return;
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
    if (isTimelinePreviewVisible) setTimelineHoverTime(nextTime);
  };

  const downloadVideo = async () => {
    if (!downloadTarget || isDownloadingVideo) return;
    setIsDownloadingVideo(true);
    setDownloadError("");
    try {
      const { blob, response } = await fetchDownloadBlob(downloadTarget.href, {}, "video");
      saveBlobAsDownload(blob, getResponseDownloadFilename(response, `${downloadTarget.title}.mp4`));
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : "视频下载失败，请重新尝试。");
    } finally {
      setIsDownloadingVideo(false);
    }
  };

  const ensureTimelinePreview = () => {
    if (!item.videoUrl || timelinePreview || isTimelinePreviewLoading) return;
    const requestId = ++timelineRequestIdRef.current;
    setIsTimelinePreviewLoading(true);
    void getCachedVideoTimelinePreview(item.videoUrl)
      .then((preview) => {
        if (requestId !== timelineRequestIdRef.current) return;
        setTimelinePreview(preview);
        if (!duration && preview.duration) setDuration(preview.duration);
      })
      .catch(() => undefined)
      .finally(() => {
        if (requestId === timelineRequestIdRef.current) setIsTimelinePreviewLoading(false);
      });
  };

  const updateTimelineHover = (element: HTMLDivElement, clientX: number) => {
    const bounds = element.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - bounds.left) / Math.max(1, bounds.width)));
    setTimelineHoverTime(ratio * duration);
  };

  return (
    <div className={`qyh-creative-video-player relative overflow-hidden bg-[#111216] ${className}`}>
      <GeneratedVideo
        ref={videoRef}
        exclusivePreview={exclusivePreview}
        src={item.videoUrl}
        playsInline
        preload="metadata"
        role="button"
        tabIndex={0}
        aria-label={isPlaying ? `暂停 ${item.title}` : `播放 ${item.title}`}
        aria-pressed={isPlaying}
        onClick={() => void togglePlayback()}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          void togglePlayback();
        }}
        onLoadedMetadata={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        className="absolute inset-0 h-full w-full cursor-pointer object-cover object-center"
      />
      <div className="qyh-creative-video-controls pointer-events-none absolute inset-0 z-[2]">
        <button
          type="button"
          aria-label={isPlaying ? `暂停 ${item.title}` : `播放 ${item.title}`}
          aria-pressed={isPlaying}
          aria-hidden={isPlaying}
          tabIndex={isPlaying ? -1 : 0}
          onClick={(event) => {
            event.currentTarget.blur();
            void togglePlayback();
          }}
          className={`qyh-creative-video-play-control group pointer-events-auto absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-white/68 hover:scale-105 active:scale-95 ${isPlaying ? "is-playing" : ""}`}
        >
          <svg className="qyh-creative-video-play-glyph h-12 w-12 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:scale-110 group-active:scale-95" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M12.8 11.8c0-2.3 2.6-3.7 4.5-2.4l20.4 12.4c1.8 1.1 1.8 3.7 0 4.8L17.3 39c-1.9 1.2-4.5-.2-4.5-2.5V11.8Z" fill="currentColor" />
          </svg>
        </button>

        <div className="absolute bottom-0.5 left-2 right-1 flex items-end gap-2">
          <span className="qyh-creative-video-time pointer-events-none flex h-6 shrink-0 items-center whitespace-nowrap text-[10px] font-semibold tabular-nums tracking-[0.01em] text-white/55" aria-hidden="true">
            {formatVideoTimestamp(currentTime)} / {formatVideoTimestamp(duration)}
          </span>
          <div
            className="qyh-creative-video-timeline pointer-events-auto relative h-6 min-w-0 flex-1"
            onPointerEnter={(event) => {
              setIsTimelinePreviewVisible(true);
              updateTimelineHover(event.currentTarget, event.clientX);
              ensureTimelinePreview();
            }}
            onPointerMove={(event) => updateTimelineHover(event.currentTarget, event.clientX)}
            onPointerLeave={() => setIsTimelinePreviewVisible(false)}
          >
            {isTimelinePreviewVisible && timelineHoverTime !== null ? (
              <div className="qyh-creative-video-scrub-preview pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 z-10 w-32 -translate-x-1/2 overflow-hidden rounded-[8px] border border-white/16 bg-[#15161a]/94 shadow-[0_12px_30px_rgba(0,0,0,.4)] backdrop-blur-md" aria-hidden="true">
                {closestTimelineFrame ? (
                  <img src={closestTimelineFrame.dataUrl} alt="" className="h-20 w-full bg-black object-cover" />
                ) : (
                  <div className="flex h-14 items-center justify-center bg-white/[.04]">
                    {isTimelinePreviewLoading ? <LoaderCircle className="h-4 w-4 animate-spin text-white/64" /> : <Video className="h-4 w-4 text-white/38" />}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-[9px] font-semibold tabular-nums text-white/74">
                  <span>{formatVideoTimestamp(timelineHoverTime)}</span>
                  {timelinePreview?.width && timelinePreview.height ? <span className="text-white/38">{timelinePreview.width}×{timelinePreview.height}</span> : null}
                </div>
              </div>
            ) : null}
            <progress
              ref={progressRef}
              aria-hidden="true"
              max={duration || 1}
              value={Math.min(currentTime, duration || 1)}
              className="qyh-creative-video-progress absolute left-0 top-1/2 h-1 w-full -translate-y-1/2"
            />
            <input
              ref={seekRef}
              type="range"
              aria-label={`调整 ${item.title} 的播放进度`}
              min={0}
              max={duration || 1}
              step={0.05}
              value={Math.min(currentTime, duration || 1)}
              aria-valuetext={`${formatVideoTimestamp(currentTime)} / ${formatVideoTimestamp(duration)}`}
              onChange={seekVideo}
              onFocus={() => {
                setIsTimelinePreviewVisible(true);
                setTimelineHoverTime(currentTime);
                ensureTimelinePreview();
              }}
              onBlur={() => setIsTimelinePreviewVisible(false)}
              className="qyh-creative-video-seek absolute inset-0 h-full w-full"
            />
          </div>
          <button
            type="button"
            aria-label={`${isDownloadingVideo ? "正在下载" : "下载"} ${cleanVideoOutputTitle(item.title)}`}
            disabled={isDownloadingVideo}
            onClick={(event) => {
              event.stopPropagation();
              void downloadVideo();
            }}
            className="qyh-creative-video-download-control group pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center text-white/60 transition-[color,transform] duration-200 hover:scale-110 hover:text-white/90 active:scale-95 disabled:cursor-wait disabled:opacity-70"
          >
            {isDownloadingVideo
              ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
              : <Download className="qyh-creative-video-download-icon h-5 w-5 transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />}
          </button>
        </div>
        {downloadError ? (
          <p role="alert" className="absolute bottom-12 right-2 z-20 max-w-[calc(100%-1rem)] rounded-[10px] bg-[#7f1d1d]/94 px-3 py-2 text-[10px] font-bold leading-4 text-white shadow-[0_8px_24px_rgba(0,0,0,.28)]">
            {downloadError}
          </p>
        ) : null}
      </div>
    </div>
  );
}

// 作图模式 10 张套图：每张强制采用不同的展示策略，与卖点排序阶段对应（1-3 核心价值 / 4-7 功能使用 / 8-10 细节信任）。
const mainImagePresentationStrategies = [
  "第 1 张 · 大场景品牌主视觉：产品作为主角置身于完整搭建的戏剧化场景中，用环境叙事、前景遮挡与纵深层次营造电影感；主标题以强烈的定制字排版压住画面，形成品牌 campaign 级的第一印象。",
  "第 2 张 · 真实使用情境叙事：以真人（或手部）与产品的互动瞬间为主体，交代“谁在什么场景怎么用”；环境道具与动作要有生活故事感，文案围绕使用感受与利益。",
  "第 3 张 · 编辑感图形版式：以强图形设计组织画面——大色块、几何切割、编辑排版网格，产品嵌入图形结构中，辅以编号、标签、短文案模块，像杂志内页一样有设计密度。",
  "第 4 张 · 人物动作演示：聚焦一个真实操作或使用的连续瞬间（安装、穿戴、开合、按压等），用动作与接触部位讲清功能，可用分步小序列或动作连续性强化演示感。",
  "第 5 张 · 对比式叙事：用左右、上下或前后对比结构表达“用了 vs 不用”“之前 vs 之后”或“普通方案 vs 本产品”，冲突要一眼可读，视觉重心放在差异本身。",
  "第 6 张 · 沉浸式环境氛围：把产品放进一个氛围浓烈、细节丰富的使用环境（空间、天气、光线、道具），产品融入画面但清晰可辨，用环境唤起拥有欲与场景联想。",
  "第 7 张 · 微距细节戏剧：用微距或特写镜头对准最能支撑卖点的局部（材质、工艺、结构、纹理），配戏剧化打光与浅景深，必要时用引导线或放大标注连接回整体。",
  "第 8 张 · 结构拆解与部件阵列：用分解图、爆炸图或部件阵列展示产品结构、配件组合或安装关系，配引线、标注与层次分明的部件排版，讲清“它由什么构成”。",
  "第 9 张 · 信息可视化表达：把尺寸、数据、容量、对比参数等信息做成有设计感的图表、比例参照或刻度系统，与产品实拍融合为一张信息图，让关键数字一目了然。",
  "第 10 张 · 全家福信任收束：以包装、配件与产品的完整组合为主体做收束构图，可用陈列式俯拍或阶梯式排列，配合品牌色与信任文案完成整套的最后一张。",
];

const modeConfigs: Record<ModeKey, { placeholder: string; action: string; uploadLabel: string }> = {
  视频: {
    placeholder: "上传产品图并填写目标平台与市场。例如：为墨西哥 TikTok Shop 生成 10 秒西语商品短视频。",
    action: "生成短视频",
    uploadLabel: "上传产品参考图，可上传多张",
  },
  主图: {
    placeholder: "选填：补充目标人群、风格或必须强调的信息；留空则 AI 直接分析产品图片并按展示顺序规划 10 张卖点图。",
    action: "开始制作",
    uploadLabel: "上传产品图，可上传正面、背面与细节图",
  },
  详情页: {
    placeholder: "上传完整产品资料，填写核心卖点、平台、市场和语言。例如：规划 10 张美区 Amazon 商品套图。",
    action: "规划整套图片",
    uploadLabel: "上传产品、包装、配件与尺寸资料",
  },
};

function CasePreview({ item, onClose }: { item: CaseItem; onClose: () => void }) {
  const [promptCopyState, setPromptCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const hasPrompt = Boolean(item.prompt.trim());
  const isPortraitVideo = Boolean(item.videoUrl && item.ratio === "9:16");
  const statusLabel = item.status === "failed"
    ? "生成失败"
    : item.status === "cancelled"
      ? "已取消"
      : item.status === "submitted"
        ? "生成中"
        : "已保存";

  useEffect(() => {
    if (promptCopyState === "idle") return;
    const timeoutId = window.setTimeout(() => setPromptCopyState("idle"), 1800);
    return () => window.clearTimeout(timeoutId);
  }, [promptCopyState]);

  const handleCopyPrompt = async () => {
    if (!hasPrompt) return;
    try {
      await copyTextWithFallback(item.prompt);
      setPromptCopyState("copied");
    } catch {
      setPromptCopyState("failed");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#08090c]/82 p-3 backdrop-blur-md sm:p-5" role="dialog" aria-modal="true" aria-labelledby="case-preview-title">
      <button type="button" aria-label="关闭预览" className="absolute inset-0" onClick={onClose} />
      <div className={`qyh-modal-motion qyh-case-preview relative grid max-h-[94dvh] w-full max-w-[1200px] overflow-y-auto rounded-[16px] border border-white/10 bg-[#15161a] shadow-[0_32px_110px_rgba(0,0,0,.62)] lg:h-[min(82dvh,760px)] lg:grid-cols-[minmax(0,1fr)_380px] lg:overflow-hidden ${isPortraitVideo ? "qyh-case-preview--portrait" : ""}`}>
        <div className="flex min-h-0 items-center justify-center overflow-hidden bg-[#111216] lg:h-full">
          {item.videoUrl ? (
            isCreativeVideoMode(item.mode) ? (
              <CreativeVideoPlayer key={item.id} item={item} exclusivePreview className={`${isPortraitVideo ? "aspect-[9/16]" : "aspect-video"} w-full lg:h-full lg:aspect-auto`} />
            ) : (
              <GeneratedVideo key={item.id} src={item.videoUrl} controls playsInline exclusivePreview className={`${isPortraitVideo ? "aspect-[9/16]" : "aspect-video"} w-full bg-[#111216] object-cover object-center lg:h-full lg:aspect-auto`} />
            )
          ) : item.source ? (
            <img src={item.source} alt={item.title} className="max-h-[78dvh] w-full object-contain lg:h-full lg:max-h-none" />
          ) : (
            <div className="flex min-h-72 w-full flex-col items-center justify-center gap-3 px-6 text-center text-white/44" role="status">
              {item.status === "submitted" ? <LoaderCircle className="h-7 w-7 animate-spin text-[#dfff73]" /> : <Video className="h-7 w-7" />}
              <p className="text-sm font-bold text-white/64">{statusLabel}</p>
              {item.error ? <p className="max-w-md text-xs leading-5 text-red-200/72">{getPublicVideoErrorMessage(item.error, "视频生成失败，请稍后重试。")}</p> : null}
            </div>
          )}
        </div>
        <aside className="relative border-t border-white/10 bg-[#17181d] px-5 py-5 text-white sm:px-6 sm:py-6 lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0">
          <button type="button" onClick={onClose} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[.06] text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7f64a]" aria-label="关闭预览">
            <X className="h-4 w-4" />
          </button>
          <p className="inline-flex rounded-full border border-white/10 bg-white/[.05] px-2.5 py-1 text-xs font-semibold text-white/55">{item.category || (item.videoUrl ? "视频" : "图片")}</p>
          <h2 id="case-preview-title" className="mt-3 pr-10 text-[22px] font-black leading-tight tracking-[-0.02em] text-white">{item.title}</h2>
          {item.videoUrl ? (
            <p className="mt-3 text-xs font-semibold leading-5 text-white/42">
              {[item.mode, item.model, item.duration, item.ratio, item.quality].filter(Boolean).join(" · ")}
            </p>
          ) : null}

          <section className="mt-6 border-y border-white/10 py-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-black text-white">视频提示词</h3>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                disabled={!hasPrompt}
                aria-live="polite"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border border-white/12 bg-white/[.06] px-3 text-xs font-bold text-white/72 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7f64a] disabled:cursor-not-allowed disabled:opacity-35"
              >
                {promptCopyState === "copied" ? <Check className="h-3.5 w-3.5 text-[#c7f64a]" /> : <Copy className="h-3.5 w-3.5" />}
                {promptCopyState === "copied" ? "已复制" : promptCopyState === "failed" ? "复制失败" : "复制"}
              </button>
            </div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white/68">{item.prompt || "暂无提示词"}</p>
          </section>

          <div className="mt-5">
            <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white/35">创作记录</h3>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-5"><dt className="text-white/38">模式</dt><dd className="text-right font-semibold text-white/68">{item.mode || (item.videoUrl ? "视频" : item.category || "图片")}</dd></div>
              {item.ratio ? <div className="flex justify-between gap-5"><dt className="text-white/38">画面比例</dt><dd className="text-right font-semibold text-white/68">{item.ratio}</dd></div> : null}
              <div className="flex justify-between gap-5"><dt className="text-white/38">状态</dt><dd className="text-right font-semibold text-[#dff79f]">{statusLabel}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}

export function QingyehuiDashboard({ identity, onLogout, onOpenChat, embedded = false, initialMode = "主图", launchDraft }: { identity: LoginIdentity; onLogout: () => void; onOpenChat: () => void; embedded?: boolean; initialMode?: ModeKey; launchDraft?: StudioLaunchDraft }) {
  useQyhMotion();
  const darkMode = useSystemDarkMode();
  const requestTaskTabAttention = useTaskTabAttention();
  const [page, setPage] = useState<PageKey>("home");
  const [mode, setMode] = useState<ModeKey>(initialMode);
  const [activePromptTab, setActivePromptTab] = useState<ModeKey | "工作流">(initialMode);
  const [selectedCase, setSelectedCase] = useState<CaseItem | null>(null);
  const [referenceImagesByMode, setReferenceImagesByMode] = useState<Record<ModeKey, ReferenceImage[]>>({
    视频: [],
    主图: [],
    详情页: [],
  });
  const [workflowProductImages, setWorkflowProductImages] = useState<ReferenceImage[]>([]);
  const [workflowStyleImages, setWorkflowStyleImages] = useState<ReferenceImage[]>([]);
  const [promptTextByMode, setPromptTextByMode] = useState<Record<ModeKey, string>>({
    视频: "",
    主图: "",
    详情页: "",
  });
  const [videoDraftSettings, setVideoDraftSettings] = useState<VideoDraftSettings>({ ...defaultVideoDraftSettings });
  const [customWorkflows, setCustomWorkflows] = useState<WorkflowProfile[]>(readLocalWorkflowProfiles);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState("");
  const [openWorkflowPicker, setOpenWorkflowPicker] = useState(false);
  // 默认一次生成 10 张电商主图（电商套图标准数量）
  const [workflowMainImageCount, setWorkflowMainImageCount] = useState(10);
  const [openWorkflowMainImageCount, setOpenWorkflowMainImageCount] = useState(false);
  const [mainImageCreativeMode, setMainImageCreativeMode] = useState<MainImageCreativeMode>("创意");
  const [replicateStyleImages, setReplicateStyleImages] = useState<ReferenceImage[]>([]);
  const [replicateProductImages, setReplicateProductImages] = useState<ReferenceImage[]>([]);
  const [isGeneratingMainImageReplication, setIsGeneratingMainImageReplication] = useState(false);
  const [mainImageReplicationProgress, setMainImageReplicationProgress] = useState({ completed: 0, total: 0 });
  const [mainImageReplicationError, setMainImageReplicationError] = useState("");
  const [latestMainImageReplicationImages, setLatestMainImageReplicationImages] = useState<CaseItem[]>([]);
  const [commercePlatform, setCommercePlatform] = useState<CommercePlatform>("amazon");
  const [openCommercePlatform, setOpenCommercePlatform] = useState(false);
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>("en");
  const [openOutputLanguage, setOpenOutputLanguage] = useState(false);
  // 批量下载工作流生成结果
  const [isDownloadingWorkflowImages, setIsDownloadingWorkflowImages] = useState(false);
  const [selectedCompletedVideoIds, setSelectedCompletedVideoIds] = useState<string[]>([]);
  const [isCompletedVideoSelectionMode, setIsCompletedVideoSelectionMode] = useState(false);
  const [isDownloadingVideos, setIsDownloadingVideos] = useState(false);
  const [videoDownloadProgress, setVideoDownloadProgress] = useState<{ completed: number; total: number } | null>(null);
  const [openVideoDownloadMenu, setOpenVideoDownloadMenu] = useState(false);
  const [videoDownloadMode, setVideoDownloadMode] = useState<"direct" | "archive" | null>(null);
  const [openMainImageCreativeMode, setOpenMainImageCreativeMode] = useState(false);
  const [openVideoSetting, setOpenVideoSetting] = useState<keyof VideoDraftSettings | null>(null);
  const [isGeneratingVideoDraft, setIsGeneratingVideoDraft] = useState(false);
  const [videoAnalysisTaskId, setVideoAnalysisTaskId] = useState<string | null>(null);
  const [videoAnalysisTaskPhase, setVideoAnalysisTaskPhase] = useState<"queued" | "analyzing" | null>(null);
  const [isAnalyzingMainImage, setIsAnalyzingMainImage] = useState(false);
  const [mainImageAnalysisError, setMainImageAnalysisError] = useState("");
  const [mainImageSellingPoints, setMainImageSellingPoints] = useState<MainImageSellingPoint[]>([]);
  const [mainImageMarketSource, setMainImageMarketSource] = useState<MainImageMarketSource | null>(null);
  const [mainImageVisualAnalysis, setMainImageVisualAnalysis] = useState<VisualWorkbenchAnalysis | null>(null);
  const [isMainImagePlanConfirmed, setIsMainImagePlanConfirmed] = useState(false);
  const [mainImageGeneratedAssets, setMainImageGeneratedAssets] = useState<MainImageGeneratedAsset[]>([]);
  const [mainImageGenerationTargetIndexes, setMainImageGenerationTargetIndexes] = useState<number[]>([]);
  const [mainImageGenerationErrors, setMainImageGenerationErrors] = useState<Record<number, string>>({});
  const [mainImageRevisionPrompts, setMainImageRevisionPrompts] = useState<Record<number, string>>({});
  const [selectedMainImageIndex, setSelectedMainImageIndex] = useState<number | null>(null);
  const [videoDraftError, setVideoDraftError] = useState("");
  const [replicateBlueprintText, setReplicateBlueprintText] = useState("");
  const [videoDraftVersions, setVideoDraftVersions] = useState<VideoDraftVersion[]>([]);
  const [videoDraftPageIndex, setVideoDraftPageIndex] = useState(0);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [videoDraftCopyState, setVideoDraftCopyState] = useState<VideoDraftCopyState | null>(null);
  const [videoRecords, setVideoRecords] = useState<CaseItem[]>([]);
  const [isGeneratingLibtvVideo, setIsGeneratingLibtvVideo] = useState(false);
  const [generatingDraftId, setGeneratingDraftId] = useState<string | null>(null);
  const [generatingDraftIds, setGeneratingDraftIds] = useState<string[]>([]);
  const [videoGenerationPlaceholders, setVideoGenerationPlaceholders] = useState<VideoGenerationPlaceholder[]>([]);
  const [videoGenerationBatches, setVideoGenerationBatches] = useState<VideoGenerationBatch<CaseItem>[]>([]);
  const [collapsedVideoGenerationBatchIds, setCollapsedVideoGenerationBatchIds] = useState<string[]>([]);
  const [areVideoDraftsCollapsed, setAreVideoDraftsCollapsed] = useState(false);
  const [cancellingVideoIds, setCancellingVideoIds] = useState<string[]>([]);
  const [retryingVideoIds, setRetryingVideoIds] = useState<string[]>([]);
  const [activeVideoBatchId, setActiveVideoBatchId] = useState<string | null>(null);
  const cancelledVideoBatchIdRef = useRef<string | null>(null);
  const [libtvVideoError, setLibtvVideoError] = useState("");
  const [latestWorkflowImages, setLatestWorkflowImages] = useState<CaseItem[]>([]);
  const [workflowGenerationProgress, setWorkflowGenerationProgress] = useState({ completed: 0, total: 0 });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // 画布模式选中具体画布后进入全屏编辑（折叠侧栏）
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);
  // 作品记录区筛选 tab：全部 / 图片 / 视频
  const [recordTab, setRecordTab] = useState<"全部" | "图片" | "视频">("全部");
  const [creativeDraftReady, setCreativeDraftReady] = useState(false);
  const [preferredVideoAction, setPreferredVideoAction] = useState<"script" | "generate">("generate");
  useStudioLaunchDraft(launchDraft, creativeDraftReady, (text, draft) => {
    setMode("视频");
    setActivePromptTab("视频");
    if (draft.referenceImages?.length) setReferenceImagesByMode(current => ({ ...current, 视频: [...current.视频, ...draft.referenceImages!.filter(image => !current.视频.some(existing => existing.id === image.id)).map(image => ({ ...image, url: image.dataUrl, processingStatus: "ready" as const }))] }));
    if (text.trim()) setPromptTextByMode(current => ({ ...current, 视频: text }));
    if (draft.videoSettings) setVideoDraftSettings(current => ({ ...current, ...draft.videoSettings, mode: draft.videoAction ? "creative" : current.mode }));
    setPreferredVideoAction(draft.videoAction ?? "generate");
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replicateStyleInputRef = useRef<HTMLInputElement | null>(null);
  const replicateMainImageProductInputRef = useRef<HTMLInputElement | null>(null);
  const replicateVideoInputRef = useRef<HTMLInputElement | null>(null);
  const replicateProductInputRef = useRef<HTMLInputElement | null>(null);
  const workflowProductInputRef = useRef<HTMLInputElement | null>(null);
  const workflowStyleInputRef = useRef<HTMLInputElement | null>(null);
  const videoSettingsRef = useRef<HTMLDivElement | null>(null);
  const videoDownloadMenuRef = useRef<HTMLDivElement | null>(null);
  const referenceUrlsRef = useRef<string[]>([]);
  const mainImageSequenceIdRef = useRef("");
  const mainImageGenerationTargetsRef = useRef<Set<number>>(new Set());
  const videoDraftSessionReadyRef = useRef(false);
  const handledVideoAnalysisTaskIdsRef = useRef(new Set<string>());
  const mainImageSequenceSettingsRef = useRef<{
    platformLabel: string;
    languagePromptLabel: string;
    language: OutputLanguage;
    creativeRequirement: string;
    productReferences: ReferenceImage[];
    visualAnalysis: VisualWorkbenchAnalysis | null;
  }>({ platformLabel: "", languagePromptLabel: "", language: "en", creativeRequirement: "", productReferences: [], visualAnalysis: null });
  const activeModeConfig = activePromptTab === "工作流" ? modeConfigs.详情页 : modeConfigs[mode];
  const referenceImages = referenceImagesByMode[mode];
  const promptText = promptTextByMode[mode];
  const isWorkflowTab = activePromptTab === "工作流";
  const isReplicateMainImageMode = mode === "主图" && mainImageCreativeMode === "复刻";
  const isAmazonTarget = commercePlatform === "amazon";
  const isReplicateVideoMode = mode === "视频" && videoDraftSettings.mode === "replicate";
  const replicateVideoReference = isReplicateVideoMode
    ? referenceImages.find((image) => image.mimeType?.startsWith("video/"))
    : undefined;
  const replicateProductReferenceItems = isReplicateVideoMode
    ? referenceImages.filter((image) => image.mimeType?.startsWith("image/"))
    : [];
  const replicateInputsProcessing = isReplicateVideoMode && referenceImages.some((image) => image.processingStatus === "processing");
  const replicateInputsReady = Boolean(
    replicateVideoReference?.processingStatus === "ready"
    && replicateVideoReference.referenceId
    && (replicateVideoReference.frameDataUrls?.length ?? 0) >= 6
    && replicateProductReferenceItems.some((image) => image.processingStatus === "ready" && image.dataUrl),
  );
  const uploadAccept = isReplicateVideoMode ? `video/*,${imageUploadAccept}` : imageUploadAccept;
  const activeUploadLabel = isReplicateVideoMode ? "上传复刻视频和需要复刻的产品图片" : activeModeConfig.uploadLabel;
  const activeDraft = videoDraftVersions.find((draft) => draft.id === activeDraftId) ?? null;
  const videoDraftPageCount = Math.max(1, Math.ceil(videoDraftVersions.length / videoDraftPageSize));
  const visibleVideoDrafts = getVideoDraftPage(videoDraftVersions, videoDraftPageIndex);
  const selectableVisibleVideoDrafts = visibleVideoDrafts.filter((draft) => !draft.confirmed);
  const areAllVisibleVideoDraftsSelected = selectableVisibleVideoDrafts.length > 0
    && selectableVisibleVideoDrafts.every((draft) => draft.selected);
  const pendingVideoGenerationBatch: VideoGenerationBatch<VideoGenerationPlaceholder> | null = videoGenerationPlaceholders.length
    ? {
        id: activeVideoBatchId ?? "pending-video-generation",
        draftPageIndex: getVideoDraftBatchPageIndex(videoGenerationPlaceholders[0]?.draftId, videoDraftPageSize),
        createdAt: Number.MAX_SAFE_INTEGER,
        videos: videoGenerationPlaceholders,
      }
    : null;
  const displayedVideoGenerationBatches: Array<VideoGenerationBatch<CaseItem | VideoGenerationPlaceholder>> = [
    ...videoGenerationBatches,
    ...(pendingVideoGenerationBatch ? [pendingVideoGenerationBatch] : []),
  ];
  const displayedVideoGenerations = displayedVideoGenerationBatches.flatMap((batch) => batch.videos);
  const allVideoGenerationRecords = videoGenerationBatches.flatMap((batch) => batch.videos);
  const latestVideoGenerationBatch = videoGenerationBatches.at(-1) ?? null;
  const completedLibtvVideos = allVideoGenerationRecords.filter((item) => Boolean(item.videoUrl));
  const completedLibtvVideoIds = completedLibtvVideos.map((item) => String(item.id));
  const completedLibtvVideoIdsKey = completedLibtvVideoIds.join("|");
  const selectedCompletedVideos = completedLibtvVideos.filter((item) => selectedCompletedVideoIds.includes(String(item.id)));
  const areAllCompletedVideosSelected = completedLibtvVideoIds.length > 0
    && completedLibtvVideoIds.every((id) => selectedCompletedVideoIds.includes(id));

  useEffect(() => {
    const availableIds = new Set(completedLibtvVideoIds);
    setSelectedCompletedVideoIds((current) => {
      const next = current.filter((id) => availableIds.has(id));
      return next.length === current.length ? current : next;
    });
  // The stable key makes the effect respond only when the available ID set changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedLibtvVideoIdsKey]);

  useEffect(() => {
    if (completedLibtvVideos.length) return;
    setIsCompletedVideoSelectionMode(false);
    setSelectedCompletedVideoIds([]);
    setOpenVideoDownloadMenu(false);
  }, [completedLibtvVideos.length]);

  useEffect(() => {
    if (!openVideoDownloadMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!videoDownloadMenuRef.current?.contains(event.target as Node)) setOpenVideoDownloadMenu(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenVideoDownloadMenu(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openVideoDownloadMenu]);
  const selectedWorkflow = customWorkflows.find((workflow) => workflow.id === selectedWorkflowId) ?? null;
  const commercePlatformLabel = commercePlatformOptions.find((option) => option.value === commercePlatform)?.label ?? "Amazon";
  const selectedOutputLanguage = outputLanguageOptions.find((option) => option.value === outputLanguage) ?? outputLanguageOptions[0];
  const outputLanguagePromptLabel = `${selectedOutputLanguage.label}（${selectedOutputLanguage.nativeLabel}）`;
  const currentMainImageAsset = mainImageGeneratedAssets.at(-1) ?? null;
  const mainImageGenerationTargetIndex = mainImageGenerationTargetIndexes[0] ?? null;
  const displayedMainImageIndex = selectedMainImageIndex ?? mainImageGenerationTargetIndex ?? currentMainImageAsset?.index ?? 0;
  const displayedMainImageAsset = mainImageGeneratedAssets.find((asset) => asset.index === displayedMainImageIndex) ?? null;
  const displayedMainImagePoint = mainImageSellingPoints[displayedMainImageIndex] ?? null;
  const displayedMainImageGenerationError = mainImageGenerationErrors[displayedMainImageIndex] ?? "";
  const mainImageRevisionPrompt = mainImageRevisionPrompts[displayedMainImageIndex] ?? "";
  const isDisplayedMainImageGenerating = mainImageGenerationTargetIndexes.includes(displayedMainImageIndex);
  const hasNextDisplayedMainImageAsset = displayedMainImageIndex < 9 && mainImageGeneratedAssets.some((asset) => asset.index === displayedMainImageIndex + 1);
  const isMainImageSequenceComplete = mainImageGeneratedAssets.length === 10 && mainImageGeneratedAssets.every((asset) => asset.confirmed);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(creativeDraftStorageKey);
        if (!saved) return;
        const draft = JSON.parse(saved) as {
          promptTextByMode?: Partial<Record<ModeKey, string>>;
          videoDraftSettings?: Partial<VideoDraftSettings>;
          mode?: ModeKey;
          workflowMainImageCount?: number;
          mainImageCreativeMode?: string;
          commercePlatform?: string;
          outputLanguage?: string;
        };

        if (draft.promptTextByMode) {
          setPromptTextByMode((current) => ({
            视频: typeof draft.promptTextByMode?.视频 === "string" ? draft.promptTextByMode.视频 : current.视频,
            主图: typeof draft.promptTextByMode?.主图 === "string" ? draft.promptTextByMode.主图 : current.主图,
            详情页: typeof draft.promptTextByMode?.详情页 === "string" ? draft.promptTextByMode.详情页 : current.详情页,
          }));
        }
        if (draft.videoDraftSettings) setVideoDraftSettings((current) => ({ ...current, ...draft.videoDraftSettings }));
        setActivePromptTab(initialMode);
        setMode(initialMode);
        if (typeof draft.workflowMainImageCount === "number") setWorkflowMainImageCount(Math.max(1, Math.min(10, Math.floor(draft.workflowMainImageCount))));
        if (draft.mainImageCreativeMode === "创意" || draft.mainImageCreativeMode === "复刻") setMainImageCreativeMode(draft.mainImageCreativeMode);
        if (commercePlatformOptions.some((option) => option.value === draft.commercePlatform)) {
          setCommercePlatform(draft.commercePlatform as CommercePlatform);
        }
        if (outputLanguageOptions.some((option) => option.value === draft.outputLanguage)) {
          setOutputLanguage(draft.outputLanguage as OutputLanguage);
        }
      } catch {
        window.localStorage.removeItem(creativeDraftStorageKey);
      } finally {
        setCreativeDraftReady(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [initialMode]);

  useEffect(() => {
    if (!creativeDraftReady) return;
    try {
      window.localStorage.setItem(
        creativeDraftStorageKey,
        JSON.stringify({ promptTextByMode, videoDraftSettings, mode, activePromptTab, workflowMainImageCount, mainImageCreativeMode, commercePlatform, outputLanguage }),
      );
    } catch {
      // quota 超限或隐私模式，静默忽略
    }
  }, [activePromptTab, commercePlatform, creativeDraftReady, mainImageCreativeMode, mode, outputLanguage, promptTextByMode, videoDraftSettings, workflowMainImageCount]);

  useEffect(() => {
    let cancelled = false;
    let ownershipChannel: BroadcastChannel | null = null;

    const hydrateWindowVideoState = async () => {
      try {
        const windowSession = await claimIndependentVideoAnalysisWindow();
        ownershipChannel = windowSession.channel;
        if (cancelled) {
          ownershipChannel?.close();
          return;
        }
        if (windowSession.inheritedTaskMustBeCleared) {
          window.sessionStorage.removeItem(videoAnalysisTaskSessionStorageKey);
        }

        const savedDraftState = window.sessionStorage.getItem(videoDraftSessionStorageKey);
        if (savedDraftState) {
          const parsed = JSON.parse(savedDraftState) as {
            versions?: VideoDraftVersion[];
            pageIndex?: number;
            activeDraftId?: string | null;
            generationBatches?: VideoGenerationBatch<CaseItem>[];
            collapsedGenerationBatchIds?: string[];
            replicateBlueprintText?: string;
          };
          const versions = Array.isArray(parsed.versions)
            ? parsed.versions.filter((draft) => (
                draft
                && typeof draft.id === "string"
                && typeof draft.title === "string"
                && typeof draft.content === "string"
              )).slice(0, 100).map((draft) => ({
                id: draft.id,
                title: draft.title,
                content: draft.content,
                selected: Boolean(draft.selected),
                confirmed: Boolean(draft.confirmed),
              }))
            : [];
          if (versions.length) {
            const maximumPageIndex = Math.max(0, Math.ceil(versions.length / videoDraftPageSize) - 1);
            setVideoDraftVersions(versions);
            setVideoDraftPageIndex(Math.max(0, Math.min(maximumPageIndex, Math.floor(Number(parsed.pageIndex) || 0))));
            setActiveDraftId(typeof parsed.activeDraftId === "string" && versions.some((draft) => draft.id === parsed.activeDraftId)
              ? parsed.activeDraftId
              : null);
          }
          if (typeof parsed.replicateBlueprintText === "string") {
            setReplicateBlueprintText(parsed.replicateBlueprintText.slice(0, 20_000));
          }
          const generationBatches = Array.isArray(parsed.generationBatches)
            ? parsed.generationBatches.filter((batch) => (
                batch
                && typeof batch.id === "string"
                && typeof batch.createdAt === "number"
                && Array.isArray(batch.videos)
              )).slice(0, 20).map((batch) => ({
                id: batch.id,
                draftPageIndex: typeof batch.draftPageIndex === "number" ? batch.draftPageIndex : null,
                createdAt: batch.createdAt,
                videos: batch.videos.slice(0, 10),
              }))
            : [];
          if (generationBatches.length) {
            setVideoGenerationBatches(generationBatches);
            const availableBatchIds = new Set(generationBatches.map((batch) => batch.id));
            setCollapsedVideoGenerationBatchIds(Array.isArray(parsed.collapsedGenerationBatchIds)
              ? parsed.collapsedGenerationBatchIds.filter((id): id is string => typeof id === "string" && availableBatchIds.has(id))
              : []);
          }
        }

        const savedTaskId = window.sessionStorage.getItem(videoAnalysisTaskSessionStorageKey)?.trim();
        if (savedTaskId?.startsWith("video-analysis-")) {
          setVideoAnalysisTaskId(savedTaskId);
          setVideoAnalysisTaskPhase("queued");
          setIsGeneratingVideoDraft(true);
        }
      } catch {
        window.sessionStorage.removeItem(videoDraftSessionStorageKey);
        window.sessionStorage.removeItem(videoAnalysisTaskSessionStorageKey);
      } finally {
        videoDraftSessionReadyRef.current = true;
      }
    };

    void hydrateWindowVideoState();
    return () => {
      cancelled = true;
      ownershipChannel?.close();
    };
  }, []);

  useEffect(() => {
    if (!videoDraftSessionReadyRef.current) return;
    try {
      window.sessionStorage.setItem(videoDraftSessionStorageKey, JSON.stringify({
        versions: videoDraftVersions,
        pageIndex: videoDraftPageIndex,
        activeDraftId,
        generationBatches: videoGenerationBatches,
        collapsedGenerationBatchIds: collapsedVideoGenerationBatchIds,
        replicateBlueprintText,
      }));
    } catch {
      // Session storage can be unavailable in strict privacy modes.
    }
  }, [activeDraftId, collapsedVideoGenerationBatchIds, replicateBlueprintText, videoDraftPageIndex, videoDraftVersions, videoGenerationBatches]);

  useEffect(() => {
    if (!videoAnalysisTaskId) return undefined;
    let stopped = false;
    let finished = false;
    let timeoutId: number | undefined;
    let requestController: AbortController | undefined;
    let consecutiveFailures = 0;

    const finishTask = () => {
      finished = true;
      try {
        if (window.sessionStorage.getItem(videoAnalysisTaskSessionStorageKey) === videoAnalysisTaskId) {
          window.sessionStorage.removeItem(videoAnalysisTaskSessionStorageKey);
        }
      } catch {
        // The server task is already complete; storage cleanup is best effort.
      }
      setVideoAnalysisTaskId(null);
      setVideoAnalysisTaskPhase(null);
      setIsGeneratingVideoDraft(false);
    };

    const pollTask = async () => {
      requestController = new AbortController();
      try {
        const response = await fetch(`/api/video-analysis?id=${encodeURIComponent(videoAnalysisTaskId)}`, {
          cache: "no-store",
          signal: requestController.signal,
        });
        const data = await response.json().catch(() => ({})) as { task?: VideoAnalysisTaskState; error?: string };
        if (!response.ok || !data.task) {
          if (response.status === 404) {
            setVideoDraftError(data.error || "没有找到后台分析任务，请重新点击制作脚本。");
            finishTask();
            return;
          }
          throw new Error(data.error || "读取后台分析进度失败。");
        }
        if (stopped) return;
        consecutiveFailures = 0;
        setVideoDraftError((current) => current === videoAnalysisReconnectMessage ? "" : current);
        const task = data.task;
        if (task.status === "queued" || task.status === "analyzing") {
          setVideoAnalysisTaskPhase(task.status);
          setIsGeneratingVideoDraft(true);
          return;
        }
        if (task.status === "failed") {
          setVideoDraftError(task.error || "视频脚本分析失败，请重新尝试。");
          finishTask();
          return;
        }
        if (task.status === "completed") {
          if (handledVideoAnalysisTaskIdsRef.current.has(task.id)) {
            finishTask();
            return;
          }
          try {
            const versions = parseVideoDraftVersions(task.resultText ?? "", task.context.startIndex);
            if (versions.length !== 10) throw new Error(`本次只解析到 ${versions.length} 个版本，需要完整返回 10 个版本，请再试一次。`);
            handledVideoAnalysisTaskIdsRef.current.add(task.id);
            const incomingIds = new Set(versions.map((version) => version.id));
            setVideoDraftVersions((current) => task.context.append
              ? [...current.filter((version) => !incomingIds.has(version.id)), ...versions]
              : versions);
            setVideoDraftPageIndex(Math.floor(task.context.startIndex / videoDraftPageSize));
            setAreVideoDraftsCollapsed(false);
            setActiveDraftId(null);
            if (task.blueprintText?.trim()) setReplicateBlueprintText(task.blueprintText.trim());
            setVideoDraftError("");
            requestTaskTabAttention();
          } catch (error) {
            setVideoDraftError(error instanceof Error ? error.message : "视频脚本分析结果无法读取，请重新尝试。");
          }
          finishTask();
        }
      } catch {
        if (stopped || requestController?.signal.aborted) return;
        consecutiveFailures += 1;
        if (consecutiveFailures >= 3) setVideoDraftError(videoAnalysisReconnectMessage);
      } finally {
        if (!stopped && !finished) timeoutId = window.setTimeout(() => void pollTask(), 2_000);
      }
    };

    void pollTask();
    return () => {
      stopped = true;
      requestController?.abort();
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [requestTaskTabAttention, videoAnalysisTaskId]);

  useEffect(() => {
    if (page !== "home") return;
    const homeMode = activePromptTab === "工作流" ? "详情页" : activePromptTab;
    if (mode !== homeMode) setMode(homeMode);
  }, [activePromptTab, mode, page]);

  const selectHomeMode = (nextMode: ModeKey) => {
    setActivePromptTab(nextMode);
    setMode(nextMode);
    setOpenVideoSetting(null);
    setOpenWorkflowMainImageCount(false);
    setOpenMainImageCreativeMode(false);
    setOpenCommercePlatform(false);
    setOpenOutputLanguage(false);
  };

  const handleHomeModeKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") nextIndex = (index + 1) % modeOptions.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + modeOptions.length) % modeOptions.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = modeOptions.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    const nextMode = modeOptions[nextIndex];
    selectHomeMode(nextMode);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-workspace-mode="${nextMode}"]`)?.focus();
    });
  };

  const setPromptText = (value: string) => {
    setPromptTextByMode((current) => ({ ...current, [mode]: value }));
  };

  const updateVideoDraftSetting = (key: keyof VideoDraftSettings, value: string) => {
    if (key === "mode" && videoDraftSettings.mode !== value) {
      setVideoDraftVersions([]);
      setVideoDraftPageIndex(0);
      setActiveDraftId(null);
      setVideoDraftError("");
      setReplicateBlueprintText("");
      setLibtvVideoError("");
      setAreVideoDraftsCollapsed(false);
    }
    setVideoDraftSettings((current) => key === "model" ? { ...current, ...adaptVideoModelSettings(value, current) } : { ...current, [key]: value });
  };

  const getVideoSettingLabel = (key: keyof VideoDraftSettings) =>
    (getVideoModelSettingOptions(videoDraftSettings.model, key) ?? videoDraftSettingOptions[key]).find((option) => option.value === videoDraftSettings[key])?.label ?? videoDraftSettings[key];

  useEffect(() => {
    return () => {
      referenceUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      referenceUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!openVideoSetting && !openWorkflowMainImageCount && !openMainImageCreativeMode && !openCommercePlatform && !openOutputLanguage) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (!videoSettingsRef.current?.contains(event.target as Node)) {
        setOpenVideoSetting(null);
        setOpenWorkflowMainImageCount(false);
        setOpenMainImageCreativeMode(false);
        setOpenCommercePlatform(false);
        setOpenOutputLanguage(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenVideoSetting(null);
        setOpenWorkflowMainImageCount(false);
        setOpenMainImageCreativeMode(false);
        setOpenCommercePlatform(false);
        setOpenOutputLanguage(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openCommercePlatform, openMainImageCreativeMode, openOutputLanguage, openVideoSetting, openWorkflowMainImageCount]);

  useEffect(() => {
    let cancelled = false;

    const loadVideoRecords = async () => {
      try {
        const [videoResponse, creativeResponse] = await Promise.all([
          fetch("/api/libtv/video", { cache: "no-store" }),
          fetch("/api/creative-records", { cache: "no-store" }),
        ]);
        const [videoData, creativeData] = await Promise.all([videoResponse.json(), creativeResponse.json()]);
        if (!cancelled) {
          const videoItems = Array.isArray(videoData.records) ? (videoData.records as CaseItem[]) : [];
          const creativeItems = Array.isArray(creativeData.records) ? (creativeData.records as CaseItem[]) : [];
          setVideoRecords([...creativeItems, ...videoItems]);
        }
      } catch {
        if (!cancelled) setVideoRecords([]);
      }
    };

    void loadVideoRecords();

    return () => {
      cancelled = true;
    };
  }, []);

  const pendingLibtvVideoIds = allVideoGenerationRecords
    .filter((item) => item.status === "submitted")
    .map((item) => String(item.id))
    .sort()
    .join("|");

  useEffect(() => {
    if (!pendingLibtvVideoIds) return undefined;
    let cancelled = false;
    let timeoutId: number | undefined;
    const abortController = new AbortController();
    const trackedIds = new Set(pendingLibtvVideoIds.split("|").filter(Boolean));

    const refreshSubmittedVideo = async () => {
      try {
        const query = encodeURIComponent([...trackedIds].join(","));
        const response = await fetch(`/api/libtv/video?ids=${query}`, {
          cache: "no-store",
          signal: abortController.signal,
        });
        const data = await response.json();
        if (!response.ok || cancelled || !Array.isArray(data.records)) return;

        const refreshedItems = data.records as VideoPollingUpdate[];
        setVideoRecords((current) => reconcileVideoPollingUpdates(current, refreshedItems));
        setVideoGenerationBatches((current) => current.map((batch) => ({
          ...batch,
          videos: reconcileVideoPollingUpdates(batch.videos, refreshedItems),
        })));

        const completedItems = refreshedItems.filter((item) => (
          trackedIds.has(String(item.id))
          && item.status === "completed"
          && Boolean(item.videoUrl)
        ));
        if (completedItems.length) requestTaskTabAttention();

        const failedItems = refreshedItems.filter((item) => trackedIds.has(String(item.id)) && item.status === "failed");
        if (failedItems.length) {
          const failedDraftIds = new Set(failedItems.map((item) => item.draftId).filter((draftId): draftId is string => Boolean(draftId)));
          if (failedDraftIds.size) {
            setVideoDraftVersions((current) => current.map((draft) =>
              failedDraftIds.has(draft.id) ? { ...draft, selected: false, confirmed: false } : draft,
            ));
          }
          const failureReasons = [...new Set(failedItems.map((item) => getPublicVideoErrorMessage(item.error, `${item.title} 生成失败`)))];
          setLibtvVideoError(`${failedItems.length} 个视频生成失败：${failureReasons.slice(0, 2).join("；")}`);
        }
      } catch {
        // Keep the submitted record visible; the next polling pass can recover.
      } finally {
        if (!cancelled) timeoutId = window.setTimeout(() => void refreshSubmittedVideo(), 10_000);
      }
    };

    void refreshSubmittedVideo();
    return () => {
      cancelled = true;
      abortController.abort();
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [pendingLibtvVideoIds, requestTaskTabAttention]);

  useEffect(() => {
    let cancelled = false;

    const loadCustomWorkflows = async () => {
      try {
        const response = await fetch("/api/workspace", { cache: "no-store" });
        const data = await response.json();
        if (cancelled) return;

        const customPersonas = normalizeWorkflowProfiles(data?.customPersonas);
        if (Array.isArray(data?.customPersonas) && (data?.customPersonasReady === true || customPersonas.length > 0)) {
          setCustomWorkflows(customPersonas);
          setSelectedWorkflowId((current) => (customPersonas.some((workflow) => workflow.id === current) ? current : customPersonas[0]?.id ?? ""));
          return;
        }

        const localProfiles = readLocalWorkflowProfiles();
        setCustomWorkflows(localProfiles);
        setSelectedWorkflowId((current) => (localProfiles.some((workflow) => workflow.id === current) ? current : localProfiles[0]?.id ?? ""));
      } catch {
        if (cancelled) return;
        const localProfiles = readLocalWorkflowProfiles();
        setCustomWorkflows(localProfiles);
        setSelectedWorkflowId((current) => (localProfiles.some((workflow) => workflow.id === current) ? current : localProfiles[0]?.id ?? ""));
      }
    };

    void loadCustomWorkflows();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleReferenceUpload = async (event: ChangeEvent<HTMLInputElement>, uploadType: "image" | "video" = "image") => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selectedFiles.length === 0) return;
    const uploadMode = mode;
    const replicateModeAtUpload = isReplicateVideoMode;
    let uploadNotice = "";
    let files = uploadType === "video" ? selectedFiles.slice(0, 1) : selectedFiles.filter((file) => file.type.startsWith("image/"));

    if (uploadType === "video") {
      const validationError = getReplicateVideoValidationError(files[0]);
      if (validationError) {
        setVideoDraftError(validationError);
        return;
      }
    }

    if (replicateModeAtUpload && uploadType === "image") {
      const existingProductCount = referenceImages.filter((image) => image.mimeType?.startsWith("image/")).length;
      const remainingSlots = Math.max(0, maxReplicateProductImages - existingProductCount);
      if (remainingSlots === 0) {
        setVideoDraftError(`替换产品图最多上传 ${maxReplicateProductImages} 张，请先删除不需要的图片。`);
        return;
      }
      files = files.slice(0, remainingSlots);
      if (selectedFiles.length > files.length) {
        uploadNotice = `已保留前 ${files.length} 张，替换产品图最多支持 ${maxReplicateProductImages} 张。`;
      }
    }
    if (files.length === 0) {
      setVideoDraftError(uploadType === "video" ? "请选择有效的视频文件。" : "请选择 JPG、PNG、WebP 或 GIF 图片。");
      return;
    }

    if (uploadType === "video") {
      const previousVideos = referenceImages.filter((image) => image.mimeType?.startsWith("video/"));
      previousVideos.forEach((image) => {
        URL.revokeObjectURL(image.url);
        referenceUrlsRef.current = referenceUrlsRef.current.filter((url) => url !== image.url);
        if (image.referenceId) {
          void fetch(`/api/video-references?id=${encodeURIComponent(image.referenceId)}`, { method: "DELETE" }).catch(() => undefined);
        }
      });
      setReplicateBlueprintText("");
      setVideoDraftVersions([]);
      setActiveDraftId(null);
    }
    setVideoDraftError(uploadNotice);
    setLibtvVideoError("");

    const uploadedImages = files.map((file, index) => {
      const url = URL.createObjectURL(file);
      referenceUrlsRef.current.push(url);
      const extension = file.name.split(".").pop()?.toLowerCase();
      const mimeType = file.type || (uploadType === "video"
        ? extension === "mov" ? "video/quicktime" : extension === "webm" ? "video/webm" : extension === "m4v" ? "video/x-m4v" : "video/mp4"
        : "image/jpeg");
      return {
        id: `${file.name}-${file.lastModified}-${Date.now()}-${index}`,
        name: file.name,
        url,
        mimeType,
        sizeBytes: file.size,
        processingStatus: "processing" as const,
      } satisfies ReferenceImage;
    });

    setReferenceImagesByMode((current) => ({
      ...current,
      [uploadMode]: replicateModeAtUpload
        ? (() => {
            const hasNewVideo = uploadType === "video";
            const preserved = hasNewVideo ? current[uploadMode].filter((image) => !image.mimeType?.startsWith("video/")) : current[uploadMode];
            const next = [...preserved, ...uploadedImages];
            const videos = next.filter((image) => image.mimeType?.startsWith("video/")).slice(-1);
            const productImages = next.filter((image) => image.mimeType?.startsWith("image/")).slice(0, maxReplicateProductImages);
            return [...videos, ...productImages];
          })()
        : [...current[uploadMode], ...uploadedImages],
    }));

    void Promise.allSettled(uploadedImages.map(async (image, index) => {
      const file = files[index]!;
      if (uploadType !== "video") {
        return { id: image.id, dataUrl: await readDashboardReferenceImageAsDataUrl(file) };
      }

      const [staged, extracted] = await Promise.allSettled([
        stageDashboardVideoReference(file),
        extractDashboardVideoFrames(file),
      ]);
      if (staged.status === "rejected" || extracted.status === "rejected") {
        if (staged.status === "fulfilled") {
          void fetch(`/api/video-references?id=${encodeURIComponent(staged.value.referenceId)}`, { method: "DELETE" }).catch(() => undefined);
        }
        const cause = staged.status === "rejected" ? staged.reason : extracted.status === "rejected" ? extracted.reason : null;
        throw cause instanceof Error ? cause : new Error("参考视频处理失败，请重新上传。");
      }
      return {
        id: image.id,
        referenceId: staged.value.referenceId,
        sizeBytes: staged.value.sizeBytes,
        frameDataUrls: extracted.value.frameDataUrls,
        frameTimesSeconds: extracted.value.frameTimesSeconds,
        durationSeconds: extracted.value.durationSeconds,
      };
    })).then((settledImages) => {
      const processedImages = settledImages.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const failedImages = settledImages.flatMap((result, index) => result.status === "rejected"
        ? [{ id: uploadedImages[index]!.id, error: result.reason instanceof Error ? result.reason.message : "素材处理失败，请重新上传。" }]
        : []);
      setReferenceImagesByMode((current) => ({
        ...current,
        [uploadMode]: current[uploadMode].map((image) => {
          const processed = processedImages.find((item) => item.id === image.id);
          if (processed) return { ...image, ...processed, processingStatus: "ready" as const, processingError: undefined };
          const failed = failedImages.find((item) => item.id === image.id);
          return failed ? { ...image, processingStatus: "error" as const, processingError: failed.error } : image;
        }),
      }));
      if (failedImages.length) {
        setVideoDraftError(`${failedImages[0]!.error} 删除失败素材后可重新上传。`);
      }
    });
  };

  const handleWorkflowImageUpload = (event: ChangeEvent<HTMLInputElement>, target: "product" | "style") => {
    const files = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;

    const uploadedImages = files.map((file, index) => {
      const url = URL.createObjectURL(file);
      referenceUrlsRef.current.push(url);
      return {
        id: `workflow-${target}-${file.name}-${file.lastModified}-${Date.now()}-${index}`,
        name: file.name,
        url,
        mimeType: file.type,
      } satisfies ReferenceImage;
    });
    const updateTarget = target === "product" ? setWorkflowProductImages : setWorkflowStyleImages;
    updateTarget((current) => [...current, ...uploadedImages].slice(0, 10));
    event.target.value = "";

    void Promise.all(
      uploadedImages.map(async (image, index) => ({
        id: image.id,
        dataUrl: await readDashboardReferenceImageAsDataUrl(files[index]),
      })),
    )
      .then((processedImages) => {
        updateTarget((current) =>
          current.map((image) => {
            const processed = processedImages.find((item) => item.id === image.id);
            return processed ? { ...image, dataUrl: processed.dataUrl } : image;
          }),
        );
      })
      .catch(() => {
        // Object URL previews remain available if a background read fails.
      });
  };

  const removeWorkflowImage = (id: string, target: "product" | "style") => {
    const items = target === "product" ? workflowProductImages : workflowStyleImages;
    const image = items.find((item) => item.id === id);
    if (image) {
      URL.revokeObjectURL(image.url);
      referenceUrlsRef.current = referenceUrlsRef.current.filter((url) => url !== image.url);
    }

    const updateTarget = target === "product" ? setWorkflowProductImages : setWorkflowStyleImages;
    updateTarget((current) => current.filter((item) => item.id !== id));
  };

  const handleMainImageReplicateUpload = (event: ChangeEvent<HTMLInputElement>, target: "style" | "product") => {
    const files = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;

    const uploadedImages = files.map((file, index) => {
      const url = URL.createObjectURL(file);
      referenceUrlsRef.current.push(url);
      return {
        id: `main-image-replicate-${target}-${file.name}-${file.lastModified}-${Date.now()}-${index}`,
        name: file.name,
        url,
        mimeType: file.type,
      } satisfies ReferenceImage;
    });
    const updateTarget = target === "style" ? setReplicateStyleImages : setReplicateProductImages;
    const maxFiles = target === "style" ? 10 : 4;
    updateTarget((current) => [...current, ...uploadedImages].slice(0, maxFiles));
    setLatestMainImageReplicationImages([]);
    setMainImageReplicationError("");
    setMainImageReplicationProgress({ completed: 0, total: 0 });
    event.target.value = "";

    void Promise.all(
      uploadedImages.map(async (image, index) => ({
        id: image.id,
        dataUrl: await readDashboardReferenceImageAsDataUrl(files[index]),
      })),
    )
      .then((processedImages) => {
        updateTarget((current) =>
          current.map((image) => {
            const processed = processedImages.find((item) => item.id === image.id);
            return processed ? { ...image, dataUrl: processed.dataUrl } : image;
          }),
        );
      })
      .catch(() => {
        // Object URL previews remain available if a background read fails.
      });
  };

  const removeMainImageReplicateImage = (id: string, target: "style" | "product") => {
    const items = target === "style" ? replicateStyleImages : replicateProductImages;
    const image = items.find((item) => item.id === id);
    if (image) {
      URL.revokeObjectURL(image.url);
      referenceUrlsRef.current = referenceUrlsRef.current.filter((url) => url !== image.url);
    }

    const updateTarget = target === "style" ? setReplicateStyleImages : setReplicateProductImages;
    updateTarget((current) => current.filter((item) => item.id !== id));
    setLatestMainImageReplicationImages([]);
    setMainImageReplicationError("");
    setMainImageReplicationProgress({ completed: 0, total: 0 });
  };

  const removeReferenceImage = (id: string) => {
    const target = referenceImages.find((image) => image.id === id);
    if (target) {
      URL.revokeObjectURL(target.url);
      referenceUrlsRef.current = referenceUrlsRef.current.filter((url) => url !== target.url);
      if (target.referenceId) {
        void fetch(`/api/video-references?id=${encodeURIComponent(target.referenceId)}`, { method: "DELETE" }).catch(() => undefined);
      }
    }
    setReferenceImagesByMode((current) => ({
      ...current,
      [mode]: current[mode].filter((image) => image.id !== id),
    }));
  };

  const handleConfirmAndGenerateVideo = async (draft: VideoDraftVersion) => {
    const isWorkflowDraft = isWorkflowTab;
    if (isWorkflowDraft || mode !== "视频") {
      setLibtvVideoError("只有“视频”模式可以生成视频，工作流模式会直接生成图片。");
      return;
    }
    const requiresReplicateInputs = isReplicateVideoMode && !isWorkflowDraft;
    const hasPendingReferenceProcessing = referenceImages.some((image) => image.processingStatus === "processing");
    const failedReference = referenceImages.find((image) => image.processingStatus === "error");
    const replicateVideoReferences = referenceImages.filter((image) => image.referenceId && image.processingStatus === "ready" && image.mimeType?.startsWith("video/"));
    const replicateProductReferences = referenceImages.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/"));
    const referencePayload = referenceImages
      .filter((image) => (image.dataUrl || image.referenceId) && (requiresReplicateInputs ? image.mimeType?.startsWith("video/") || image.mimeType?.startsWith("image/") : image.mimeType?.startsWith("image/")))
      .map((image) => ({
        name: image.name,
        dataUrl: image.dataUrl,
        referenceId: image.referenceId,
        mimeType: image.mimeType,
      }));

    if (requiresReplicateInputs && (replicateVideoReferences.length === 0 || replicateProductReferences.length === 0)) {
      setLibtvVideoError(failedReference?.processingError || (hasPendingReferenceProcessing
        ? "参考视频或产品图片仍在处理中，请等待“已就绪”后再生成。"
        : "请先上传 1 个参考视频和至少 1 张替换产品图。"));
      return;
    }

    // 创意视频模式允许纯文字生成（无参考图）；仅复刻模式必须上传素材
    if (requiresReplicateInputs && referencePayload.length === 0) {
      if (hasPendingReferenceProcessing) {
        setLibtvVideoError("参考视频或产品图片正在处理中，请稍等一下再开始生成。");
        return;
      }
      setLibtvVideoError("请先上传产品参考图，再开始生成视频。");
      return;
    }

    const selectedVideoModel = videoModelOptions.find((option) => option.value === videoDraftSettings.model);
    const selectedQuality = videoDraftSettingOptions.quality.find((option) => option.value === videoDraftSettings.quality);
    const selectedRatio = videoDraftSettingOptions.ratio.find((option) => option.value === videoDraftSettings.ratio);
    const selectedMode = videoDraftSettingOptions.mode.find((option) => option.value === videoDraftSettings.mode);
    const libtvSettings = isWorkflowDraft ? { ...videoDraftSettings, mode: "custom" } : videoDraftSettings;
    const generationBatchId = `video-generation-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const generationBatchCreatedAt = Date.now();
    const draftPageIndex = getVideoDraftBatchPageIndex(draft.id, videoDraftPageSize);

    setIsGeneratingLibtvVideo(true);
    setGeneratingDraftId(draft.id);
    setLibtvVideoError("");
    setIsCompletedVideoSelectionMode(false);
    setSelectedCompletedVideoIds([]);

    try {
      const response = await fetch("/api/libtv/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientDraftId: draft.id,
          productName: inferVideoProductName({
            requirement: promptText,
            draftTexts: videoDraftVersions.map((item) => item.content),
            referenceNames: referenceImages.map((item) => item.name),
          }),
          title: draft.title,
          prompt: draft.content,
          settings: {
            ...libtvSettings,
            modelLabel: selectedVideoModel?.label ?? videoDraftSettings.model,
            modeLabel: isWorkflowDraft ? `工作流：${selectedWorkflow?.name ?? "自定义"}` : selectedMode?.label ?? videoDraftSettings.mode,
            ratioLabel: selectedRatio?.label ?? videoDraftSettings.ratio,
            qualityLabel: selectedQuality?.label ?? videoDraftSettings.quality,
          },
          referenceImages: referencePayload,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "视频生成失败，请稍后重试。");

      const record = data.record as CaseItem;
      setVideoGenerationBatches((current) => appendVideoGenerationBatch(current, {
        id: generationBatchId,
        draftPageIndex,
        createdAt: generationBatchCreatedAt,
        videos: [record],
      }));
      setCollapsedVideoGenerationBatchIds((current) => current.filter((id) => id !== generationBatchId));
      setVideoRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]);
      setVideoDraftVersions((current) =>
        current.map((item) => (item.id === draft.id ? { ...item, selected: false, confirmed: true } : item)),
      );    } catch (error) {
      setLibtvVideoError(getPublicVideoErrorMessage(error, "视频生成失败，请稍后重试。"));
    } finally {
      setIsGeneratingLibtvVideo(false);
      setGeneratingDraftId(null);
    }
  };

  /** Build the shared reference payload + settings for a video-generation submit. Returns
   *  null with an error set when replicate inputs are not ready. */
  const buildLibtvSubmission = () => {
    const isWorkflowDraft = isWorkflowTab;
    if (isWorkflowDraft || mode !== "视频") {
      setLibtvVideoError("只有“视频”模式可以生成视频，工作流模式会直接生成图片。");
      return null;
    }
    const requiresReplicateInputs = isReplicateVideoMode && !isWorkflowDraft;
    const hasPendingReferenceProcessing = referenceImages.some((image) => image.processingStatus === "processing");
    const failedReference = referenceImages.find((image) => image.processingStatus === "error");
    const replicateVideoReferences = referenceImages.filter((image) => image.referenceId && image.processingStatus === "ready" && image.mimeType?.startsWith("video/"));
    const replicateProductReferences = referenceImages.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/"));
    const referencePayload = referenceImages
      .filter((image) => (image.dataUrl || image.referenceId) && (requiresReplicateInputs ? image.mimeType?.startsWith("video/") || image.mimeType?.startsWith("image/") : image.mimeType?.startsWith("image/")))
      .map((image) => ({ name: image.name, dataUrl: image.dataUrl, referenceId: image.referenceId, mimeType: image.mimeType }));

    if (requiresReplicateInputs && (replicateVideoReferences.length === 0 || replicateProductReferences.length === 0)) {
      setLibtvVideoError(failedReference?.processingError || (hasPendingReferenceProcessing
        ? "参考视频或产品图片仍在处理中，请等待“已就绪”后再生成。"
        : "请先上传 1 个参考视频和至少 1 张替换产品图。"));
      return null;
    }

    // 创意视频模式允许纯文字生成（无参考图）；仅复刻模式必须上传素材
    if (requiresReplicateInputs && referencePayload.length === 0) {
      if (hasPendingReferenceProcessing) {
        setLibtvVideoError("参考视频或产品图片正在处理中，请稍等一下再开始生成。");
        return null;
      }
      setLibtvVideoError("请先上传产品参考图，再开始生成视频。");
      return null;
    }

    const selectedVideoModel = videoModelOptions.find((option) => option.value === videoDraftSettings.model);
    const selectedQuality = videoDraftSettingOptions.quality.find((option) => option.value === videoDraftSettings.quality);
    const selectedRatio = videoDraftSettingOptions.ratio.find((option) => option.value === videoDraftSettings.ratio);
    const selectedMode = videoDraftSettingOptions.mode.find((option) => option.value === videoDraftSettings.mode);

    return {
      referencePayload,
      settings: {
        ...videoDraftSettings,
        modelLabel: selectedVideoModel?.label ?? videoDraftSettings.model,
        modeLabel: selectedMode?.label ?? videoDraftSettings.mode,
        ratioLabel: selectedRatio?.label ?? videoDraftSettings.ratio,
        qualityLabel: selectedQuality?.label ?? videoDraftSettings.quality,
      },
    };
  };

  const handleDirectVideoGeneration = async () => {
    const submission = buildLibtvSubmission();
    if (!submission) return;

    const directPrompt = [
      promptText.trim() || "根据上传的产品参考图生成一条专业商品短视频，保持产品外观、材质、颜色、包装文字和结构真实准确，镜头始终围绕产品主体。",
      `目标跨境电商平台：${commercePlatformLabel}。请让画面信息密度、构图和内容节奏适合该平台。`,
      `输出语言：${videoSpanishLanguageLabel}。`,
      videoSpanishLanguageConstraint,
    ].join("\n\n");
    const generationBatchId = `video-generation-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const generationBatchCreatedAt = Date.now();
    setIsGeneratingLibtvVideo(true);
    setLibtvVideoError("");
    setVideoDraftError("");
    setIsCompletedVideoSelectionMode(false);
    setSelectedCompletedVideoIds([]);

    try {
      const response = await fetch("/api/libtv/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName: inferVideoProductName({ requirement: promptText, referenceNames: referenceImages.map((item) => item.name) }),
          title: "商品短视频",
          prompt: directPrompt,
          settings: submission.settings,
          referenceImages: submission.referencePayload,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "视频生成失败，请稍后重试。");

      const record = data.record as CaseItem;
      setVideoGenerationBatches((current) => appendVideoGenerationBatch(current, {
        id: generationBatchId,
        draftPageIndex: null,
        createdAt: generationBatchCreatedAt,
        videos: [record],
      }));
      setCollapsedVideoGenerationBatchIds((current) => current.filter((id) => id !== generationBatchId));
      setVideoRecords((current) => [record, ...current.filter((item) => item.id !== record.id)]);    } catch (error) {
      setLibtvVideoError(getPublicVideoErrorMessage(error, "视频生成失败，请稍后重试。"));
    } finally {
      setIsGeneratingLibtvVideo(false);
    }
  };

  const toggleDraftSelection = (draftId: string) => {
    const targetDraft = videoDraftVersions.find((draft) => draft.id === draftId);
    const selectedDraftCount = videoDraftVersions.filter((draft) => draft.selected && !draft.confirmed).length;
    if (targetDraft && !targetDraft.selected && selectedDraftCount >= 10) {
      setLibtvVideoError("每次最多同时生成 10 个视频，请先完成当前勾选的版本。");
      return;
    }

    setLibtvVideoError("");
    setVideoDraftVersions((current) => current.map((item) => (
      item.id === draftId && !item.confirmed ? { ...item, selected: !item.selected } : item
    )));
  };

  const toggleAllVisibleVideoDrafts = () => {
    setLibtvVideoError("");
    setVideoDraftVersions((current) => setVideoDraftPageSelection(
      current,
      videoDraftPageIndex,
      !areAllVisibleVideoDraftsSelected,
    ));
  };

  const showVideoDraftPage = (nextPageIndex: number) => {
    const safePageIndex = Math.max(0, Math.min(nextPageIndex, videoDraftPageCount - 1));
    setVideoDraftPageIndex(safePageIndex);
    setActiveDraftId(null);
  };

  const handleCopyVideoDraft = async (draft: VideoDraftVersion) => {
    try {
      await copyTextWithFallback(draft.content);
      setVideoDraftCopyState({ draftId: draft.id, status: "copied" });
    } catch {
      setVideoDraftCopyState({ draftId: draft.id, status: "failed" });
    }
  };

  /** Creates one product canvas and submits every ticked version as a titled,
   *  independent video node inside it. Unticked versions are never submitted. */
  const handleGenerateSelectedVideos = async () => {
    const submission = buildLibtvSubmission();
    if (!submission) return;

    const selectedDrafts = videoDraftVersions.filter((draft) => draft.selected && !draft.confirmed);
    if (!selectedDrafts.length) {
      setLibtvVideoError("请先勾选需要生成的视频方案。");
      return;
    }

    const batchId = `video-batch-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const batchCreatedAt = Date.now();
    const draftPageIndex = getVideoDraftBatchPageIndex(selectedDrafts[0]?.id, videoDraftPageSize);
    cancelledVideoBatchIdRef.current = null;
    setIsGeneratingLibtvVideo(true);
    setActiveVideoBatchId(batchId);
    setLibtvVideoError("");
    setIsCompletedVideoSelectionMode(false);
    setSelectedCompletedVideoIds([]);
    setAreVideoDraftsCollapsed(true);
    setGeneratingDraftIds(selectedDrafts.map((draft) => draft.id));
    setVideoGenerationPlaceholders(selectedDrafts.map((draft, index) => ({
      id: `pending-${draft.id}-${index}`,
      draftId: draft.id,
      title: draft.title || `版本 ${index + 1}`,
      status: "submitted",
      model: submission.settings.modelLabel,
      duration: videoDraftSettings.duration,
      ratio: videoDraftSettings.ratio,
      quality: submission.settings.qualityLabel,
    })));

    try {
      const response = await fetch("/api/libtv/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientBatchId: batchId,
          productName: inferVideoProductName({
            requirement: promptText,
            draftTexts: selectedDrafts.map((draft) => draft.content),
            referenceNames: referenceImages.map((item) => item.name),
          }),
          videos: selectedDrafts.map((draft) => ({ clientDraftId: draft.id, title: draft.title, prompt: draft.content })),
          settings: submission.settings,
          referenceImages: submission.referencePayload,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "批量视频任务创建失败，请稍后重试。");

      const newRecords = Array.isArray(data.records) ? data.records as CaseItem[] : [];
      if (newRecords.length !== selectedDrafts.length) {
        throw new Error(`本次勾选 ${selectedDrafts.length} 个方案，但只创建了 ${newRecords.length} 个视频任务，请重试。`);
      }
      const successfulDraftIds = new Set(newRecords.map((record) => record.draftId).filter((draftId): draftId is string => Boolean(draftId)));
      setVideoRecords((current) => [...newRecords, ...current.filter((record) => !newRecords.some((item) => item.id === record.id))]);
      setVideoGenerationBatches((current) => appendVideoGenerationBatch(current, {
        id: batchId,
        draftPageIndex,
        createdAt: batchCreatedAt,
        videos: newRecords,
      }));
      setCollapsedVideoGenerationBatchIds((current) => current.filter((id) => id !== batchId));
      setVideoGenerationPlaceholders([]);      setVideoDraftVersions((current) => current.map((item) => (successfulDraftIds.has(item.id) ? { ...item, selected: false, confirmed: true } : item)));
    } catch (error) {
      if (cancelledVideoBatchIdRef.current === batchId) {
        setVideoGenerationPlaceholders((current) => current.map((video) => ({ ...video, status: "cancelled", error: "已取消生成。" })));
        setAreVideoDraftsCollapsed(false);
        setLibtvVideoError("");
      } else {
        setVideoGenerationPlaceholders([]);
        setAreVideoDraftsCollapsed(false);
        setLibtvVideoError(getPublicVideoErrorMessage(error, "批量视频任务创建失败，请稍后重试。"));
      }
    } finally {
      if (cancelledVideoBatchIdRef.current === batchId) cancelledVideoBatchIdRef.current = null;
      setIsGeneratingLibtvVideo(false);
      setActiveVideoBatchId(null);
      setGeneratingDraftIds([]);
    }
  };

  const handleCancelVideoBatchSetup = async () => {
    if (!activeVideoBatchId) return;
    const batchId = activeVideoBatchId;
    cancelledVideoBatchIdRef.current = batchId;
    setCancellingVideoIds([batchId]);
    try {
      const response = await fetch(`/api/libtv/video?batchId=${encodeURIComponent(batchId)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "取消视频生成失败。");
      setVideoGenerationPlaceholders((current) => current.map((video) => ({ ...video, status: "cancelled", error: "已取消生成。" })));
      setAreVideoDraftsCollapsed(false);
    } catch (error) {
      if (cancelledVideoBatchIdRef.current === batchId) cancelledVideoBatchIdRef.current = null;
      setLibtvVideoError(error instanceof Error ? error.message : "取消视频生成失败，请稍后重试。");
    } finally {
      setCancellingVideoIds([]);
    }
  };

  const handleCancelVideoGenerations = async (videoIds: string[]) => {
    const cancellableIds = videoIds.filter((id) => !cancellingVideoIds.includes(id));
    if (!cancellableIds.length) return;

    setCancellingVideoIds((current) => [...new Set([...current, ...cancellableIds])]);
    setLibtvVideoError("");
    try {
      const response = await fetch(`/api/libtv/video?ids=${encodeURIComponent(cancellableIds.join(","))}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({})) as { records?: VideoPollingUpdate[]; errors?: Array<{ id: string; message: string }>; error?: string };
      if (!response.ok || !Array.isArray(data.records)) throw new Error(data.error || "取消视频生成失败。");

      setVideoGenerationBatches((current) => current.map((batch) => ({
        ...batch,
        videos: reconcileVideoPollingUpdates(batch.videos, data.records!),
      })));
      setVideoRecords((current) => reconcileVideoPollingUpdates(current, data.records!));
      const cancelledDraftIds = new Set(data.records.map((record) => record.draftId).filter((draftId): draftId is string => Boolean(draftId)));
      if (cancelledDraftIds.size) {
        setVideoDraftVersions((current) => current.map((draft) => cancelledDraftIds.has(draft.id)
          ? { ...draft, selected: false, confirmed: false }
          : draft));
        setAreVideoDraftsCollapsed(false);
      }
      if (data.errors?.length) setLibtvVideoError(`部分任务未能取消：${data.errors.map((item) => item.message).join("；")}`);
    } catch (error) {
      setLibtvVideoError(error instanceof Error ? error.message : "取消视频生成失败，请稍后重试。");
    } finally {
      setCancellingVideoIds((current) => current.filter((id) => !cancellableIds.includes(id)));
    }
  };

  const handleRetryVideoGeneration = async (video: CaseItem) => {
    const videoId = String(video.id);
    if (video.status !== "failed" || retryingVideoIds.includes(videoId)) return;
    setRetryingVideoIds((current) => [...new Set([...current, videoId])]);
    setLibtvVideoError("");
    try {
      const response = await fetch("/api/libtv/video", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: videoId }),
      });
      const data = await response.json().catch(() => ({})) as { record?: CaseItem; error?: string };
      if (!response.ok || !data.record) throw new Error(data.error || "重新生成视频失败。");

      const retriedRecord = data.record;
      setVideoGenerationBatches((current) => current.map((batch) => ({
        ...batch,
        videos: batch.videos.map((item) => String(item.id) === videoId ? retriedRecord : item),
      })));
      setVideoRecords((current) => current.map((item) => String(item.id) === videoId ? retriedRecord : item));
      if (retriedRecord.draftId) {
        setVideoDraftVersions((current) => current.map((draft) => draft.id === retriedRecord.draftId
          ? { ...draft, selected: false, confirmed: true }
          : draft));
      }
      setAreVideoDraftsCollapsed(true);
    } catch (error) {
      setLibtvVideoError(error instanceof Error ? error.message : "重新生成视频失败，请稍后重试。");
    } finally {
      setRetryingVideoIds((current) => current.filter((id) => id !== videoId));
    }
  };


  // 批量下载工作流生成的电商主图（打包成 ZIP）
  const downloadWorkflowImages = async () => {
    if (isDownloadingWorkflowImages || latestWorkflowImages.length === 0) return;
    setIsDownloadingWorkflowImages(true);
    try {
      const imageUrls = latestWorkflowImages.map((item) => item.source).filter((url): url is string => Boolean(url));
      const response = await fetch("/api/images/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrls, name: "ecommerce-main-images" }),
      });
      if (!response.ok) throw new Error("批量下载失败");
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ecommerce-main-images-${latestWorkflowImages.length}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setVideoDraftError("批量下载失败，请稍后重试。");
    } finally {
      setIsDownloadingWorkflowImages(false);
    }
  };

  const toggleCompletedVideoSelection = (videoId: string) => {
    setSelectedCompletedVideoIds((current) => current.includes(videoId)
      ? current.filter((id) => id !== videoId)
      : [...current, videoId]);
  };

  const toggleAllCompletedVideos = () => {
    setSelectedCompletedVideoIds(areAllCompletedVideosSelected ? [] : completedLibtvVideoIds);
  };

  const toggleCompletedVideoSelectionMode = () => {
    setOpenVideoDownloadMenu(false);
    setIsCompletedVideoSelectionMode((current) => {
      if (current) setSelectedCompletedVideoIds([]);
      return !current;
    });
  };

  const downloadSelectedVideosDirect = async () => {
    if (isDownloadingVideos || selectedCompletedVideos.length === 0) return;
    const targets = buildDirectVideoDownloadTargets(selectedCompletedVideos);
    setOpenVideoDownloadMenu(false);
    setIsDownloadingVideos(true);
    setVideoDownloadMode("direct");
    setVideoDownloadProgress({ completed: 0, total: targets.length });
    setLibtvVideoError("");
    const failedTitles: string[] = [];
    try {
      for (let index = 0; index < targets.length; index += 1) {
        const target = targets[index]!;
        try {
          const { blob, response } = await fetchDownloadBlob(target.href, {}, "video");
          saveBlobAsDownload(blob, getResponseDownloadFilename(response, `${target.title}.mp4`));
        } catch {
          failedTitles.push(target.title);
        } finally {
          setVideoDownloadProgress({ completed: index + 1, total: targets.length });
        }
      }
      if (failedTitles.length) {
        setLibtvVideoError(`已启动 ${targets.length - failedTitles.length} 个下载，另有 ${failedTitles.length} 个未成功。请改用“稳定打包下载”重试。`);
      }
    } finally {
      setIsDownloadingVideos(false);
      setVideoDownloadMode(null);
      setVideoDownloadProgress(null);
    }
  };

  const downloadSelectedVideosArchive = async () => {
    if (isDownloadingVideos || selectedCompletedVideos.length === 0) return;
    setOpenVideoDownloadMenu(false);
    setIsDownloadingVideos(true);
    setVideoDownloadMode("archive");
    setLibtvVideoError("");
    try {
      const archiveName = latestVideoGenerationBatch?.videos[0]?.libtvProjectName?.replace(/｜短视频方案$/, "") || "商品短视频";
      const { blob, response } = await fetchDownloadBlob("/api/videos/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: archiveName,
          items: selectedCompletedVideos.map((video) => ({
            id: String(video.id),
            title: video.title,
            videoUrl: video.videoUrl,
          })),
        }),
      }, "archive");
      saveBlobAsDownload(blob, getResponseDownloadFilename(response, `${archiveName}.zip`));
    } catch (error) {
      setLibtvVideoError(error instanceof Error ? error.message : "视频打包下载失败，请稍后重试。");
    } finally {
      setIsDownloadingVideos(false);
      setVideoDownloadMode(null);
    }
  };

  const handleMainImageSellingPointAnalysis = async () => {
    if (isAnalyzingMainImage || mainImageGenerationTargetIndex !== null) return;

    const hasPendingImageProcessing = referenceImages.some(
      (image) => image.mimeType?.startsWith("image/") && !image.dataUrl,
    );
    const productImages = referenceImages
      .filter((image) => image.mimeType?.startsWith("image/") && image.dataUrl)
      .slice(0, 8);

    if (productImages.length === 0) {
      setMainImageSellingPoints([]);
      setMainImageMarketSource(null);
      setMainImageVisualAnalysis(null);
      setMainImageAnalysisError(
        hasPendingImageProcessing
          ? "产品图片正在处理中，请稍等一下再开始制作。"
          : "请先上传至少 1 张产品图片。创作要求可以不填，但需要图片作为分析依据。",
      );
      return;
    }

    setIsAnalyzingMainImage(true);
    setMainImageAnalysisError("");
    setMainImageSellingPoints([]);
    setMainImageMarketSource(null);
    setMainImageVisualAnalysis(null);
    setIsMainImagePlanConfirmed(false);
    setMainImageGeneratedAssets([]);
    mainImageGenerationTargetsRef.current.clear();
    setMainImageGenerationTargetIndexes([]);
    setMainImageGenerationErrors({});
    setMainImageRevisionPrompts({});
    setSelectedMainImageIndex(null);
    mainImageSequenceIdRef.current = "";
    mainImageSequenceSettingsRef.current = { platformLabel: "", languagePromptLabel: "", language: outputLanguage, creativeRequirement: "", productReferences: [], visualAnalysis: null };

    const supplementalRequirement = promptText.trim() || "未填写；请直接根据产品图片完成分析，不要要求用户补充。";

    try {
      const response = await fetch("/api/main-image/market-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productImages: productImages.map((image) => image.dataUrl),
          platform: commercePlatformLabel,
          platformKey: commercePlatform,
          outputLanguage: outputLanguagePromptLabel,
          languageCode: outputLanguage,
          creativeRequirement: supplementalRequirement,
        }),
      });
      const payload = (await response.json()) as {
        success?: unknown;
        data?: unknown;
        error?: { message?: unknown };
      };
      if (!response.ok) {
        throw new Error(typeof payload.error?.message === "string" ? payload.error.message : "MCP 市场分析失败，请稍后重试。");
      }

      const data = payload.data && typeof payload.data === "object" ? payload.data as Record<string, unknown> : null;
      const points = parseMainImageSellingPoints(data ? JSON.stringify(data) : "");
      if (points.length !== 10) {
        throw new Error("MCP 与 AI 返回的 10 个卖点不完整，请重新分析一次。");
      }
      const visualAnalysis = normalizeVisualWorkbenchAnalysis(data?.productVisualAnalysis);
      if (!visualAnalysis) {
        throw new Error("AI 返回的产品视觉分析不完整，请重新分析一次。");
      }
      const marketSource = data?.marketSource && typeof data.marketSource === "object" ? data.marketSource as Record<string, unknown> : null;
      const stringArray = (value: unknown) => Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim())
        : [];
      if (!marketSource) throw new Error("MCP 数据来源信息缺失，请重新分析一次。");
      setMainImageMarketSource({
        provider: typeof marketSource.provider === "string" ? marketSource.provider : "XPRPC",
        benchmark: typeof marketSource.benchmark === "string" ? marketSource.benchmark : "Mercado Libre 市场样本",
        broadCategorySearchTerm: typeof marketSource.broadCategorySearchTerm === "string" ? marketSource.broadCategorySearchTerm : undefined,
        toolsUsed: stringArray(marketSource.toolsUsed),
        competitorCount: typeof marketSource.competitorCount === "number" ? marketSource.competitorCount : 0,
        reviewSampleCount: typeof marketSource.reviewSampleCount === "number" ? marketSource.reviewSampleCount : 0,
        generatedAt: typeof marketSource.generatedAt === "string" ? marketSource.generatedAt : "",
        degraded: marketSource.degraded === true,
        notice: typeof marketSource.notice === "string" ? marketSource.notice : undefined,
      });
      setMainImageVisualAnalysis(visualAnalysis);
      setMainImageSellingPoints(points);
    } catch (error) {
      setMainImageAnalysisError(error instanceof Error ? error.message : "产品卖点分析失败，请稍后重试。");
    } finally {
      setIsAnalyzingMainImage(false);
    }
  };

  const generateMainImageSlide = async (targetIndex: number, revisionPrompt = "") => {
    if (mainImageGenerationTargetsRef.current.has(targetIndex) || targetIndex < 0 || targetIndex >= mainImageSellingPoints.length) return;

    const sellingPoint = mainImageSellingPoints[targetIndex];
    const sequenceSettings = mainImageSequenceSettingsRef.current;
    const productReferences = (sequenceSettings.productReferences.length ? sequenceSettings.productReferences : referenceImages)
      .filter((image) => image.mimeType?.startsWith("image/") && image.dataUrl)
      .slice(0, 4);
    const lockedPlatformLabel = sequenceSettings.platformLabel || commercePlatformLabel;
    const lockedLanguagePromptLabel = sequenceSettings.languagePromptLabel || outputLanguagePromptLabel;
    const lockedOutputLanguage = sequenceSettings.languagePromptLabel ? sequenceSettings.language : outputLanguage;
    const lockedCreativeRequirement = sequenceSettings.platformLabel ? sequenceSettings.creativeRequirement : promptText.trim();
    const lockedVisualAnalysis = sequenceSettings.platformLabel ? sequenceSettings.visualAnalysis : mainImageVisualAnalysis;
    if (!sellingPoint || productReferences.length === 0) {
      setSelectedMainImageIndex(targetIndex);
      setMainImageGenerationErrors((current) => ({ ...current, [targetIndex]: "产品图片或卖点分析已失效，请重新分析后再生成。" }));
      return;
    }

    const existingAsset = mainImageGeneratedAssets.find((asset) => asset.index === targetIndex) ?? null;
    const styleAnchor = targetIndex > 0 ? mainImageGeneratedAssets.find((asset) => asset.index === 0) ?? null : null;
    const previousAsset = targetIndex > 0 ? mainImageGeneratedAssets.find((asset) => asset.index === targetIndex - 1) ?? null : null;
    const continuityReferences = [
      ...(styleAnchor ? [{ name: "首图风格与字体基准.png", mimeType: "image/png", dataUrl: styleAnchor.imageUrl }] : []),
      ...(previousAsset && previousAsset.imageUrl !== styleAnchor?.imageUrl
        ? [{ name: `上一张已确认套图-${targetIndex}.png`, mimeType: "image/png", dataUrl: previousAsset.imageUrl }]
        : []),
      ...(existingAsset ? [{ name: `当前待修改图-${targetIndex + 1}.png`, mimeType: "image/png", dataUrl: existingAsset.imageUrl }] : []),
    ];
    const referencePayload = [
      ...productReferences.map((image, index) => ({
        name: `原始产品图${index + 1}-${image.name}`,
        mimeType: image.mimeType || "image/png",
        dataUrl: image.dataUrl,
      })),
      ...continuityReferences,
    ];
    const referenceRoleInstruction = [
      `前 ${productReferences.length} 张参考图是原始产品图，是产品外观、结构、颜色、包装与可见细节的唯一事实来源。`,
      styleAnchor ? "名为“首图风格与字体基准”的图片是整套识别一致性的参考基线；延续其品牌气质、主辅色与字体性格，但可以主动优化字号、排版、光线和图形表达，不要机械复刻。" : "本图是整套套图的首张，需要建立后续图片可以识别但不僵化的视觉系统与字体性格。",
      previousAsset ? "名为“上一张已确认套图”的图片只用于理解连续性与已建立的品牌语言，不是构图模板；本张应选择更适合当前卖点的新镜头和新表达。" : "",
      existingAsset ? "名为“当前待修改图”的图片是本次修订参考；识别其问题后可以大幅重构，不必保留不够好看的版式、场景或信息模块。" : "",
    ].filter(Boolean).join("\n");
    const spanishCopyInstruction = lockedOutputLanguage === "es"
      ? "当前选择西班牙语：画面文案必须使用自然、简洁、适合目标市场的西班牙语，不要直译腔或中西文混排。"
      : `当前选择${lockedLanguagePromptLabel}：所有可见标题、标签和短文案都使用该语言；不要擅自改成西班牙语。`;
    const noFullProductCloseup = targetIndex >= 3 && targetIndex <= 5
      ? "产品展示底线：这是第 4-6 张之一，画面不得用完整产品特写作为主体；由视觉总监在真实模特/手部动作、关键接触部位、局部微距、空间叙事或多视角表达中选择最适合当前卖点的方式，同时让产品容易辨认。"
      : targetIndex === 0
        ? "产品展示底线：首图必须让产品成为绝对第一视觉，完整轮廓清楚、比例可信、表面材质真实；具体大小、位置、角度和场景由视觉总监根据品类与构图决定，任何元素都不能造成产品变形或识别困难。"
        : "产品展示底线：产品或与当前卖点直接相关的关键细节必须清晰、可信且容易辨认；具体占比和镜头由视觉总监决定，避免机械重复完整正面特写。";
    const imagePrompt = [
      `任务：生成 10 张电商卖点套图中的第 ${targetIndex + 1} 张，画面比例严格为 1:1，只输出一张完整的正方形成图。`,
      "整套定位：这套 10 张图全部是设计型卖点展示图，禁止输出纯白背景（#FFFFFF）的白底商品图样式；每张的背景与画面必须是真实设计的场景、色块、渐变、材质或氛围空间（平台白底首图不在此流程范围内，无需输出）。",
      "创作角色与自主权：你是资深跨境电商视觉总监、商业摄影师和版式设计师。分析方案只提供事实与灵感，不是必须照抄的施工图。生成前请在内部比较至少 3 种明显不同的构图与视觉叙事，主动舍弃平庸或模板化方案，选择最能兼顾产品吸引力、卖点表达和商业审美的一种；不要输出分析过程。",
      `目标平台：${lockedPlatformLabel}。先适应该平台的浏览节奏、信息密度、安全边距与购买决策习惯，但不要添加平台商标或伪造平台官方背书。`,
      /amazon/i.test(lockedPlatformLabel)
        ? "Amazon 移动端优先：这套图会先以移动端缩略图与商品图库被浏览。主体占比、卖点标题字号与信息层级必须在缩略图尺寸下依然清晰可读，关键信息不要贴边或超出安全边距。"
        : "",
      `套图语言：${lockedLanguagePromptLabel}。${spanishCopyInstruction}`,
      `内容主题：本张的卖点主题是「${sellingPoint.title}」。先判断这个卖点回答了消费者的哪个购买问题（为什么点进来、凭什么买、凭什么信），再围绕它构建画面叙事与文案利益点：场景、动作、对比物、数据或文案都必须直接服务这个卖点。表达手法可以自由（具象场景、比喻、对比、演示），但不能偏题成泛泛的产品广告；不要读取或复述卖点分析依据，也不要把卖点标题原样当作主标题。`,
      `本张展示策略（整套十张各自使用完全不同的展示方式与排版，本张必须以此策略为主轴）：${mainImagePresentationStrategies[targetIndex] ?? mainImagePresentationStrategies[mainImagePresentationStrategies.length - 1]}若该卖点与策略完全冲突，可改用与整套其他任何一张都不同的新展示方式，但丰富度与设计感不得低于本策略的要求。`,
      "创意自由：在本张展示策略的主轴内自由发挥——场景、色彩、光线、模特、镜头、图形语言与文案表达全部自主决定；可以重新解释卖点、提炼情绪利益、建立使用故事或创造更适合该产品的商业世界，但不要套用本套其他张的展示方式或构图骨架。产品真实性、目标平台、套图语言和用户明确要求始终优先。",
      "产品风格判断：生成前先观察原始产品图中的品类、造型、材质、包装、色彩、细节语言与可能的购买人群，判断它最自然的品牌气质，再建立匹配的艺术方向。例如儿童或萌系产品可使用可爱、明快、有亲和力的视觉；轻奢、美妆或精品产品可使用克制、高端、精致的商业摄影；数码或创新产品可使用清晰、现代、有科技感但不过度科幻的表达；家居、食品、户外等品类也应选择与自身气质一致的生活方式。不要把示例当成固定分类，也不要给所有产品强行套用同一种暗色、科技、奢华或可爱模板。",
      lockedVisualAnalysis ? `产品视觉事实卡（来自上传图片的分层分析，事实优先级高于创意）：\n${formatVisualWorkbenchAnalysis(lockedVisualAnalysis)}` : "",
      "风格一致与画面变化：首图需要建立与产品匹配的核心色板、字体性格、摄影光线、材质处理和图形语言；后续图片延续这一品牌识别，但每张应根据当前内容更换构图重心、镜头尺度、空间叙事和辅助元素，做到风格统一、画面不重复。",
      noFullProductCloseup,
      "商业完成度：画面不能像简单模板或初稿。根据产品品类自由组合有说服力的商业摄影、真实环境、人物动作、材质特写、空间层次、定制字体层级、品牌色块、局部放大、引导关系和有意义的道具，使画面有完整美术指导、第二阅读层和购买欲，但所有元素必须围绕产品与当前卖点。",
      "设计感硬要求：画面必须有明确的美术指导痕迹——品牌化的色块或图形系统、有态度的字形排印、有目的的光影层次、非默认的构图网格与信息层级；整体应像一套品牌 campaign 中的一张，而不是产品照片上贴文字。拒绝“居中产品加一句标题”的安全牌构图。",
      "商业丰富度底线（不是布局模板）：最终画面至少要同时形成一个强主视觉、一个与主视觉明显不同的次级叙事，以及两层来自真实产品或使用情境的辅助证据。辅助证据可以是另一种产品状态、动作连续性、材质微距、空间细节、使用结果、场景人物、结构关系、图形信息或文案层级；它们应自然融入同一画面，而不是默认装进几个相同方框。仅有“标题 + 产品 + 背景”，或再复制一个产品角度，仍视为设计未完成。禁止以极简、大留白、单一主体加纯色背景作为主要表达——画面要饱满有层次，但饱满不等于拥挤。",
      "丰富但不机械：不要固定模块数量、产品占比或左右分栏。可以使用单场景叙事、非对称编辑构图、沉浸式环境、模特故事、多尺度细节、连续动作、分镜、拼贴或信息可视化；由当前产品和卖点决定。避免十张都使用同一种卡片、圆角框、三宫格或标题在上产品在下的模板。",
      "电商可读性：这是一张用于商品详情图库的销售图片。即使构图有创意，用户在手机缩略图中仍应先看清产品或关键使用动作，再快速理解核心卖点。文字与辅助内容应服务阅读顺序，而不是把画面做成密集说明书。",
      "审美负面约束：拒绝廉价模板感、空洞极简、随意渐变背景、默认圆角卡片堆叠、图标墙、无意义装饰、伪专业 HUD，以及没有字形设计的普通默认粗黑体标题。仅给普通字体添加阴影、发光、描边或渐变不算字体风格化。赛博、电影化、宏大场景或强特效并非绝对禁止，但只有在产品品类与卖点真正需要且不会抢夺产品时才可克制使用。",
      "人物规则：卖点适合真人使用时，使用符合目标市场与使用场景的自然模特；动作必须真实服务产品，不要让人物遮挡关键细节，不要生成品牌名人或未经授权的形象。",
      "文案层级硬要求：画面必须由 AI 自主撰写并排入一个有购买吸引力的主标题、一个补充利益或使用感受的副标题，以及 1-3 条简短辅助文案或标签。不要直接复制卖点标题，也不要让三层文案重复同一句话；应根据产品、场景和视觉叙事自然提炼。所有文字使用已选择的套图语言，拼写正确、手机端可读，并与画面留白、主体位置和阅读顺序形成完整排版。不得编造规格、功效、认证、数字、优惠或原图无法证明的承诺。",
      "主标题字体风格化硬要求：主标题必须像为这个产品专门设计的展示字，而不是输入文字后套用默认字体。先从产品轮廓、材质、包装图形和品牌气质中提取字形灵感，再选择 1-2 种真正影响字形与排版的处理，例如定制笔画、局部切角、字母连写、大小写反差、宽窄对比、错位基线、有机曲线、编辑感衬线、几何结构、手绘笔触或与产品形态呼应的负形；让标题本身成为主视觉的一部分。可爱产品应圆润灵动，高端产品应精致克制，科技产品应现代结构化，天然或手作产品应温暖有机，但不能机械套用示例。输出前自检：如果把装饰效果去掉后仍像普通默认粗黑体，必须重新设计字形与排版。副标题和辅助文案使用更克制、清晰的字体衬托主标题；整套保持一致的字体语言，同时确保拼写正确和手机端可读。",
      targetIndex === 0
        ? "首图创作底线：必须由 AI 基于原始产品图重新创作全新的电商商品主视觉，禁止直接回传、裁切、放大或简单套框用户上传的原图。第 1 张是有场景、有版式、有文案层级的设计型主视觉，明确不是白底商品图。由视觉总监为该产品建立有辨识度且可以延续九张的品牌世界、摄影语言和字体性格；首图应有令人停留的第一阅读和可继续探索的第二阅读，不能只是产品加标题。"
        : "连续性原则：参考首图和上一张维持可识别的品牌性格、字体气质、核心色板与摄影质感，但允许为当前卖点主动升级版式、镜头、信息密度和图形语言；一致性不是复制同一模板。",
      targetIndex > 0
        ? "差异硬约束：参考图里包含首图与上一张的成图。生成前先在内部对比它们：本张的构图骨架、镜头尺度、主体位置、信息模块排布与阅读路径必须与已确认的每一张明显不同（例如首图是居中主视觉，本张就改用非对称、对角、分栏或环绕结构），只延续色板、字体性格与光线质感这些品牌识别层。如果生成结果看起来像其他张的变体或同一排版换了内容，视为不合格，必须更换构图与排版结构重新组织画面。"
        : "",
      `参考图角色：\n${referenceRoleInstruction}`,
      lockedCreativeRequirement ? `用户在创作要求中提供的补充信息（仅作事实与创意参考）：${lockedCreativeRequirement}` : "用户未填写补充创作要求，请直接依据产品图与已确认卖点完成。",
      revisionPrompt.trim() ? `本次修改要求（优先执行，但不得破坏产品真实性和整套一致性）：${revisionPrompt.trim()}` : "",
      "真实性底线：不得改变产品形态、颜色、结构、包装文字和可见配件；不得凭空添加图片中不存在的功能、参数、材质、认证、成分或效果。",
    ].filter(Boolean).join("\n\n");

    if (!mainImageSequenceIdRef.current) mainImageSequenceIdRef.current = `main-image-sequence-${Date.now()}`;
    mainImageGenerationTargetsRef.current.add(targetIndex);
    setMainImageGenerationTargetIndexes((current) => current.includes(targetIndex) ? current : [...current, targetIndex]);
    setSelectedMainImageIndex(targetIndex);
    setMainImageGenerationErrors((current) => {
      if (!(targetIndex in current)) return current;
      const next = { ...current };
      delete next[targetIndex];
      return next;
    });

    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: imagePrompt,
          count: 1,
          aspect: "square",
          sizePreset: "1k",
          referenceImages: referencePayload,
          requireReference: true,
          promptProfile: VISUAL_WORKBENCH_PROMPT_PROFILE,
        }),
      });
      const data = (await response.json()) as { imageUrl?: string; imageUrls?: string[]; model?: string; error?: string };
      const imageUrl = data.imageUrls?.[0] || data.imageUrl;
      if (!response.ok || !imageUrl) throw new Error(data.error || `第 ${targetIndex + 1} 张图片生成失败。`);

      const nextAsset: MainImageGeneratedAsset = {
        index: targetIndex,
        imageUrl,
        prompt: imagePrompt,
        revision: (existingAsset?.revision ?? 0) + 1,
        confirmed: false,
      };
      setMainImageGeneratedAssets((current) => [...current.filter((asset) => asset.index !== targetIndex), nextAsset].sort((a, b) => a.index - b.index));
      setSelectedMainImageIndex((current) => current === null || current === targetIndex ? targetIndex : current);
      setMainImageRevisionPrompts((current) => {
        if (!(targetIndex in current)) return current;
        const next = { ...current };
        delete next[targetIndex];
        return next;
      });

      const record: CaseItem = {
        id: `${mainImageSequenceIdRef.current}-${targetIndex + 1}`,
        title: `卖点套图 ${targetIndex + 1} · ${sellingPoint.title}`,
        category: "主图",
        source: imageUrl,
        prompt: imagePrompt,
        status: "completed",
        createdAt: Date.now(),
        mode: "作图模式 · 逐张生成",
        model: data.model || "gpt-image-2",
        ratio: "1:1",
        quality: "1K",
      };
      setVideoRecords((current) => [record, ...current.filter((item) => String(item.id) !== String(record.id))]);      const saveResponse = await fetch("/api/creative-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ records: [record] }),
      });
      if (!saveResponse.ok) {
        setMainImageGenerationErrors((current) => ({ ...current, [targetIndex]: "图片已生成，但保存到作品记录失败；可以继续确认或生成下一张。" }));
      }
    } catch (error) {
      setMainImageGenerationErrors((current) => ({
        ...current,
        [targetIndex]: error instanceof Error ? error.message : `第 ${targetIndex + 1} 张图片生成失败，请重试。`,
      }));
    } finally {
      mainImageGenerationTargetsRef.current.delete(targetIndex);
      setMainImageGenerationTargetIndexes((current) => current.filter((index) => index !== targetIndex));
    }
  };

  const handleConfirmMainImagePlan = async () => {
    if (isMainImagePlanConfirmed || mainImageGenerationTargetIndex !== null || mainImageSellingPoints.length !== 10) return;
    setIsMainImagePlanConfirmed(true);
    setMainImageGeneratedAssets([]);
    mainImageGenerationTargetsRef.current.clear();
    setMainImageGenerationTargetIndexes([]);
    setMainImageRevisionPrompts({});
    setSelectedMainImageIndex(null);
    setMainImageGenerationErrors({});
    mainImageSequenceIdRef.current = `main-image-sequence-${Date.now()}`;
    mainImageSequenceSettingsRef.current = {
      platformLabel: commercePlatformLabel,
      languagePromptLabel: outputLanguagePromptLabel,
      language: outputLanguage,
      creativeRequirement: promptText.trim(),
      productReferences: referenceImages.filter((image) => image.mimeType?.startsWith("image/") && image.dataUrl).slice(0, 4),
      visualAnalysis: mainImageVisualAnalysis,
    };
    await generateMainImageSlide(0);
  };

  const handleRegenerateCurrentMainImage = async () => {
    if (!displayedMainImageAsset || isDisplayedMainImageGenerating) return;
    await generateMainImageSlide(displayedMainImageAsset.index, mainImageRevisionPrompt.trim());
  };

  const handleConfirmCurrentMainImage = async () => {
    if (!displayedMainImageAsset || mainImageGenerationTargetIndex !== null) return;
    setMainImageGeneratedAssets((current) => current.map((asset) => (asset.index === displayedMainImageAsset.index ? { ...asset, confirmed: true } : asset)));
    setMainImageGenerationErrors((current) => {
      if (!(displayedMainImageAsset.index in current)) return current;
      const next = { ...current };
      delete next[displayedMainImageAsset.index];
      return next;
    });
    setMainImageRevisionPrompts((current) => {
      if (!(displayedMainImageAsset.index in current)) return current;
      const next = { ...current };
      delete next[displayedMainImageAsset.index];
      return next;
    });

    if (displayedMainImageAsset.index >= 9) return;

    const nextIndex = displayedMainImageAsset.index + 1;
    const nextAsset = mainImageGeneratedAssets.find((asset) => asset.index === nextIndex);
    if (nextAsset) {
      setSelectedMainImageIndex(nextIndex);
      return;
    }
    await generateMainImageSlide(nextIndex);
  };

  const handleRetryMainImageGeneration = async () => {
    if (isDisplayedMainImageGenerating) return;
    await generateMainImageSlide(displayedMainImageIndex, mainImageRevisionPrompt.trim());
  };

  const handleMainImageReplication = async () => {
    if (isGeneratingMainImageReplication) return;

    const styleImages = replicateStyleImages.slice(0, 10);
    const productImages = replicateProductImages.slice(0, 4);
    const hasPendingStyleImage = styleImages.some((image) => !image.dataUrl);
    const hasPendingProductImage = productImages.some((image) => !image.dataUrl);

    if (!styleImages.length || !productImages.length || hasPendingStyleImage || hasPendingProductImage) {
      setMainImageReplicationError(
        hasPendingStyleImage || hasPendingProductImage
          ? "图片正在处理中，请稍等一下再开始复刻。"
          : !styleImages.length && !productImages.length
            ? "请分别上传复刻参考图和需要替换进去的产品图。"
            : !styleImages.length
              ? "请先上传至少 1 张复刻参考图。"
              : "请先上传至少 1 张需要替换进去的产品图。",
      );
      return;
    }

    const targetIndexes = styleImages.map((_, index) => index);

    setIsGeneratingMainImageReplication(true);
    setMainImageReplicationError("");
    setLatestMainImageReplicationImages([]);
    setMainImageReplicationProgress({ completed: 0, total: targetIndexes.length });
    const batchStartedAt = Date.now();
    const supplementalRequirement = promptText.trim();

    try {
      const tasks = targetIndexes.map((index) => async (): Promise<CaseItem> => {
        try {
          const styleImage = styleImages[index];
          const referencePayload = [
            {
              name: `产品替换底图-第${index + 1}张复刻参考-${styleImage.name}`,
              mimeType: styleImage.mimeType || "image/png",
              dataUrl: styleImage.dataUrl,
            },
            ...productImages.map((image, productIndex) => ({
              name: `需要复刻的原始产品图${productIndex + 1}-${image.name}`,
              mimeType: image.mimeType || "image/png",
              dataUrl: image.dataUrl,
            })),
          ];
          const imagePrompt = [
            `任务：对用户上传的第 ${index + 1} 张复刻参考图执行“产品替换”。把参考图里的原产品移除，并在原产品的位置换成用户上传的产品。输出数量与复刻参考图一一对应；本次只输出这一张完整的 1:1 正方形成图，不要输出拼图、前后对比图或多个方案。`,
            `图片角色必须严格区分：输入第 1 张“产品替换底图”是最终画面的编辑底图；后续 ${productImages.length} 张“需要复刻的原始产品图”是替换进去的新产品，是产品款式、轮廓、结构、颜色、材质、包装、文字、Logo、配件和比例的唯一事实来源。`,
            "唯一核心操作：只把编辑底图中的原产品替换成用户产品。不是参考风格重新设计，不是相似创作，也不是基于参考图另做一张新构图。最终图中不得残留原产品、原品牌、原 Logo、原包装或原产品特征，也不得把用户产品变形成原产品。",
            "底图锁定：除被替换的原产品以及与它直接相连、必须随替换修复的遮挡、接触阴影、反射和文字外，最大程度保持编辑底图不变。保留原场景、背景、人物、手势、道具、构图、机位、景别、透视、产品占位、留白、光线方向、色调、材质氛围、字体气质、文案层级和商业表达；不得擅自移动元素、换背景、增加道具或重做版式。",
            "尺寸信息保留例外：参考底图中与原产品有关的可见尺寸数据允许并应原样保留，包括数值、单位、尺寸线、箭头、角度、标注位置、对照关系和排版样式；不要删除、翻译、换算、改写或重新估算这些尺寸。替换产品后，让尺寸线和标注自然对齐新产品，同时保持原有数值不变。",
            "真实融合：根据底图中原产品的摆放位置、大小、角度、透视、遮挡关系和光线，把用户产品自然放入同一位置；允许仅为适配用户产品真实长宽比做必要的占位调整。重新计算接触阴影、环境反光、人物握持和遮挡边缘，使替换结果像在原场景中真实拍摄，而不是贴图或悬浮合成。",
            "整套统一规则：每张结果分别以对应复刻参考图为底图完成产品替换。统一遵循参考套图已有的色板、摄影质感、光线逻辑、字体系统、文案语气和产品修图标准，不得自行切换视觉风格。",
            `目标平台：${commercePlatformLabel}，优先满足 Amazon 商品图库的移动端可读性、清晰主体与安全边距。画面比例 1:1，输出 2K。除允许原样保留的尺寸标注外，画面可见文案使用${outputLanguagePromptLabel}；如其他参考图文字无法由产品事实证明，应改写为不虚构规格、功效、认证、数字或优惠的安全表达。`,
            supplementalRequirement ? `用户补充要求：${supplementalRequirement}` : "用户未填写补充要求，直接完成产品替换，不要要求用户继续补充。",
            "产品真实性底线：严格保留用户产品的款式、轮廓、真实颜色、材质、包装文字、Logo、可见配件与结构比例。除用户明确允许保留的参考图尺寸信息外，不要混合两个产品的特征，不要添加产品图中不存在的组件、功能、认证、成分或效果。输出前检查原产品已经完全消失、尺寸信息完整、用户产品身份准确、边缘与光影自然。直接返回最终图片，不要输出分析、提示词或解释。",
          ].join("\n\n");

          let lastError = `第 ${index + 1} 张复刻图生成失败。`;
          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              const response = await fetch("/api/image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  prompt: imagePrompt,
                  count: 1,
                  aspect: "square",
                  sizePreset: "2k",
                  referenceImages: referencePayload,
                  requireReference: true,
                  promptProfile: VISUAL_WORKBENCH_PROMPT_PROFILE,
                }),
              });
              const data = (await response.json().catch(() => ({}))) as { imageUrl?: string; imageUrls?: string[]; model?: string; error?: string };
              const imageUrl = data.imageUrls?.[0] || data.imageUrl;
              if (response.ok && imageUrl) {
                return {
                  id: `main-image-replication-${batchStartedAt}-${index + 1}`,
                  title: `Amazon 复刻展示图 ${index + 1}`,
                  category: "主图",
                  source: imageUrl,
                  prompt: imagePrompt,
                  status: "completed",
                  createdAt: batchStartedAt + index,
                  mode: "作图模式 · 复刻",
                  model: data.model || "gpt-image-2",
                  ratio: "1:1",
                  quality: "2K",
                  slotIndex: index,
                };
              }

              lastError = data.error || `第 ${index + 1} 张复刻图生成失败（HTTP ${response.status}）。`;
              if (!isRetryableReplicationFailure(response.status, lastError) || attempt === 2) throw new Error(lastError);
            } catch (error) {
              lastError = error instanceof Error ? error.message : lastError;
              if (attempt === 2 || !isRetryableReplicationFailure(0, lastError)) throw new Error(lastError);
            }
            await waitForReplicationRetry(1400 * (attempt + 1) + index * 120);
          }
          throw new Error(lastError);
        } finally {
          setMainImageReplicationProgress((current) => ({ ...current, completed: current.completed + 1 }));
        }
      });

      const results = await Promise.allSettled(tasks.map((task) => task()));
      const completedRecords = results
        .filter((result): result is PromiseFulfilledResult<CaseItem> => result.status === "fulfilled")
        .map((result) => result.value)
        .sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));
      const failedIndexes = results.flatMap((result, resultIndex) => result.status === "rejected" ? [targetIndexes[resultIndex]] : []);
      setLatestMainImageReplicationImages(completedRecords);
      if (completedRecords.length) {
        setVideoRecords((current) => [...completedRecords, ...current.filter((item) => !completedRecords.some((record) => String(record.id) === String(item.id)))]);        const saveResponse = await fetch("/api/creative-records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records: completedRecords }),
        });
        if (!saveResponse.ok && !failedIndexes.length) {
          setMainImageReplicationError("图片已全部生成，但保存到作品记录失败；当前结果仍可查看。");
        }
      }
      if (failedIndexes.length) {
        setMainImageReplicationError(`第 ${failedIndexes.map((index) => index + 1).join("、")} 张在自动重试后仍未生成，其他图片已保留。`);
      } else if (completedRecords.length) {
        setMainImageReplicationError("");
      }
    } catch (error) {
      setMainImageReplicationError(error instanceof Error ? error.message : "复刻图片生成失败，请稍后重试。");
    } finally {
      setIsGeneratingMainImageReplication(false);
    }
  };

  const handleGenerateClick = async (
    videoAction: "generate" | "script" = "generate",
    appendVideoDraftBatch = false,
  ) => {
    if (mode === "视频" && !isWorkflowTab && videoAction === "generate" && !isReplicateVideoMode) {
      await handleDirectVideoGeneration();
      return;
    }

    if (mode === "主图" && !isWorkflowTab) {
      if (isReplicateMainImageMode) {
        await handleMainImageReplication();
      } else {
        await handleMainImageSellingPointAnalysis();
      }
      return;
    }

    if (mode === "详情页" && !isWorkflowTab) {
      setPage("create");
      return;
    }

    const isWorkflowDraft = isWorkflowTab;
    const shouldAppendVideoDrafts = appendVideoDraftBatch && videoAction === "script" && mode === "视频" && !isWorkflowDraft;
    const existingVideoDrafts = shouldAppendVideoDrafts ? videoDraftVersions : [];
    const videoDraftStartIndex = existingVideoDrafts.length;
    const requiresReplicateInputs = isReplicateVideoMode && !isWorkflowDraft;
    const activeSourceImages = isWorkflowDraft ? workflowProductImages : referenceImages;
    const hasPendingReferenceProcessing = activeSourceImages.some((image) => image.processingStatus === "processing");
    const failedReference = activeSourceImages.find((image) => image.processingStatus === "error");
    const replicateVideoReferences = referenceImages.filter((image) =>
      image.referenceId
      && image.processingStatus === "ready"
      && image.mimeType?.startsWith("video/")
      && (image.frameDataUrls?.length ?? 0) >= 6,
    );
    const replicateProductReferences = referenceImages.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/"));
    const workflowProductReferences = workflowProductImages.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/"));
    const usableReferences = isWorkflowDraft ? workflowProductReferences : requiresReplicateInputs ? [...replicateVideoReferences, ...replicateProductReferences] : replicateProductReferences;
    const replicateFrameEntries = replicateVideoReferences.flatMap((image) =>
      (image.frameDataUrls ?? []).map((url, index) => ({
        url,
        timeSeconds: image.frameTimesSeconds?.[index] ?? index,
      })),
    );
    const imageParts: ChatContentPart[] = requiresReplicateInputs
      ? [
          {
            type: "text",
            text: `以下 ${replicateFrameEntries.length} 张图片，是参考视频从开头到结尾按时间顺序抽取的关键帧。每张图前都标明原片时间。必须先还原这一条真实事件链，不要把它们当作互不相关的灵感图。`,
          },
          ...replicateFrameEntries.flatMap<ChatContentPart>((frame, index) => [
            {
              type: "text",
              text: `参考视频关键帧 ${index + 1}/${replicateFrameEntries.length}｜原片时间 ${frame.timeSeconds.toFixed(2)} 秒`,
            },
            { type: "image_url", image_url: { url: frame.url } },
          ]),
          {
            type: "text",
            text: `以下 ${replicateProductReferences.length} 张图片，是必须替换进新视频的产品图；它们不是参考视频的后续画面。`,
          },
          ...replicateProductReferences.map<ChatContentPart>((image) => ({ type: "image_url", image_url: { url: image.dataUrl! } })),
        ]
      : usableReferences.map<ChatContentPart>((image) => ({ type: "image_url", image_url: { url: image.dataUrl! } }));

    if (requiresReplicateInputs && (replicateVideoReferences.length === 0 || replicateProductReferences.length === 0)) {
      setVideoDraftError(failedReference?.processingError || (hasPendingReferenceProcessing
        ? "AI 正在上传视频并提取关键帧，请等待素材显示“已就绪”后再分析。"
        : replicateVideoReferences.length === 0
          ? `请先上传 1 个参考视频；系统会自动提取 ${replicateVideoFrameCount} 个带时间标记的关键帧用于分析。`
          : "请至少上传 1 张替换产品图，让 AI 把新产品自然改编进剧情。"));
      if (!shouldAppendVideoDrafts) {
        setVideoDraftVersions([]);
        setActiveDraftId(null);
      }
      return;
    }

    // 创意视频模式（非工作流、非复刻）允许纯文字生成，不强制要求参考图；
    // 工作流/复刻模式仍需要上传素材
    if ((isWorkflowDraft || requiresReplicateInputs) && (usableReferences.length === 0 || imageParts.length === 0)) {
      if (hasPendingReferenceProcessing) {
        setVideoDraftError("参考视频或产品图片正在处理中，请稍等一下再开始分析。");
        if (!shouldAppendVideoDrafts) {
          setVideoDraftVersions([]);
          setActiveDraftId(null);
        }
        return;
      }
      setVideoDraftError(isWorkflowDraft ? "请先上传至少 1 张产品图，再开始生成套图。" : "请先上传产品参考图，再生成视频草稿。");
      if (!shouldAppendVideoDrafts) {
        setVideoDraftVersions([]);
        setActiveDraftId(null);
      }
      return;
    }

    // 工作流模式下：用户没自定义工作流时，使用内置电商主图工作流兜底
    const effectiveWorkflow = isWorkflowDraft ? (selectedWorkflow ?? builtinEcommerceWorkflow) : null;
    const hasProductImage = usableReferences.some((image) => image.dataUrl && image.mimeType?.startsWith("image/"));
    const workflowImageJobs = isWorkflowDraft && effectiveWorkflow && hasProductImage ? getWorkflowImagePromptJobs(effectiveWorkflow, workflowMainImageCount) : [];
    if (isWorkflowDraft && !hasProductImage) {
      setVideoDraftError("请先上传至少 1 张产品图，再开始生成图片。");
      if (!shouldAppendVideoDrafts) {
        setVideoDraftVersions([]);
        setActiveDraftId(null);
      }
      return;
    }

    setIsGeneratingVideoDraft(true);
    setVideoDraftError("");
    setVideoDraftCopyState(null);
    if (!shouldAppendVideoDrafts) {
      setVideoDraftVersions([]);
      setActiveDraftId(null);
      if (requiresReplicateInputs) setReplicateBlueprintText("");
    }
    if (isWorkflowDraft) {
      setLatestWorkflowImages([]);
      setWorkflowGenerationProgress({ completed: 0, total: workflowImageJobs.length });
    }

    let backgroundVideoAnalysisSubmitted = false;
    try {
      if (isWorkflowDraft && effectiveWorkflow) {
        const productReferences = usableReferences.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/")).slice(0, 4);
        const styleReferences = workflowStyleImages.filter((image) => image.dataUrl && image.mimeType?.startsWith("image/")).slice(0, 3);
        const fontReferenceImages = (effectiveWorkflow.workflowFontReferenceImages ?? []).slice(0, 2);
        const batchStartedAt = Date.now();
        const workflowFontInstruction = effectiveWorkflow.workflowFontReference?.trim()
          ? `参考字体要求：本套图片中的文字、标题、标签或画面字体必须参考以下字体风格，不要使用不匹配的随机字体：${effectiveWorkflow.workflowFontReference.trim()}。如果画面中没有文字，也要让整体排版气质与该字体风格一致。`
          : "";
        const workflowFontImageInstruction = fontReferenceImages.length
          ? "已附加字体参考图。字体参考图是本次生成的强约束：所有标题、标签、文案、品牌字样、装饰文字必须参考字体参考图的字形、笔画粗细、圆角/衬线特征、字重、字距和标题气质；不要使用默认字体或随机字体。字体参考图只用于参考字体，不要把字体参考图里的完整画面、背景、产品或无关元素复制到成图中。"
          : "";
        const referenceOrderInstruction = [
          "参考图顺序说明：",
          productReferences.length ? `1. 前 ${productReferences.length} 张是产品图，必须作为整套商品图的核心产品主体。` : "",
          fontReferenceImages.length ? `2. 接下来 ${fontReferenceImages.length} 张是字体参考图，只用于字体、标题、标签和文字排版风格，优先级高于普通风格参考图。` : "",
          styleReferences.length ? `3. 接下来 ${styleReferences.length} 张是本次选择的设计参考图，只用于提取画面语言、色调、版式气质与视觉层级。` : "",
          "4. 每条提示词对应的工作流参考图只用于场景、构图、色调和细节参考。",
        ]
          .filter(Boolean)
          .join("\n");

        const sharedReferencePayload = [
          ...productReferences.map((image, index) => ({
            name: `产品图${index + 1}-${image.name}`,
            mimeType: image.mimeType || "image/png",
            dataUrl: image.dataUrl,
          })),
          ...fontReferenceImages.map((image, index) => ({
            name: `字体参考图${index + 1}-${image.name || "font-reference.png"}`,
            mimeType: "image/png",
            dataUrl: image.dataUrl,
          })),
          ...styleReferences.map((image, index) => ({
            name: `设计参考图${index + 1}-${image.name || "style-reference.png"}`,
            mimeType: image.mimeType || "image/png",
            dataUrl: image.dataUrl,
          })),
        ];
        const generationResults = await Promise.allSettled(
          workflowImageJobs.map(async (job): Promise<CaseItem> => {
            try {
              const referencePayload = [
                ...sharedReferencePayload,
                ...job.images.slice(0, 2).map((image, index) => ({
                  name: `工作流参考图${job.index}-${index + 1}-${image.name || "reference.png"}`,
                  mimeType: "image/png",
                  dataUrl: image.dataUrl,
                })),
              ];
              const imagePrompt = [
                `工作流：${effectiveWorkflow.name}`,
                `目标跨境电商平台：${commercePlatformLabel}`,
                `输出语言：${outputLanguagePromptLabel}`,
                `本套商品图 ${job.index}/${workflowImageJobs.length}：${job.angle}`,
                `采用提示词${job.sourceIndex ? ` ${job.sourceIndex}` : ""}：${job.prompt}`,
                promptText.trim() ? `用户补充提示词：${promptText.trim()}` : "",
                referenceOrderInstruction,
                workflowFontInstruction,
                workflowFontImageInstruction,
                `成套一致性要求：保持同一产品外观、品牌色、标题字体体系、光线质感、色彩层级和视觉精度。所有文案使用${outputLanguagePromptLabel}，标题、副标题、卖点文案的字体风格必须统一。`,
                `差异化要求：这是第 ${job.index} 张独立主图，只输出一张完整单图；采用与其他主图不同的构图、镜头、卖点和元素位置，呈现多场景、多模块、多亮点的复杂排版，具有高级感与精美质感，避免套版感和相似排版。不要九宫格、不要拼贴、不要联系表、不要在一张画布里放多个版本。`,
                "请以用户上传的产品图作为唯一核心产品主体；其余参考图只用于风格、场景、构图、光线、色调或字体参考，绝不能原封不动输出参考图。直接返回最终主图。",
              ]
                .filter(Boolean)
                .join("\n\n");

              const response = await fetch("/api/image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  prompt: imagePrompt,
                  count: 1,
                  sizePreset: "2k",
                  referenceImages: referencePayload,
                  requireReference: true,
                  promptProfile: VISUAL_WORKBENCH_PROMPT_PROFILE,
                }),
              });
              const data = (await response.json()) as { imageUrl?: string; imageUrls?: string[]; error?: string };
              const imageUrl = data.imageUrls?.[0] || data.imageUrl;
              if (!response.ok || !imageUrl) throw new Error(data.error || `主图 ${job.index} 生成失败。`);

              return {
                id: `workflow-image-${batchStartedAt}-${job.index}`,
                title: `${effectiveWorkflow.name} · 套图 ${job.index}`,
                category: "主图",
                source: imageUrl,
                prompt: job.prompt,
                status: "completed",
                createdAt: batchStartedAt + job.index,
                mode: "工作流",
                model: "gpt-image",
                ratio: "1:1",
                quality: "2K",
              };
            } finally {
              setWorkflowGenerationProgress((current) => ({ ...current, completed: current.completed + 1 }));
            }
          }),
        );
        const generatedRecords = generationResults
          .filter((result): result is PromiseFulfilledResult<CaseItem> => result.status === "fulfilled")
          .map((result) => result.value)
          .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
        const failedCount = generationResults.length - generatedRecords.length;
        if (!generatedRecords.length) {
          const firstFailure = generationResults.find((result): result is PromiseRejectedResult => result.status === "rejected");
          throw new Error(firstFailure?.reason instanceof Error ? firstFailure.reason.message : "工作流没有返回图片。");
        }

        setLatestWorkflowImages(generatedRecords);
        setVideoRecords((current) => [...generatedRecords, ...current]);        const saveResponse = await fetch("/api/creative-records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ records: generatedRecords }),
        });
        if (!saveResponse.ok) {
          setVideoDraftError("图片已生成，但项目版本保存失败，请稍后重试。");
        } else if (failedCount) {
          setVideoDraftError(`已同时提交 ${workflowImageJobs.length} 张，成功 ${generatedRecords.length} 张、失败 ${failedCount} 张。失败项可再次生成。`);
        }
        return;
      }

      const workflowPromptBundle = getWorkflowPromptBundle(selectedWorkflow);
      const targetVideoDurationSeconds = Math.max(1, Number.parseInt(videoDraftSettings.duration, 10) || 5);
      const targetVideoDurationLabel = `${targetVideoDurationSeconds} 秒`;
      const durationStageEnds = [0.2, 0.35, 0.6, 0.82].map((ratio) =>
        Number((targetVideoDurationSeconds * ratio).toFixed(1)),
      );
      const exactDurationTimeline = [
        `开头钩子 0.0–${durationStageEnds[0].toFixed(1)} 秒`,
        `信任桥梁 ${durationStageEnds[0].toFixed(1)}–${durationStageEnds[1].toFixed(1)} 秒`,
        `价值锚点 ${durationStageEnds[1].toFixed(1)}–${durationStageEnds[2].toFixed(1)} 秒`,
        `事实证明 ${durationStageEnds[2].toFixed(1)}–${durationStageEnds[3].toFixed(1)} 秒`,
        `行动号召 ${durationStageEnds[3].toFixed(1)}–${targetVideoDurationSeconds.toFixed(1)} 秒`,
      ].join("；");
      const durationConstraint = requiresReplicateInputs
        ? buildReplicateDurationConstraint(targetVideoDurationSeconds)
        : [
            `【最高优先级时长约束】用户当前选择的视频时长是 ${targetVideoDurationLabel}。`,
            `10 个脚本中的每一个都必须制作成恰好 ${targetVideoDurationLabel}，不得沿用示例中的 15 秒或 25–35 秒。`,
            `请严格使用这条连续时间表：${exactDurationTimeline}。`,
            `每个版本都要明确写“目标时长：${targetVideoDurationLabel}”；“动作/台词/时间轴”必须从 0.0 秒开始，到 ${targetVideoDurationSeconds}.0 秒结束，所有分段连续、无重叠、无空档，分段时长总和必须等于 ${targetVideoDurationLabel}。`,
            `按自然拉美西班牙语口播速度控制文案量；时长较短时压缩台词和镜头，可合并相邻转化环节，但不得让口播超出 ${targetVideoDurationLabel}。`,
          ].join("\n");
      const differenceConstraint = requiresReplicateInputs
        ? buildReplicateDraftDifferenceConstraint(existingVideoDrafts, videoDraftStartIndex)
        : buildVideoDraftDifferenceConstraint(existingVideoDrafts, videoDraftStartIndex);
      const firstRequestedVersion = videoDraftStartIndex + 1;
      const lastRequestedVersion = videoDraftStartIndex + 10;
      const draftPromptByMode = isWorkflowDraft
        ? workflowPromptBundle || "请根据上传的产品图，按当前工作流里的 10 份提示词输出可确认的创作版本。"
        : videoDraftSettings.mode === "replicate"
          ? videoDraftReplicatePrompt
          : videoDraftSettings.mode === "tvc"
            ? videoDraftTvcPrompt
            : videoDraftAnalysisPrompt;
      const userText = [
        draftPromptByMode,
        "",
        !isWorkflowDraft ? durationConstraint : "",
        "",
        !isWorkflowDraft ? videoSpanishLanguageConstraint : "",
        "",
        !isWorkflowDraft ? differenceConstraint : "",
        "",
        isWorkflowDraft ? `目标跨境电商平台：${commercePlatformLabel}` : "",
        isWorkflowDraft ? `输出语言：${outputLanguagePromptLabel}` : "",
        "",
        isWorkflowDraft && selectedWorkflow
          ? [
              `已选择工作流：${selectedWorkflow.name}`,
              `工作流说明：${selectedWorkflow.desc || "来自自定义的人设"}`,
              `本次套图数量：${workflowMainImageCount}张`,
              "请只按照这个工作流下方配置的 10 份提示词分析上传的产品图，并输出可逐条确认的版本。不要要求用户重新上传素材。",
            ].join("\n")
          : "",
        "",
        requiresReplicateInputs ? `参考视频：${replicateVideoReferences.map((item) => item.name).join("、")}（原片约 ${formatReplicateDuration(replicateVideoReferences[0]?.durationSeconds) || "未知时长"}，已按时间顺序提取 ${replicateVideoReferences.flatMap((item) => item.frameDataUrls ?? []).length} 个带时间标记的关键帧）。替换产品图：${replicateProductReferences.map((item) => item.name).join("、")}。必须复刻第一阶段锁定的同一条剧情事件链，只允许换产品、人物外观/身份、相似功能场景、美术与镜头执行；不要重新构思开场、矛盾、转折、解决过程或结局。` : "",
        isWorkflowDraft
          ? `用户补充提示词：${promptText.trim() || "无"}`
          : `用户在“创作要求”中填写的制作要求：${promptText.trim() || "未填写。请依据已上传产品图识别出的真实产品信息完成分析，不得虚构品牌、型号、功能、参数或合规承诺。"}\n必须以这份制作要求作为 10 个脚本的创作方向；它未明确的信息再根据产品图和固定分析框架补全。`,
        "",
        "",
        isWorkflowDraft
          ? `请严格输出 10 个版本，并使用“版本 1 - 中文标题”到“版本 10 - 中文标题”作为每个版本标题。版本标题使用简体中文，具体脚本、口播、字幕和画面文案使用${outputLanguagePromptLabel}。`
          : `请严格输出 10 个版本，并使用“版本 ${firstRequestedVersion} - 中文标题 / Título en español”到“版本 ${lastRequestedVersion} - 中文标题 / Título en español”作为每个版本标题。脚本面向 TikTok Shop 西语受众；分析说明使用简体中文，实际旁白、人物台词、固定字幕、画面文案、Caption 和 CTA 全部使用自然的拉美西班牙语，不提供英语版本，不把中文对照写入成片字段。不要输出这 10 个版本之外的前言、总结或制作思路。`,
        imageParts.length > 0 ? "不要要求用户重新上传图片，必须先识别图片中的产品再输出。" : "本次没有上传参考图，请根据用户补充提示词的描述进行创意发想，输出 10 个差异化的视频版本。",
      ].join("\n");
      const content: ChatContentPart[] = [{ type: "text", text: userText }, ...imageParts];
      const response = await fetch("/api/video-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content:
                isWorkflowDraft
                  ? `你是专注 ${commercePlatformLabel} 跨境电商本土化短视频广告的高转化脚本分析师。请识别用户上传图片中的产品，以${outputLanguagePromptLabel}完成脚本内容，输出完整、结构化、可复制的 10 个视频版本。`
                  : requiresReplicateInputs
                    ? `你是短视频复刻导演、分镜师与商品广告脚本分析师。第一阶段输出的剧情事件链是不可改写的事实约束；所有 10 个版本都必须保留相同的开场事件、人物目标、动作顺序、因果关系、冲突、转折、产品介入位置与结局功能，只更换产品、人物设定、相似功能场景和视听执行。不得用通用带货模板或自己想到的新故事覆盖原剧情。${videoSpanishLanguageConstraint} 每个方案必须严格等于 ${targetVideoDurationLabel}，时间轴从 0.0 秒连续覆盖到 ${targetVideoDurationSeconds}.0 秒。替换产品图片与用户明确填写的信息是唯一产品事实来源，不得虚构品牌、型号、参数、功效、认证、优惠、库存或合规承诺。`
                  : `你是专注 TikTok Shop 西语受众的高转化广告专家与脚本分析师。基于用户上传的产品图和“创作要求”，严格执行用户提供的固定分析框架，输出 10 个完整、结构化、可直接用于视频生成的脚本版本。${videoSpanishLanguageConstraint} 每个脚本必须严格等于用户选择的 ${targetVideoDurationLabel}，时间轴必须从 0.0 秒连续覆盖到 ${targetVideoDurationSeconds}.0 秒。产品图片与用户明确填写的信息是唯一事实来源，不得虚构品牌、型号、参数、功效、认证、优惠、库存或合规承诺。`,
            },
            { role: "user", content },
          ],
          startIndex: videoDraftStartIndex,
          append: shouldAppendVideoDrafts,
          ...(requiresReplicateInputs
            ? {
                analysisMode: "replicate",
                replicateFrameTimes: replicateFrameEntries.map((frame) => frame.timeSeconds),
              }
            : {}),
        }),
      });

      const data = await response.json() as { task?: VideoAnalysisTaskState; error?: string };
      if (!response.ok || !data.task) throw new Error(data.error || "视频草稿分析任务创建失败，请稍后重试。");
      if (shouldAppendVideoDrafts && videoGenerationBatches.length) {
        setCollapsedVideoGenerationBatchIds((current) => collapseVideoGenerationBatches(current, videoGenerationBatches));
      }
      setActiveDraftId(null);
      backgroundVideoAnalysisSubmitted = true;
      setVideoAnalysisTaskId(data.task.id);
      setVideoAnalysisTaskPhase(data.task.status === "analyzing" ? "analyzing" : "queued");
      try {
        window.sessionStorage.setItem(videoAnalysisTaskSessionStorageKey, data.task.id);
      } catch {
        // The task still runs on the server; only reload recovery is unavailable.
      }
    } catch (error) {
      setVideoDraftError(error instanceof Error ? error.message : "视频草稿分析失败，请稍后重试。");
    } finally {
      if (!backgroundVideoAnalysisSubmitted) setIsGeneratingVideoDraft(false);
    }
  };

  const allCases = useMemo(() => [...videoRecords, ...cases], [videoRecords]);

  const renderNav = (items: Array<{ key: PageKey; label: string; icon: typeof Home; chevron?: boolean; badge?: string }>) =>
    items.map((item) => {
      const Icon = item.icon;
      // 「工作流」激活态基于 activePromptTab（因为它映射到 page=home）；
      // 「首页」在工作流激活时不亮，避免两个同时高亮
      const active = item.key === "create"
        ? page === "create"
        : item.key === "home"
          ? (page === "home" && !isWorkflowTab)
          : page === item.key;
      return (
        <button
          key={item.key}
          type="button"
          aria-current={active ? "page" : undefined}
          onClick={() => {
            // 「Ai对话」是跨组件导航：直接切到对话窗口，不在 Dashboard 内渲染
            if (item.key === "assets") {
              onOpenChat();
              setMobileNavOpen(false);
              return;
            }
            // 「工作流」走独立的 WorkflowStudio 页面（全新开发）
            if (item.key === "create") {
              setPage("create");
              setActivePromptTab("视频");
              setMobileNavOpen(false);
              return;
            }
            // 「首页」回到默认作图模式（从工作流返回时需要重置 activePromptTab）
            if (item.key === "home") {
              setPage("home");
              setActivePromptTab("主图");
              setMobileNavOpen(false);
              return;
            }
            setPage(item.key);
            setMobileNavOpen(false);
          }}
          className={`qyh-sidebar-nav-item relative flex h-11 w-full items-center gap-3 rounded-[8px] px-4 text-sm ${
            active
              ? darkMode
                ? "bg-white/[.10] font-semibold text-white shadow-[0_10px_24px_rgba(0,0,0,.2)]"
                : "bg-white font-semibold text-[#18181b] shadow-[0_8px_24px_rgba(24,24,27,.09)]"
              : darkMode
                ? "text-white/60 hover:bg-white/[.07] hover:text-white"
                : "text-[#62636a] hover:bg-white/70 hover:text-[#18181b]"
          }`}
        >
          {active ? <span aria-hidden className="qyh-nav-active-rail absolute left-1 h-5 w-[3px] rounded-full bg-[#c7f64a]" /> : null}
          <Icon className={`h-5 w-5 transition-[color,transform] duration-200 ${active ? "translate-x-0.5 text-[#c7f64a]" : ""}`} />
          <span>{item.label}</span>
          {"badge" in item && item.badge ? <span className="absolute left-[82px] top-[-12px] rounded-full bg-[linear-gradient(90deg,#ff6fa8,#ffb24f)] px-2 py-0.5 text-[11px] font-bold text-white shadow">{item.badge}</span> : null}
          {"chevron" in item && item.chevron ? <ChevronRight className={`ml-auto h-4 w-4 ${darkMode ? "text-white/38" : "text-[#8b8d96]"}`} /> : null}
        </button>
      );
    });

  const renderReferenceUploadModule = ({
    items,
    inputRef,
    accept,
    uploadType,
    label,
    emptyText,
    icon,
    onUpload,
    onRemove,
  }: {
    items: ReferenceImage[];
    inputRef: RefObject<HTMLInputElement | null>;
    accept: string;
    uploadType: "image" | "video";
    label: string;
    emptyText: string;
    icon: ReactNode;
    onUpload?: (event: ChangeEvent<HTMLInputElement>) => void;
    onRemove?: (id: string) => void;
  }) => (
    <div className={`flex min-h-[118px] items-center gap-4 rounded-[14px] border p-3 ${darkMode ? "border-white/10 bg-white/[.04]" : "border-[#dbdce2] bg-[#f8f8fa]"}`}>
      <input ref={inputRef} type="file" accept={accept} multiple={uploadType === "image"} className="hidden" onChange={onUpload ?? ((event) => handleReferenceUpload(event, uploadType))} />
      <div className="relative h-[92px] w-[150px] shrink-0 overflow-visible">
        {items.length > 0 ? (
          <div className="qyh-reference-stack group absolute left-0 top-0 h-[92px] w-[150px] overflow-visible" role="list" aria-label={label}>
            {items.slice(0, 6).map((image, index) => (
              <div
                key={image.id}
                className={`qyh-reference-stack-item group/item h-[82px] w-[82px] overflow-hidden rounded-[13px] border shadow-[0_12px_26px_rgba(15,23,42,.18)] ${darkMode ? "border-white/18 bg-[#222329]" : "border-white bg-[#f4f4f6]"}`}
                style={{
                  "--stack-x": `${Math.min(index, 4) * 10}px`,
                  "--open-x": `${index * 58}px`,
                  "--stack-rotate": `${(index - Math.min(items.length - 1, 3) / 2) * -5}deg`,
                  "--stack-z": items.length - index,
                } as React.CSSProperties}
                role="listitem"
              >
                {image.mimeType?.startsWith("video/") ? (
                  <video src={image.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  <img src={image.url} alt={`${label} ${index + 1}`} className="h-full w-full object-cover" />
                )}
                {image.processingStatus === "processing" ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/48 text-white" role="status" aria-label={`${image.name} 正在处理`}>
                    <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={1.8} />
                  </span>
                ) : image.processingStatus === "error" ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-red-950/68 text-red-100" role="status" aria-label={`${image.name} 处理失败`}>
                    <X className="h-5 w-5" strokeWidth={2} />
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => (onRemove ? onRemove(image.id) : removeReferenceImage(image.id))}
                  className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/95 text-[#536074] shadow transition group-hover/item:opacity-100 ${image.processingStatus === "error" ? "opacity-100" : "opacity-0"}`}
                  aria-label={`删除${label} ${index + 1}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {items.length > 6 ? (
              <span className="absolute left-[66px] top-[62px] z-[22] rounded-full bg-white/95 px-2 py-1 text-[11px] font-black text-[#697386] shadow-[0_8px_18px_rgba(15,23,42,.16)]">
                +{items.length - 6}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="absolute left-1 top-[62px] z-[24] flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#8b8e98] shadow-[0_8px_18px_rgba(24,24,27,.16)] ring-1 ring-black/5 transition hover:scale-105 hover:bg-white hover:text-[#9fbd38]"
              aria-label={label}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={`qyh-upload-pulse flex h-[84px] w-[84px] flex-col items-center justify-center gap-1 rounded-[14px] transition ${darkMode ? "bg-white/[.06] text-white/42 hover:bg-[#c7f64a]/10 hover:text-[#c7f64a]" : "bg-[#edeef1] text-[#8b8e98] hover:bg-[#f0f1f3] hover:text-[#9fbd38]"}`}
            aria-label={label}
          >
            {icon}
          </button>
        )}
      </div>
      <div className="min-w-0 text-left">
        <p className={`text-sm font-semibold ${darkMode ? "text-white/86" : "text-[#2f3035]"}`}>{label}</p>
        <p className={`mt-1 text-xs leading-5 ${darkMode ? "text-white/54" : "text-[#62646d]"}`} aria-live="polite">
          {!items.length
            ? emptyText
            : items.some((item) => item.processingStatus === "processing")
              ? uploadType === "video" ? "正在安全上传并提取关键帧…" : "正在优化图片…"
              : items.some((item) => item.processingStatus === "error")
                ? items.find((item) => item.processingStatus === "error")?.processingError || "处理失败，请删除后重试"
                : uploadType === "video"
                  ? `${formatReplicateDuration(items[0]?.durationSeconds)} · ${formatReplicateFileSize(items[0]?.sizeBytes ?? 0)} · 已提取 ${items[0]?.frameDataUrls?.length ?? 0} 帧`
                  : `${items.length} 张已就绪`}
        </p>
        {items.length > 0 && items.every((item) => item.processingStatus === "ready") ? (
          <span className={`mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold ${darkMode ? "text-[#dff79f]" : "text-[#61751b]"}`}>
            <CheckCircle2 className="h-3.5 w-3.5" /> 已就绪
          </span>
        ) : null}
      </div>
    </div>
  );

  const renderWorkflowPicker = () =>
    openWorkflowPicker ? (
      <div className={`absolute left-0 right-0 top-[calc(100%+8px)] z-50 rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`} role="listbox">
        <div className="qyh-dropdown-scroll max-h-[286px] overflow-y-auto py-1">
          {customWorkflows.length ? (
            customWorkflows.map((workflow) => {
              const selected = workflow.id === selectedWorkflowId;
              return (
                <button
                  key={workflow.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedWorkflowId(workflow.id);
                    setOpenWorkflowPicker(false);
                  }}
                  className={`flex w-full items-start justify-between gap-3 rounded-[10px] px-3 py-2 text-sm transition ${
                    selected
                      ? darkMode
                        ? "bg-[#c7f64a]/16 font-semibold text-[#dff79f]"
                        : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                      : darkMode
                        ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                        : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{workflow.name}</span>
                    <span className={`mt-0.5 block truncate text-xs font-normal ${darkMode ? "text-white/42" : "text-[#7c8798]"}`}>{workflow.desc || "自定义工作流"}</span>
                  </span>
                  {selected ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                </button>
              );
            })
          ) : (
            <p className={`px-3 py-3 text-xs ${darkMode ? "text-white/48" : "text-[#7c8798]"}`}>自定义里还没有人设</p>
          )}
        </div>
      </div>
    ) : null;

  const renderWorkflowSelectModule = () => (
    <div className={`relative flex min-h-[118px] items-center gap-4 rounded-[14px] border p-3 ${darkMode ? "border-white/10 bg-white/[.04]" : "border-[#dbdce2] bg-[#f8f8fa]"}`}>
      <button
        type="button"
        onClick={() => setOpenWorkflowPicker((value) => !value)}
        className={`flex h-[84px] w-[84px] shrink-0 flex-col items-center justify-center gap-1 rounded-[14px] transition ${darkMode ? "bg-white/[.06] text-white/42 hover:bg-[#c7f64a]/10 hover:text-[#c7f64a]" : "bg-[#edeef1] text-[#8b8e98] hover:bg-[#f0f1f3] hover:text-[#9fbd38]"}`}
        aria-label="选择套图工作流"
        aria-haspopup="listbox"
        aria-expanded={openWorkflowPicker}
      >
        <Wand2 className="h-7 w-7" />
      </button>
      <div className="min-w-0 flex-1 text-left">
        <p className={`text-sm font-semibold ${darkMode ? "text-white/86" : "text-[#1f2937]"}`}>选择套图模板</p>
        <button
          type="button"
          onClick={() => setOpenWorkflowPicker((value) => !value)}
          className={`mt-1 flex max-w-full items-center gap-2 rounded-[9px] border px-3 py-1.5 text-left text-xs transition ${darkMode ? "border-white/10 bg-white/[.04] text-white/64 hover:bg-white/[.07]" : "border-[#dbe7f4] bg-white text-[#697486] hover:bg-[#f6fbff]"}`}
          aria-haspopup="listbox"
          aria-expanded={openWorkflowPicker}
        >
          <span className="min-w-0 truncate">{selectedWorkflow?.name ?? "选择套图工作流"}</span>
          <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${openWorkflowPicker ? "rotate-180" : ""}`} />
        </button>
        <p className={`mt-1 truncate text-xs ${darkMode ? "text-white/42" : "text-[#7c8798]"}`}>
          {selectedWorkflow?.desc || "读取已保存的产品事实与套图规则"}
        </p>
      </div>
      {renderWorkflowPicker()}
    </div>
  );

  const renderHome = () => (
    <>
      <section className="qyh-reveal relative z-40 mx-auto max-w-[1080px] pt-5 text-left md:pt-12">
        <div className="flex items-end justify-between gap-10">
          <div>
            <h1 className="text-3xl font-bold tracking-[-0.03em] md:text-4xl">创建商品视觉项目</h1>
            <p className={`mt-3 max-w-2xl text-sm leading-7 md:text-base ${darkMode ? "text-[#adb0b8]" : "text-[#62636a]"}`}>上传真实产品资料，选择平台、市场与输出类型。先确认产品事实和图片规划，再生成最终视觉。</p>
          </div>
          <div className="hidden shrink-0 items-center gap-2 xl:flex">
            <span className={`text-xs ${darkMode ? "text-white/38" : "text-[#8b95a5]"}`}>自动保存已开启</span>
            <WorkspaceStatus darkMode={darkMode} compact />
          </div>
        </div>

        <div className="mt-10 flex justify-center">
          <div
            role="tablist"
            aria-label="选择创作模式"
            data-testid="workspace-mode-switcher"
            className="qyh-mode-selector grid h-14 w-full max-w-[580px] grid-cols-3 rounded-full border border-white/10 bg-[#0f1213]/94 p-1 shadow-[0_16px_44px_rgba(5,9,12,.24)]"
          >
            {modeOptions.map((option, index) => {
              const isSelected = activePromptTab === option;

              return (
                <button
                  key={option}
                  id={`qyh-workspace-mode-${option}`}
                  type="button"
                  role="tab"
                  aria-controls="qyh-creation-prompt-panel"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  data-workspace-mode={option}
                  onClick={() => selectHomeMode(option)}
                  onKeyDown={(event) => handleHomeModeKeyDown(event, index)}
                  className={`min-w-0 rounded-full px-3 text-[15px] font-medium transition-[background-color,color,box-shadow] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c7f64a] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1213] sm:text-base ${
                    isSelected
                      ? "bg-[#dce5e6] text-[#1a1b20] shadow-[inset_0_1px_0_rgba(255,255,255,.9),inset_0_-10px_20px_rgba(76,97,106,.2),0_8px_22px_rgba(0,0,0,.28)]"
                      : "text-white/58 hover:bg-white/[.05] hover:text-white/88"
                  }`}
                >
                  {modeLabels[option]}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id="qyh-creation-prompt-panel"
          role="tabpanel"
          aria-labelledby={`qyh-workspace-mode-${mode}`}
          className={`qyh-prompt-shell mt-7 overflow-visible rounded-[16px] border ${darkMode ? "border-white/12 bg-[#191a1f] shadow-[inset_0_1px_0_rgba(255,255,255,.05),0_20px_56px_rgba(0,0,0,.24)]" : "border-[#d7d8de] bg-[#ffffff] shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_18px_48px_rgba(24,24,27,.09)]"}`}
        >
          <div className="p-5 sm:p-6 md:p-7">
            <div className="flex min-h-[144px] flex-col gap-5 text-left md:flex-row md:gap-7">
              {isWorkflowTab ? (
                <div className="grid w-full gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {renderWorkflowSelectModule()}
                  {renderReferenceUploadModule({
                    items: workflowProductImages,
                    inputRef: workflowProductInputRef,
                    accept: imageUploadAccept,
                    uploadType: "image",
                    label: "产品图",
                    emptyText: "上传 1-10 张产品实拍图",
                    icon: <ImageIcon className="h-7 w-7" />,
                    onUpload: (event) => handleWorkflowImageUpload(event, "product"),
                    onRemove: (id) => removeWorkflowImage(id, "product"),
                  })}
                  {renderReferenceUploadModule({
                    items: workflowStyleImages,
                    inputRef: workflowStyleInputRef,
                    accept: imageUploadAccept,
                    uploadType: "image",
                    label: "设计参考图",
                    emptyText: "上传 1-10 张画面风格参考",
                    icon: <Palette className="h-7 w-7" />,
                    onUpload: (event) => handleWorkflowImageUpload(event, "style"),
                    onRemove: (id) => removeWorkflowImage(id, "style"),
                  })}
                </div>
              ) : isReplicateMainImageMode ? (
                <div className="w-full">
                  <div className="grid gap-3 md:grid-cols-2">
                    {renderReferenceUploadModule({
                      items: replicateStyleImages,
                      inputRef: replicateStyleInputRef,
                      accept: imageUploadAccept,
                      uploadType: "image",
                      label: "上传复刻参考图",
                      emptyText: "上传 1-10 张需要替换原产品的展示图",
                      icon: <Palette className="h-7 w-7" />,
                      onUpload: (event) => handleMainImageReplicateUpload(event, "style"),
                      onRemove: (id) => removeMainImageReplicateImage(id, "style"),
                    })}
                    {renderReferenceUploadModule({
                      items: replicateProductImages,
                      inputRef: replicateMainImageProductInputRef,
                      accept: imageUploadAccept,
                      uploadType: "image",
                      label: "上传需要替换进去的产品图",
                      emptyText: "上传要替换进去的产品正面、背面或细节图",
                      icon: <ImageIcon className="h-7 w-7" />,
                      onUpload: (event) => handleMainImageReplicateUpload(event, "product"),
                      onRemove: (id) => removeMainImageReplicateImage(id, "product"),
                    })}
                  </div>
                  <div className={`mt-3 flex flex-col gap-2 rounded-[12px] px-4 py-3 text-xs leading-5 sm:flex-row sm:items-center sm:justify-between ${darkMode ? "bg-[#c7f64a]/[.08] text-white/58" : "bg-[#f3f5eb] text-[#626750]"}`}>
                    <p>保留参考图的场景、版式和尺寸标注，只把原产品替换成你上传的产品；失败图片会自动重试。</p>
                    <span className={`shrink-0 font-bold ${darkMode ? "text-[#dff79f]" : "text-[#6f8422]"}`}>输出 {replicateStyleImages.length || 0} 张</span>
                  </div>
                </div>
              ) : isReplicateVideoMode ? (
                <div className="w-full">
                  <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className={`text-base font-black tracking-[-0.02em] ${darkMode ? "text-white" : "text-[#202126]"}`}>用新产品改编参考视频</h2>
                      <p className={`mt-1 max-w-[68ch] text-xs leading-5 ${darkMode ? "text-white/54" : "text-[#62646d]"}`}>
                        AI 会按时间顺序分析原片，再更换产品、人物与相似场景，先给你 10 份详细方案选择，不会逐帧照搬。
                      </p>
                    </div>
                    <span className={`shrink-0 text-xs font-bold ${replicateInputsReady ? darkMode ? "text-[#dff79f]" : "text-[#61751b]" : darkMode ? "text-white/44" : "text-[#777982]"}`}>
                      {replicateInputsReady ? "素材齐全，可以分析" : replicateInputsProcessing ? "正在准备分析素材…" : "需要 1 个视频 + 至少 1 张产品图"}
                    </span>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {renderReferenceUploadModule({
                      items: referenceImages.filter((image) => image.mimeType?.startsWith("video/")),
                      inputRef: replicateVideoInputRef,
                      accept: "video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v",
                      uploadType: "video",
                      label: "1 · 参考视频",
                      emptyText: "上传 1 个 MP4、WebM、MOV 或 M4V（最大 250MB）",
                      icon: <Video className="h-7 w-7" />,
                    })}
                    {renderReferenceUploadModule({
                      items: referenceImages.filter((image) => image.mimeType?.startsWith("image/")),
                      inputRef: replicateProductInputRef,
                      accept: imageUploadAccept,
                      uploadType: "image",
                      label: "2 · 替换产品图",
                      emptyText: `上传 1-${maxReplicateProductImages} 张正面、侧面或细节图`,
                      icon: <ImageIcon className="h-7 w-7" />,
                    })}
                  </div>
                  <div className={`mt-3 flex flex-col gap-2 rounded-[12px] px-4 py-3 text-xs leading-5 sm:flex-row sm:items-center sm:justify-between ${darkMode ? "bg-[#c7f64a]/[.07] text-white/62" : "bg-[#f3f5eb] text-[#5e644d]"}`}>
                    <p><strong className={darkMode ? "text-white/88" : "text-[#34382c]"}>3 · AI 分析与改编</strong>　识别叙事骨架、镜头节拍和情绪节点，输出 10 份可勾选的完整生成提示词。</p>
                    <span className="shrink-0 font-bold">{replicateVideoReference?.frameDataUrls?.length ?? 0}/{replicateVideoFrameCount} 关键帧</span>
                  </div>
                </div>
              ) : (
                <>
                  <input ref={fileInputRef} type="file" accept={uploadAccept} multiple className="hidden" onChange={handleReferenceUpload} />
                  <div
                    className={`relative shrink-0 overflow-visible ${
                      referenceImages.length > 0 ? "h-[92px] w-[150px]" : "h-14 w-full md:h-[104px] md:w-[112px]"
                    }`}
                  >
                    {referenceImages.length > 0 ? (
                      <div className="qyh-reference-stack group absolute left-0 top-0 h-[92px] w-[150px] overflow-visible" role="list" aria-label="已上传参考图">
                        {referenceImages.slice(0, 6).map((image, index) => (
                          <div
                            key={image.id}
                            className={`qyh-reference-stack-item group/item h-[82px] w-[82px] overflow-hidden rounded-[13px] border shadow-[0_12px_26px_rgba(15,23,42,.18)] ${darkMode ? "border-white/18 bg-[#222329]" : "border-white bg-[#f4f4f6]"}`}
                            style={{
                              "--stack-x": `${Math.min(index, 4) * 10}px`,
                              "--open-x": `${index * 58}px`,
                              "--stack-rotate": `${(index - Math.min(referenceImages.length - 1, 3) / 2) * -5}deg`,
                              "--stack-z": referenceImages.length - index,
                            } as React.CSSProperties}
                            role="listitem"
                          >
                            {image.mimeType?.startsWith("video/") ? (
                              <video src={image.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                            ) : (
                              <img src={image.url} alt={`参考图片 ${index + 1}`} className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => removeReferenceImage(image.id)}
                              className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/95 text-[#536074] opacity-0 shadow transition group-hover/item:opacity-100"
                              aria-label={`删除参考图片 ${index + 1}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        {referenceImages.length > 6 ? (
                          <span className="absolute left-[66px] top-[62px] z-[22] rounded-full bg-white/95 px-2 py-1 text-[11px] font-black text-[#697386] shadow-[0_8px_18px_rgba(15,23,42,.16)]">
                            +{referenceImages.length - 6}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="absolute left-1 top-[62px] z-[24] flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-[#8b8e98] shadow-[0_8px_18px_rgba(24,24,27,.16)] ring-1 ring-black/5 transition hover:scale-105 hover:bg-white hover:text-[#9fbd38]"
                          aria-label={activeUploadLabel}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={`flex h-14 w-full flex-row items-center justify-center gap-2 rounded-[12px] border text-xs font-semibold transition-colors md:h-24 md:w-24 md:flex-col md:gap-2 ${darkMode ? "border-white/10 bg-white/[.045] text-white/52 hover:border-[#c7f64a]/30 hover:bg-white/[.075] hover:text-white/82" : "border-[#dbdce2] bg-[#f4f4f5] text-[#6b6d76] hover:border-[#9fbd38]/36 hover:bg-[#f1f1f2] hover:text-[#30323a]"}`}
                        aria-label={activeUploadLabel}
                      >
                        <ImageIcon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.6} />
                        <span>添加图片</span>
                      </button>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <label htmlFor="qyh-creator-prompt" className={`block text-sm font-semibold ${darkMode ? "text-white/72" : "text-[#55575f]"}`}>
                      {isReplicateVideoMode ? "改编要求" : "创作要求"} <span className={darkMode ? "font-normal text-white/36" : "font-normal text-[#9698a1]"}>（选填）</span>
                    </label>
                    <textarea
                      id="qyh-creator-prompt"
                      value={promptText}
                      onChange={(event) => setPromptText(event.target.value)}
                      placeholder={isReplicateVideoMode ? "例如：保留原片的反差节奏，但换成年轻母女和明亮厨房；产品必须有手持使用特写，不要保留原字幕。" : activeModeConfig.placeholder}
                      className={`qyh-creator-prompt-textarea mt-3 min-h-[112px] w-full resize-none border-0 bg-transparent p-0 text-[15px] leading-7 outline-none placeholder:text-[#8b8d96] ${darkMode ? "text-[#f4f4f5]" : "text-[#30323a]"}`}
                      aria-label="输入提示词"
                    />
                  </div>
                </>
              )}
            </div>
            <div ref={videoSettingsRef} className={`mt-4 flex flex-wrap items-center gap-3 border-t pt-4 ${darkMode ? "border-white/8" : "border-[#e7eaee]"}`}>
              {mode !== "视频" && mode !== "详情页" ? (
                <>
                  <div className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={openCommercePlatform}
                  aria-label={`目标平台：${commercePlatformLabel}`}
                  onClick={() => {
                    setOpenCommercePlatform((value) => !value);
                    setOpenVideoSetting(null);
                    setOpenWorkflowMainImageCount(false);
                    setOpenMainImageCreativeMode(false);
                    setOpenOutputLanguage(false);
                  }}
                  className={`flex h-8 min-w-[174px] items-center gap-2 rounded-[9px] border px-3 text-sm transition ${
                    openCommercePlatform
                      ? darkMode
                        ? "border-[#c7f64a]/60 bg-white/[.10] text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]"
                        : "border-[#9fbd38]/55 bg-[#f4f5f7] text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.12)]"
                      : darkMode
                        ? "border-white/12 bg-white/[.05] text-white/72 hover:bg-white/[.08]"
                        : "border-[#d2d4da] bg-white text-[#41434a] hover:bg-[#f7f7f8]"
                  }`}
                >
                  <span className={darkMode ? "text-white/42" : "text-[#7c8798]"}>平台</span>
                  <span className={`flex h-5 w-7 shrink-0 items-center justify-center rounded-[6px] ${darkMode ? "bg-white/[.07]" : "bg-[#f1f2f4]"}`}>
                    <CommercePlatformLogo platform={commercePlatform} className="h-4 w-5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-left font-semibold">{commercePlatformLabel}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${openCommercePlatform ? "rotate-180" : ""}`} />
                </button>
                {openCommercePlatform ? (
                  <div
                    className={`absolute left-0 top-[calc(100%+8px)] z-50 w-[220px] overflow-hidden rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`}
                    role="listbox"
                    aria-label="选择跨境电商平台"
                  >
                    <div className="qyh-dropdown-scroll max-h-[310px] overflow-y-auto py-1">
                      {commercePlatformOptions.map((option) => {
                        const selected = option.value === commercePlatform;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setCommercePlatform(option.value);
                              setOpenCommercePlatform(false);
                            }}
                            className={`flex h-9 w-full items-center justify-between gap-3 rounded-[10px] px-3 text-sm transition ${
                              selected
                                ? darkMode
                                  ? "bg-[#c7f64a]/18 font-semibold text-[#dff79f]"
                                  : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                                : darkMode
                                  ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                                  : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className={`flex h-6 w-8 shrink-0 items-center justify-center rounded-[7px] ${darkMode ? "bg-white/[.07]" : "bg-[#f1f2f4]"}`}>
                                <CommercePlatformLogo platform={option.value} className="h-4 w-6" />
                              </span>
                              <span className="truncate">{option.label}</span>
                            </span>
                            {selected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                  </div>
                  <div className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={openOutputLanguage}
                  aria-label={`输出语言：${outputLanguagePromptLabel}`}
                  onClick={() => {
                    setOpenOutputLanguage((value) => !value);
                    setOpenCommercePlatform(false);
                    setOpenVideoSetting(null);
                    setOpenWorkflowMainImageCount(false);
                    setOpenMainImageCreativeMode(false);
                  }}
                  className={`flex h-8 min-w-[164px] items-center gap-2 rounded-[9px] border px-3 text-sm transition ${
                    openOutputLanguage
                      ? darkMode
                        ? "border-[#c7f64a]/60 bg-white/[.10] text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]"
                        : "border-[#9fbd38]/55 bg-[#f4f5f7] text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.12)]"
                      : darkMode
                        ? "border-white/12 bg-white/[.05] text-white/72 hover:bg-white/[.08]"
                        : "border-[#d2d4da] bg-white text-[#41434a] hover:bg-[#f7f7f8]"
                  }`}
                >
                  <span className={darkMode ? "text-white/42" : "text-[#7c8798]"}>语言</span>
                  <span className={`flex h-5 min-w-7 shrink-0 items-center justify-center rounded-[6px] px-1 text-[10px] font-bold ${darkMode ? "bg-white/[.07] text-white/72" : "bg-[#f1f2f4] text-[#596273]"}`}>
                    {selectedOutputLanguage.code}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-left font-semibold">{selectedOutputLanguage.nativeLabel}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${openOutputLanguage ? "rotate-180" : ""}`} />
                </button>
                {openOutputLanguage ? (
                  <div
                    className={`absolute left-0 top-[calc(100%+8px)] z-50 w-[248px] overflow-hidden rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`}
                    role="listbox"
                    aria-label="选择输出语言"
                  >
                    <div className="qyh-dropdown-scroll max-h-[310px] overflow-y-auto py-1">
                      {outputLanguageOptions.map((option) => {
                        const selected = option.value === outputLanguage;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setOutputLanguage(option.value);
                              setOpenOutputLanguage(false);
                            }}
                            className={`flex h-10 w-full items-center justify-between gap-3 rounded-[10px] px-3 text-sm transition ${
                              selected
                                ? darkMode
                                  ? "bg-[#c7f64a]/18 font-semibold text-[#dff79f]"
                                  : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                                : darkMode
                                  ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                                  : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className={`flex h-6 min-w-8 shrink-0 items-center justify-center rounded-[7px] px-1 text-[10px] font-bold ${darkMode ? "bg-white/[.07] text-white/72" : "bg-[#f1f2f4] text-[#596273]"}`}>
                                {option.code}
                              </span>
                              <span className="truncate">{option.label} · {option.nativeLabel}</span>
                            </span>
                            {selected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                  </div>
                </>
              ) : null}
              {isWorkflowTab ? (
                <>
                  <div className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openWorkflowMainImageCount}
                      onClick={() => {
                        setOpenWorkflowMainImageCount((value) => !value);
                        setOpenVideoSetting(null);
                        setOpenCommercePlatform(false);
                        setOpenOutputLanguage(false);
                      }}
                      className={`flex h-8 min-w-[142px] items-center gap-2 rounded-[9px] border px-3 text-sm transition ${
                        openWorkflowMainImageCount
                          ? darkMode
                            ? "border-[#c7f64a]/60 bg-white/[.10] text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]"
                            : "border-[#9fbd38]/55 bg-[#f4f5f7] text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.12)]"
                          : darkMode
                            ? "border-white/12 bg-white/[.05] text-white/72 hover:bg-white/[.08]"
                            : "border-[#d2d4da] bg-white text-[#41434a] hover:bg-[#f7f7f8]"
                      }`}
                    >
                      <span className={darkMode ? "text-white/42" : "text-[#7c8798]"}>套图数量</span>
                      <span className="flex-1 text-left font-semibold">{workflowMainImageCount}张</span>
                      <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${openWorkflowMainImageCount ? "rotate-180" : ""}`} />
                    </button>
                    {openWorkflowMainImageCount ? (
                      <div
                        className={`absolute left-0 top-[calc(100%+8px)] z-50 w-[142px] overflow-hidden rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`}
                        role="listbox"
                      >
                        {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => {
                          const selected = count === workflowMainImageCount;
                          return (
                            <button
                              key={count}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                setWorkflowMainImageCount(count);
                                setOpenWorkflowMainImageCount(false);
                              }}
                              className={`flex h-9 w-full items-center justify-between rounded-[10px] px-3 text-sm transition ${
                                selected
                                  ? darkMode
                                    ? "bg-[#c7f64a]/18 font-semibold text-[#dff79f]"
                                    : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                                  : darkMode
                                    ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                                    : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                              }`}
                            >
                              <span>{count}张</span>
                              {selected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : mode === "视频" ? (
                <>
                  {([
                    ["mode", "模式"],
                    ["model", "模型"],
                    ["duration", "时长"],
                    ["ratio", "比例"],
                    ["quality", "清晰度"],
                  ] as Array<[keyof VideoDraftSettings, string]>).map(([key, label]) => {
                    if (key === "model") return <VideoModelPicker key={key} value={videoDraftSettings.model} hasImages={referenceImagesByMode["视频"].some(image => image.mimeType?.startsWith("image/"))} hasVideos={referenceImagesByMode["视频"].some(image => image.mimeType?.startsWith("video/"))} disabled={isGeneratingVideoDraft || isGeneratingLibtvVideo} onChange={value => updateVideoDraftSetting("model", value)} onOpen={() => { setOpenVideoSetting(null); setOpenCommercePlatform(false); setOpenOutputLanguage(false); }} />;
                    const isOpen = openVideoSetting === key;
                    const selectedLabel = getVideoSettingLabel(key);

                    return (
                      <div key={key} className="relative">
                        <button
                          type="button"
                          aria-haspopup="listbox"
                          aria-expanded={isOpen}
                          disabled={isGeneratingVideoDraft || isGeneratingLibtvVideo}
                          onClick={() => {
                            setOpenVideoSetting(isOpen ? null : key);
                            setOpenCommercePlatform(false);
                            setOpenOutputLanguage(false);
                          }}
                          className={`flex h-8 items-center gap-2 rounded-[9px] border px-3 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                            "min-w-[116px]"
                          } ${
                            isOpen
                              ? darkMode
                                ? "border-[#c7f64a]/60 bg-white/[.10] text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]"
                                : "border-[#9fbd38]/55 bg-[#f4f5f7] text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.12)]"
                              : darkMode
                                ? "border-white/12 bg-white/[.05] text-white/72 hover:bg-white/[.08]"
                                : "border-[#d2d4da] bg-white text-[#41434a] hover:bg-[#f7f7f8]"
                          }`}
                        >
                          <span className={darkMode ? "text-white/42" : "text-[#7c8798]"}>{label}</span>
                          <span
                            className={`min-w-0 flex-1 truncate text-left font-semibold ${
                              key === "mode" && videoDraftSettings.mode === "creative"
                                ? "text-[#c7f64a]"
                                : ""
                            }`}
                          >
                            {selectedLabel}
                          </span>
                          <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${isOpen ? "rotate-180" : ""}`} />
                        </button>

                        {isOpen ? (
                          <div
                            className={`absolute left-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${
                              "w-[150px]"
                            } ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`}
                            role="listbox"
                          >
                            <div className="qyh-dropdown-scroll max-h-[310px] overflow-y-auto py-1">
                              {(getVideoModelSettingOptions(videoDraftSettings.model, key) ?? videoDraftSettingOptions[key]).map((option) => {
                                const selected = option.value === videoDraftSettings[key];
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    role="option"
                                    aria-selected={selected}
                                    onClick={() => {
                                      updateVideoDraftSetting(key, option.value);
                                      setOpenVideoSetting(null);
                                    }}
                                    className={`flex h-9 w-full items-center justify-between gap-3 rounded-[10px] px-3 text-sm transition ${
                                      selected
                                        ? darkMode
                                          ? "bg-[#c7f64a]/18 font-semibold text-[#dff79f]"
                                          : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                                        : darkMode
                                          ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                                          : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                                    }`}
                                  >
                                    <span className="truncate">{option.label}</span>
                                    {selected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </>
              ) : mode === "主图" ? (
                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={openMainImageCreativeMode}
                    onClick={() => {
                      setOpenMainImageCreativeMode((value) => !value);
                      setOpenVideoSetting(null);
                      setOpenWorkflowMainImageCount(false);
                      setOpenCommercePlatform(false);
                      setOpenOutputLanguage(false);
                    }}
                    className={`flex h-8 min-w-[126px] items-center gap-2 rounded-[9px] border px-3 text-sm transition ${
                      openMainImageCreativeMode
                        ? darkMode
                          ? "border-[#c7f64a]/60 bg-white/[.10] text-white shadow-[0_10px_28px_rgba(0,0,0,.24)]"
                          : "border-[#9fbd38]/55 bg-[#f4f5f7] text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.12)]"
                        : darkMode
                          ? "border-white/12 bg-white/[.05] text-white/72 hover:bg-white/[.08]"
                          : "border-[#d2d4da] bg-white text-[#41434a] hover:bg-[#f7f7f8]"
                    }`}
                  >
                    <span className={darkMode ? "text-white/42" : "text-[#7c8798]"}>模式</span>
                    <span className="flex-1 text-left font-semibold">{mainImageCreativeMode}</span>
                    <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${openMainImageCreativeMode ? "rotate-180" : ""}`} />
                  </button>
                  {openMainImageCreativeMode ? (
                    <div
                      className={`absolute left-0 top-[calc(100%+8px)] z-50 w-[126px] overflow-hidden rounded-[14px] border p-1 text-left shadow-[0_18px_48px_rgba(0,0,0,.32)] backdrop-blur-xl ${darkMode ? "border-white/12 bg-[#202126]/96 text-white" : "border-[#d7d8de] bg-[#ffffff]/96 text-[#18181b]"}`}
                      role="listbox"
                    >
                      {(["创意", "复刻"] satisfies MainImageCreativeMode[]).map((item) => {
                        const selected = item === mainImageCreativeMode;
                        return (
                          <button
                            key={item}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setMainImageCreativeMode(item);
                              setMainImageAnalysisError("");
                              setMainImageReplicationError("");
                              setOpenMainImageCreativeMode(false);
                            }}
                            className={`flex h-9 w-full items-center justify-between rounded-[10px] px-3 text-sm transition ${
                              selected
                                ? darkMode
                                  ? "bg-[#c7f64a]/18 font-semibold text-[#dff79f]"
                                  : "bg-[#f0f1f3] font-semibold text-[#30323a]"
                                : darkMode
                                  ? "text-white/72 hover:bg-white/[.08] hover:text-white"
                                  : "text-[#384354] hover:bg-[#f4f8ff] hover:text-[#151a28]"
                            }`}
                          >
                            <span>{item}</span>
                            {selected ? <CheckCircle2 className="h-4 w-4 shrink-0 text-[#9fbd38] dark:text-[#c7f64a]" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="ml-auto flex w-full items-center justify-end gap-3 md:w-auto">
                {mode === "视频" && !isWorkflowTab && !isReplicateVideoMode ? (
                  <button
                    type="button"
                    data-video-action="script"
                    data-preferred={preferredVideoAction === "script"}
                    onClick={() => void handleGenerateClick("script")}
                    disabled={isGeneratingVideoDraft || isGeneratingLibtvVideo}
                    className={`inline-flex h-11 shrink-0 items-center justify-center px-2 text-sm font-bold underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                      darkMode
                        ? "text-[#dff79f] focus-visible:ring-offset-[#191a1f]"
                        : "text-[#586b19] focus-visible:ring-offset-white"
                    }`}
                  >
                    {isGeneratingVideoDraft
                      ? videoAnalysisTaskPhase === "queued" ? "等待分析…" : "后台分析中…"
                      : "制作脚本"}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-video-action={mode === "视频" && !isWorkflowTab && !isReplicateVideoMode ? "generate" : undefined}
                  data-preferred={preferredVideoAction === "generate"}
                  onClick={() => void handleGenerateClick("generate")}
                  disabled={isGeneratingVideoDraft || isGeneratingLibtvVideo || isAnalyzingMainImage || isGeneratingMainImageReplication || mainImageGenerationTargetIndex !== null || replicateInputsProcessing}
                  className={`inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[#c7f64a] px-6 text-sm font-bold text-[#18181b] shadow-[0_10px_24px_rgba(24,24,27,.18)] transition-colors hover:bg-[#d2ff5a] disabled:cursor-not-allowed disabled:opacity-60 md:flex-none ${isGeneratingVideoDraft ? "qyh-analysis-action" : ""}`}
                >
                  {isGeneratingVideoDraft || ((isAnalyzingMainImage || isGeneratingMainImageReplication) && activePromptTab === "主图") ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={1.8} />
                  ) : (
                    <Wand2 className="h-4 w-4" strokeWidth={1.8} />
                  )}
                  {isGeneratingMainImageReplication && activePromptTab === "主图"
                    ? `复刻中 ${mainImageReplicationProgress.completed}/${mainImageReplicationProgress.total}`
                    : isAnalyzingMainImage && activePromptTab === "主图"
                    ? isAmazonTarget
                      ? "AI 卖点分析中..."
                      : "MCP 深度分析中..."
                    : isGeneratingLibtvVideo && activePromptTab === "视频"
                    ? "生成中..."
                    : isGeneratingVideoDraft
                      ? isWorkflowTab
                        ? `生成中 ${workflowGenerationProgress.completed}/${workflowGenerationProgress.total}`
                        : videoAnalysisTaskPhase === "queued" ? "等待分析…" : "后台分析中…"
                    : isReplicateVideoMode
                      ? videoDraftVersions.length ? "重新分析 10 份方案" : "分析并生成 10 份方案"
                    : isReplicateMainImageMode
                      ? `开始复刻${replicateStyleImages.length ? ` ${replicateStyleImages.length} 张` : ""}`
                      : activeModeConfig.action}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {activePromptTab === "主图" && isReplicateMainImageMode && (isGeneratingMainImageReplication || mainImageReplicationError || latestMainImageReplicationImages.length > 0) ? (
        <section
          aria-live="polite"
          aria-busy={isGeneratingMainImageReplication}
          className={`qyh-reveal mx-auto mt-8 max-w-[980px] rounded-[16px] border p-5 text-left sm:p-6 ${darkMode ? "border-white/10 bg-[#18191d] text-white shadow-[0_20px_58px_rgba(0,0,0,.22)]" : "border-[#dbdce2] bg-white text-[#18181b] shadow-[0_18px_50px_rgba(24,24,27,.09)]"}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-black tracking-[-0.01em]">Amazon 展示图复刻</h2>
              <p className={`mt-1 text-sm leading-6 ${darkMode ? "text-white/48" : "text-[#73757e]"}`}>
                一张参考图对应一张成图：保留底图的场景与版式，只替换产品主体。
              </p>
            </div>
            {mainImageReplicationProgress.total > 0 ? (
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${darkMode ? "bg-[#c7f64a]/12 text-[#dff79f]" : "bg-[#eef3dc] text-[#647a1a]"}`}>
                {mainImageReplicationProgress.completed}/{mainImageReplicationProgress.total} 张
              </span>
            ) : null}
          </div>

          {isGeneratingMainImageReplication ? (
            <div className={`mt-5 rounded-[14px] p-4 ${darkMode ? "bg-white/[.04]" : "bg-[#f7f8f4]"}`}>
              <div className="flex items-center gap-3 text-sm font-semibold">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#a7cb37]" />
                正在逐张保留底图并替换产品
              </div>
              <div className={`mt-4 h-2 overflow-hidden rounded-full ${darkMode ? "bg-white/10" : "bg-[#e3e6da]"}`}>
                <div
                  className="h-full rounded-full bg-[#c7f64a] transition-[width] duration-500"
                  style={{ width: `${mainImageReplicationProgress.total ? Math.max(5, (mainImageReplicationProgress.completed / mainImageReplicationProgress.total) * 100) : 5}%` }}
                />
              </div>
            </div>
          ) : null}

          {mainImageReplicationError ? (
            <div className={`mt-5 rounded-[12px] px-4 py-3 text-sm font-semibold ${darkMode ? "bg-red-500/10 text-red-100" : "bg-red-50 text-red-600"}`}>
              {mainImageReplicationError}
            </div>
          ) : null}

          {latestMainImageReplicationImages.length > 0 ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {latestMainImageReplicationImages.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedCase(item)}
                  className={`group overflow-hidden rounded-[14px] text-left transition ${darkMode ? "bg-[#141519] hover:bg-white/[.05]" : "bg-[#f6f6f7] hover:bg-[#f0f1f3]"}`}
                >
                  <div className="aspect-square overflow-hidden">
                    <img src={item.source} alt={`Amazon 复刻展示图 ${index + 1}`} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
                  </div>
                  <div className="flex items-center justify-between gap-3 px-3 py-3">
                    <span className="truncate text-sm font-bold">第 {index + 1} 张复刻图</span>
                    <span className={`text-[11px] font-semibold ${darkMode ? "text-white/38" : "text-[#8c8e96]"}`}>1:1 · 2K</span>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {activePromptTab === "主图" && !isReplicateMainImageMode && (isAnalyzingMainImage || mainImageAnalysisError || mainImageSellingPoints.length > 0) ? (
        <section
          id="qyh-main-image-selling-points"
          aria-live="polite"
          aria-busy={isAnalyzingMainImage}
          className={`qyh-reveal mx-auto mt-8 max-w-[980px] overflow-hidden rounded-[16px] border text-left ${darkMode ? "border-white/10 bg-[#18191d] text-white shadow-[0_20px_58px_rgba(0,0,0,.22)]" : "border-[#dbdce2] bg-white text-[#18181b] shadow-[0_18px_50px_rgba(24,24,27,.09)]"}`}
        >
          <div className={`flex flex-col gap-4 border-b px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${darkMode ? "border-white/8" : "border-[#ececf0]"}`}>
            <div className="flex min-w-0 items-start gap-3">
              <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${darkMode ? "bg-[#c7f64a]/14 text-[#dff79f]" : "bg-[#eef3dc] text-[#71891d]"}`}>
                <Sparkles className="h-4.5 w-4.5" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-black tracking-[-0.01em] sm:text-lg">10 个产品卖点展示顺序</h2>
                <p className={`mt-1 text-sm leading-6 ${darkMode ? "text-white/48" : "text-[#747681]"}`}>
                  {isAmazonTarget
                    ? "AI 分析上传的产品图片，按亚马逊图片位转化逻辑排序 10 个卖点展示顺序。"
                    : "优先用视觉 Skill profile 与市场数据分析产品；远程 AI 或市场数据不可用时，自动切换本地 Skill 视觉分析。"}
                </p>
                {mainImageMarketSource ? (
                  <>
                    <p className={`mt-2 text-[11px] font-semibold ${darkMode ? "text-white/32" : "text-[#92949c]"}`}>
                      {mainImageMarketSource.provider} · {mainImageMarketSource.benchmark}
                      {mainImageMarketSource.broadCategorySearchTerm && !mainImageMarketSource.degraded ? ` · 大品类 ${mainImageMarketSource.broadCategorySearchTerm}` : ""}
                      {!mainImageMarketSource.degraded && (mainImageMarketSource.competitorCount > 0 || mainImageMarketSource.reviewSampleCount > 0) ? ` · 同类商品 ${mainImageMarketSource.competitorCount} · 评论样本 ${mainImageMarketSource.reviewSampleCount}` : ""}
                    </p>
                    {mainImageMarketSource.notice ? (
                      <p className={`mt-1.5 text-xs font-semibold ${darkMode ? "text-[#dff79f]/72" : "text-[#6f8422]"}`}>
                        {mainImageMarketSource.notice}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
            {mainImageSellingPoints.length > 0 && !isAnalyzingMainImage ? (
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={mainImageGenerationTargetIndex !== null}
                  onClick={() => void handleMainImageSellingPointAnalysis()}
                  className={`inline-flex h-9 items-center justify-center gap-2 rounded-[9px] border px-3 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${darkMode ? "border-white/12 bg-white/[.04] text-white/68 hover:bg-white/[.08] hover:text-white" : "border-[#dedfe4] bg-[#f7f7f8] text-[#55575f] hover:bg-[#f0f1f3] hover:text-[#26272d]"}`}
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  重新分析
                </button>
                <button
                  type="button"
                  aria-pressed={isMainImagePlanConfirmed}
                  disabled={isMainImagePlanConfirmed || mainImageGenerationTargetIndex !== null}
                  onClick={() => void handleConfirmMainImagePlan()}
                  className={`inline-flex h-9 items-center justify-center gap-2 rounded-[9px] px-4 text-xs font-black transition-colors disabled:cursor-default ${
                    isMainImagePlanConfirmed
                      ? darkMode
                        ? "bg-[#c7f64a]/14 text-[#dff79f]"
                        : "bg-[#eef3dc] text-[#647a1a]"
                      : "bg-[#c7f64a] text-[#18181b] shadow-[0_8px_20px_rgba(168,205,60,.16)] hover:bg-[#d2ff5a]"
                  }`}
                >
                  {mainImageGenerationTargetIndex === 0 && !currentMainImageAsset ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {mainImageGenerationTargetIndex === 0 && !currentMainImageAsset ? "首图生成中" : isMainImagePlanConfirmed ? "卖点已确认" : "确认卖点"}
                </button>
              </div>
            ) : null}
          </div>

          {isMainImagePlanConfirmed && mainImageSellingPoints.length === 10 && !isAnalyzingMainImage ? (
            <div data-testid="main-image-sequence-studio" className={`border-b px-5 py-6 sm:px-6 ${darkMode ? "border-white/8 bg-[#141519]" : "border-[#ececf0] bg-[#fafafa]"}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h3 className="text-sm font-black">逐张生成工作区</h3>
                  <p className={`mt-1 text-xs leading-5 ${darkMode ? "text-white/44" : "text-[#7f818a]"}`}>
                    先确认首图风格，再逐张延续字体、配色与画面系统。
                  </p>
                </div>
                <span className={`text-xs font-bold ${darkMode ? "text-white/58" : "text-[#666872]"}`}>
                  已生成 {mainImageGeneratedAssets.length}/10 · 已确认 {mainImageGeneratedAssets.filter((asset) => asset.confirmed).length}/10
                </span>
                {mainImageGenerationTargetIndexes.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#c7f64a]/12 px-2.5 py-1 text-[11px] font-black text-[#b4da45]">
                    <LoaderCircle className="h-3 w-3 animate-spin" />
                    第 {mainImageGenerationTargetIndexes.map((index) => index + 1).join("、")} 张生成中
                  </span>
                ) : null}
              </div>

              <p className={`mt-4 text-[11px] font-semibold ${darkMode ? "text-white/38" : "text-[#888a93]"}`}>
                点击任意已生成图片，可在下方查看；切换查看不会暂停或取消当前生成任务。
              </p>
              <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10" aria-label="十张卖点套图生成进度">
                {mainImageSellingPoints.map((point, index) => {
                  const asset = mainImageGeneratedAssets.find((item) => item.index === index);
                  const isGeneratingThis = mainImageGenerationTargetIndexes.includes(index);
                  const hasGenerationError = Boolean(mainImageGenerationErrors[index]);
                  const isSelected = Boolean(asset) && displayedMainImageIndex === index;
                  return (
                    <button
                      type="button"
                      key={`main-image-progress-${point.order}`}
                      title={`第 ${index + 1} 张：${point.title}`}
                      aria-label={`第 ${index + 1} 张，${isGeneratingThis ? "生成中" : hasGenerationError ? "生成失败" : asset?.confirmed ? "已确认" : asset ? "待确认" : "未生成"}`}
                      aria-pressed={isSelected}
                      disabled={!asset}
                      onClick={() => setSelectedMainImageIndex(index)}
                      className={`relative aspect-square overflow-hidden rounded-[9px] border transition-[border-color,box-shadow,filter] focus-visible:outline-none disabled:cursor-default ${
                        asset?.confirmed
                          ? "border-[#c7f64a]/70"
                          : asset
                            ? darkMode
                              ? "border-white/24"
                              : "border-[#c7cad1]"
                            : isGeneratingThis
                              ? "border-[#c7f64a]/60"
                              : darkMode
                                ? "border-white/8 bg-white/[.025]"
                                : "border-[#e3e4e8] bg-white"
                      } ${asset ? "cursor-pointer hover:brightness-110 focus-visible:ring-2 focus-visible:ring-[#c7f64a] focus-visible:ring-offset-2" : ""} ${
                        isSelected
                          ? darkMode
                            ? "ring-2 ring-[#c7f64a] ring-offset-2 ring-offset-[#141519]"
                            : "ring-2 ring-[#9fc52d] ring-offset-2 ring-offset-[#fafafa]"
                          : ""
                      }`}
                    >
                      {asset ? <img src={asset.imageUrl} alt={`第 ${index + 1} 张：${point.title}`} className="h-full w-full object-cover" /> : null}
                      {!asset ? <span className={`absolute inset-0 flex items-center justify-center text-[11px] font-black ${isGeneratingThis ? "text-[#b8df47]" : darkMode ? "text-white/24" : "text-[#b3b5bc]"}`}>{index + 1}</span> : null}
                      {isGeneratingThis ? <span className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-[#c7f64a]" /> : null}
                      {hasGenerationError && !isGeneratingThis ? <span className="absolute bottom-1 left-1 h-2 w-2 rounded-full bg-red-400 ring-2 ring-black/35" /> : null}
                      {asset?.confirmed ? <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#c7f64a] text-[#18181b]"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span> : null}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(300px,.92fr)]">
                <div className={`relative aspect-square overflow-hidden rounded-[14px] ${darkMode ? "bg-[#1e2025]" : "bg-[#eceef1]"}`}>
                  {displayedMainImageAsset ? (
                    <img
                      src={displayedMainImageAsset.imageUrl}
                      alt={`第 ${displayedMainImageIndex + 1} 张卖点图：${displayedMainImagePoint?.title ?? "生成结果"}`}
                      className="h-full w-full object-cover"
                    />
                  ) : isDisplayedMainImageGenerating ? (
                    <div className="absolute inset-0 p-6">
                      <div className={`h-full animate-pulse rounded-[12px] ${darkMode ? "bg-white/[.055]" : "bg-white/70"}`} />
                      <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                        <LoaderCircle className="h-7 w-7 animate-spin text-[#b2dc3e]" />
                        <p className={`mt-4 text-sm font-black ${darkMode ? "text-white/82" : "text-[#383a42]"}`}>正在生成第 {displayedMainImageIndex + 1} 张</p>
                        <p className={`mt-2 max-w-[34ch] text-xs leading-5 ${darkMode ? "text-white/42" : "text-[#7f818a]"}`}>AI 正在保持产品真实性，并延续上一张的字体、配色与光影系统。</p>
                      </div>
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
                      <ImageIcon className={`h-8 w-8 ${darkMode ? "text-white/22" : "text-[#b0b3bb]"}`} strokeWidth={1.4} />
                      <p className={`mt-3 text-sm font-bold ${darkMode ? "text-white/52" : "text-[#696b74]"}`}>本张尚未生成</p>
                    </div>
                  )}
                  {displayedMainImageAsset && isDisplayedMainImageGenerating ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/54 backdrop-blur-[2px]">
                      <div className="text-center text-white">
                        <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-[#c7f64a]" />
                        <p className="mt-3 text-sm font-black">{mainImageRevisionPrompt.trim() ? "正在按提示词修改本张" : "正在重新创作本张"}</p>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-black ${darkMode ? "bg-white/[.06] text-white/58" : "bg-white text-[#686a73] ring-1 ring-[#e2e3e7]"}`}>第 {displayedMainImageIndex + 1} 张 / 10</span>
                    {displayedMainImageIndex === 0 ? <span className="rounded-full bg-[#c7f64a]/14 px-2.5 py-1 text-[11px] font-black text-[#b4da45]">风格基准</span> : null}
                    {displayedMainImageAsset?.revision && displayedMainImageAsset.revision > 1 ? <span className={`text-[11px] font-semibold ${darkMode ? "text-white/34" : "text-[#9799a1]"}`}>第 {displayedMainImageAsset.revision} 版</span> : null}
                  </div>
                  <h4 className="mt-4 text-lg font-black leading-7">{displayedMainImagePoint?.title ?? "生成卖点图"}</h4>
                  <p className={`mt-2 text-sm leading-6 ${darkMode ? "text-white/56" : "text-[#6d6f78]"}`}>AI 仅把该卖点作为创意参考，先判断产品适合的品牌风格，再自主完成丰富场景、构图、主标题、副标题与辅助文案。</p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className={`rounded-[8px] px-2.5 py-1.5 text-[11px] font-bold ${darkMode ? "bg-white/[.045] text-white/54" : "bg-white text-[#666872] ring-1 ring-[#e5e6ea]"}`}>{mainImageSequenceSettingsRef.current.platformLabel || commercePlatformLabel}</span>
                    <span className={`rounded-[8px] px-2.5 py-1.5 text-[11px] font-bold ${darkMode ? "bg-white/[.045] text-white/54" : "bg-white text-[#666872] ring-1 ring-[#e5e6ea]"}`}>{mainImageSequenceSettingsRef.current.languagePromptLabel || outputLanguagePromptLabel}</span>
                    <span className={`rounded-[8px] px-2.5 py-1.5 text-[11px] font-bold ${darkMode ? "bg-white/[.045] text-white/54" : "bg-white text-[#666872] ring-1 ring-[#e5e6ea]"}`}>1:1 · 1K</span>
                    {displayedMainImageAsset ? (
                      <a
                        href={displayedMainImageAsset.imageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[11px] font-bold transition-colors ${darkMode ? "bg-white/[.045] text-white/54 hover:bg-white/[.08] hover:text-white" : "bg-white text-[#666872] ring-1 ring-[#e5e6ea] hover:bg-[#f4f5f6]"}`}
                      >
                        <Maximize2 className="h-3 w-3" />
                        查看原图
                      </a>
                    ) : null}
                  </div>

                  {displayedMainImageGenerationError ? (
                    <div className={`mt-5 rounded-[11px] border p-3.5 ${displayedMainImageGenerationError.startsWith("图片已生成") ? darkMode ? "border-amber-300/20 bg-amber-300/[.06] text-amber-100" : "border-amber-200 bg-amber-50 text-amber-800" : darkMode ? "border-red-400/25 bg-red-500/[.08] text-red-100" : "border-red-200 bg-red-50 text-red-700"}`}>
                      <p className="text-xs font-semibold leading-5">{displayedMainImageGenerationError}</p>
                      {!displayedMainImageGenerationError.startsWith("图片已生成") ? (
                        <button type="button" onClick={() => void handleRetryMainImageGeneration()} className={`mt-3 h-8 rounded-[8px] px-3 text-xs font-black ${darkMode ? "bg-white/10 text-white hover:bg-white/15" : "bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-100"}`}>重新生成本张</button>
                      ) : null}
                    </div>
                  ) : null}

                  {isMainImageSequenceComplete ? (
                    <div className={`mt-5 rounded-[12px] px-4 py-4 ${darkMode ? "bg-[#c7f64a]/10 text-[#e5f9ad]" : "bg-[#eef3dc] text-[#566817]"}`}>
                      <div className="flex items-center gap-2 text-sm font-black"><CheckCircle2 className="h-4 w-4" />10 张套图已全部确认</div>
                      <p className="mt-2 text-xs leading-5 opacity-75">所有图片已保存到作品记录。仍可点击上方任意图片继续查看或修改。</p>
                    </div>
                  ) : null}

                  {displayedMainImageAsset ? (
                    <>
                      <div className="mt-5">
                        <label htmlFor="qyh-main-image-revision" className={`text-xs font-black ${darkMode ? "text-white/68" : "text-[#55575f]"}`}>修改当前图（选填）</label>
                        <textarea
                          id="qyh-main-image-revision"
                          value={mainImageRevisionPrompt}
                          disabled={isDisplayedMainImageGenerating}
                          onChange={(event) => setMainImageRevisionPrompts((current) => ({ ...current, [displayedMainImageIndex]: event.target.value }))}
                          maxLength={1000}
                          placeholder={displayedMainImageIndex === 0 ? "例如：标题缩小、背景更明亮、减少文字、模特动作更自然…" : "例如：放大卖点细节、减少模块、换成生活场景、保持当前字体…"}
                          className={`mt-2 min-h-[96px] w-full resize-y rounded-[11px] border px-3.5 py-3 text-base leading-6 outline-none transition-colors placeholder:text-[#8f919a] focus:border-[#a9cf3d] disabled:cursor-not-allowed disabled:opacity-55 sm:text-sm ${darkMode ? "border-white/10 bg-white/[.035] text-white" : "border-[#dedfe4] bg-white text-[#34363e]"}`}
                        />
                        <p className={`mt-2 text-[11px] leading-5 ${darkMode ? "text-white/34" : "text-[#92949c]"}`}>{isDisplayedMainImageGenerating ? "本张正在生成。可以切换到其他图片，填写各自的提示词并同时重新生成。" : "每张图片会独立保存自己的修改提示词；可切换多张图片分别提交并行生成。"}</p>
                      </div>
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={isDisplayedMainImageGenerating}
                          onClick={() => void handleRegenerateCurrentMainImage()}
                          className={`inline-flex h-10 items-center justify-center gap-2 rounded-[9px] border px-4 text-xs font-black transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${darkMode ? "border-white/12 bg-white/[.04] text-white/72 hover:bg-white/[.08]" : "border-[#dcdde2] bg-white text-[#565861] hover:bg-[#f3f3f5]"}`}
                        >
                          {isDisplayedMainImageGenerating ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : mainImageRevisionPrompt.trim() ? <Wand2 className="h-3.5 w-3.5" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                          {isDisplayedMainImageGenerating ? "本张生成中" : mainImageRevisionPrompt.trim() ? "按提示词重新生成" : "重新生成本张"}
                        </button>
                        <button
                          type="button"
                          disabled={mainImageGenerationTargetIndexes.length > 0}
                          onClick={() => void handleConfirmCurrentMainImage()}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[9px] bg-[#c7f64a] px-4 text-xs font-black text-[#18181b] shadow-[0_8px_20px_rgba(168,205,60,.14)] transition-colors hover:bg-[#d2ff5a] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {displayedMainImageIndex === 0
                            ? hasNextDisplayedMainImageAsset
                              ? "确认风格，查看第 2 张"
                              : "确认风格，生成第 2 张"
                            : displayedMainImageIndex >= 9
                              ? "确认并完成套图"
                              : hasNextDisplayedMainImageAsset
                                ? `确认当前图，查看第 ${displayedMainImageIndex + 2} 张`
                                : `确认当前图，生成第 ${displayedMainImageIndex + 2} 张`}
                        </button>
                      </div>
                    </>
                  ) : mainImageGenerationTargetIndexes.length > 0 ? (
                    <div className={`mt-5 rounded-[11px] px-4 py-3 text-xs leading-5 ${darkMode ? "bg-white/[.035] text-white/48" : "bg-white text-[#747681] ring-1 ring-[#e6e7ea]"}`}>
                      第 {mainImageGenerationTargetIndexes.map((index) => index + 1).join("、")} 张仍在后台生成。你可以继续查看其他已生成图片，切换预览不会影响任务状态。
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {isAnalyzingMainImage ? (
            <div className="px-5 py-6 sm:px-6">
              <div className="flex items-center gap-3 text-sm font-semibold">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#b2dc3e]" />
                {isAmazonTarget
                  ? "正在分析上传的产品图片，并按亚马逊展示逻辑排序 10 个卖点展示顺序…"
                  : "正在通过 XPRPC 检索同类商品、评论痛点与流量词，并排序 10 个产品卖点…"}
              </div>
              <div className={`mt-5 divide-y ${darkMode ? "divide-white/8" : "divide-[#ececf0]"}`}>
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="grid grid-cols-[40px_1fr] gap-4 py-4 first:pt-0 last:pb-0">
                    <div className={`h-8 w-8 animate-pulse rounded-[8px] ${darkMode ? "bg-white/8" : "bg-[#edeef1]"}`} />
                    <div className="space-y-3">
                      <div className={`h-3.5 animate-pulse rounded-full ${darkMode ? "bg-white/10" : "bg-[#e5e6ea]"}`} style={{ width: `${48 + item * 7}%` }} />
                      <div className={`h-3 animate-pulse rounded-full ${darkMode ? "bg-white/7" : "bg-[#eff0f2]"}`} style={{ width: `${78 - item * 5}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {mainImageAnalysisError && !isAnalyzingMainImage ? (
            <div className="px-5 py-6 sm:px-6">
              <div className={`flex flex-col gap-4 rounded-[12px] border p-4 sm:flex-row sm:items-center sm:justify-between ${darkMode ? "border-red-400/25 bg-red-500/8" : "border-red-200 bg-red-50"}`}>
                <p className={`text-sm font-semibold leading-6 ${darkMode ? "text-red-100" : "text-red-700"}`}>{mainImageAnalysisError}</p>
                <button
                  type="button"
                  onClick={() => void handleMainImageSellingPointAnalysis()}
                  className={`h-9 shrink-0 rounded-[9px] px-4 text-xs font-bold transition-colors ${darkMode ? "bg-white/10 text-white hover:bg-white/15" : "bg-white text-red-700 shadow-sm ring-1 ring-red-200 hover:bg-red-100"}`}
                >
                  重试分析
                </button>
              </div>
            </div>
          ) : null}

          {mainImageSellingPoints.length === 10 && !isAnalyzingMainImage ? (
            <ol className={`divide-y ${darkMode ? "divide-white/8" : "divide-[#ececf0]"}`}>
              {mainImageSellingPoints.map((point, index) => {
                const stageLabel = index < 3 ? "优先展示" : index < 7 ? "价值补充" : "信任收束";
                return (
                  <li key={`${point.order}-${point.title}`} className={`grid gap-4 px-5 py-5 sm:grid-cols-[52px_minmax(0,1fr)] sm:px-6 ${darkMode ? "hover:bg-white/[.025]" : "hover:bg-[#fafafa]"}`}>
                    <div className="flex items-start justify-between gap-3 sm:block">
                      <span className={`font-mono text-2xl font-black tracking-[-0.05em] ${index < 3 ? "text-[#c7f64a]" : darkMode ? "text-white/28" : "text-[#b5b7be]"}`}>
                        {String(point.order).padStart(2, "0")}
                      </span>
                      <span className={`rounded-full px-2 py-1 text-[10px] font-bold sm:mt-2 sm:inline-flex ${index < 3 ? darkMode ? "bg-[#c7f64a]/13 text-[#dff79f]" : "bg-[#eef3dc] text-[#71891d]" : darkMode ? "bg-white/[.06] text-white/42" : "bg-[#f1f1f3] text-[#777983]"}`}>
                        {stageLabel}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-black leading-6 sm:text-base">{point.title}</h3>
                      <div className={`mt-3 rounded-[11px] border px-4 py-3.5 ${darkMode ? "border-[#c7f64a]/12 bg-[#c7f64a]/[.035]" : "border-[#e5ead0] bg-[#fafcf3]"}`}>
                        <p className={`text-[11px] font-black uppercase tracking-[0.08em] ${darkMode ? "text-[#dff79f]/48" : "text-[#84943f]"}`}>为什么是这个卖点 · 分析依据</p>
                        <p className={`mt-2 whitespace-pre-wrap text-sm leading-6 ${darkMode ? "text-white/70" : "text-[#55575f]"}`}>{point.mcpEvidence}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </section>
      ) : null}

      {activePromptTab === "视频" && (isGeneratingVideoDraft || isGeneratingLibtvVideo || videoDraftError || libtvVideoError || displayedVideoGenerationBatches.length > 0 || videoDraftVersions.length > 0) ? (
        <section
          aria-live="polite"
          aria-busy={isGeneratingVideoDraft || isGeneratingLibtvVideo || displayedVideoGenerations.some((video) => video.status === "submitted")}
          className={`qyh-reveal mx-auto mt-8 max-w-[980px] rounded-[16px] border p-5 text-left ${darkMode ? "border-white/10 bg-[#18191d] text-white shadow-[0_20px_58px_rgba(0,0,0,.22)]" : "border-[#dbdce2] bg-[#ffffff] text-[#18181b] shadow-[0_18px_50px_rgba(24,24,27,.09)]"}`}
        >
          <div className="flex flex-wrap items-center justify-end gap-3">
            {videoDraftVersions.length ? (
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${darkMode ? "bg-[#c7f64a]/12 text-[#dff79f]" : "bg-[#f0f1f3] text-[#30323a]"}`}>
                已提交 {videoDraftVersions.filter((draft) => draft.confirmed).length}/{videoDraftVersions.length}
              </span>
            ) : null}
          </div>

          {isGeneratingVideoDraft ? (
            <div className={`qyh-ai-analysis mt-5 overflow-hidden rounded-[14px] border ${darkMode ? "border-[#c7f64a]/22 bg-[#20221e]" : "border-[#bedc5b]/55 bg-[#f7faee]"}`}>
              <div className="qyh-ai-analysis-beam" aria-hidden="true" />
              <div className="relative grid gap-5 p-5 sm:grid-cols-[88px_minmax(0,1fr)] sm:items-center sm:p-6">
                <div className="qyh-ai-analysis-orb" aria-hidden="true">
                  <span className="qyh-ai-analysis-ring qyh-ai-analysis-ring-outer" />
                  <span className="qyh-ai-analysis-ring qyh-ai-analysis-ring-inner" />
                  <span className="qyh-ai-analysis-core">
                    <Sparkles className="h-6 w-6" strokeWidth={1.8} />
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-black tracking-[-0.02em] sm:text-lg">
                      {videoAnalysisTaskPhase === "queued"
                        ? "分析任务已安全进入等待队列"
                        : isReplicateVideoMode ? "AI 正在构建 10 份视频改编方案" : "AI 正在构建 10 份短视频脚本"}
                    </h3>
                    <span className={`qyh-analysis-live inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.08em] ${darkMode ? "bg-[#c7f64a]/12 text-[#dff79f]" : "bg-[#e4efbd] text-[#526616]"}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {videoAnalysisTaskPhase === "queued" ? "等待调度" : "深度分析中"}
                    </span>
                  </div>
                  <p className={`mt-2 max-w-[66ch] text-sm leading-6 ${darkMode ? "text-white/58" : "text-[#626852]"}`}>
                    {videoAnalysisTaskPhase === "queued"
                      ? "当前 5 个模型分析通道正在使用中；本任务会在任一通道空闲后自动开始，不会中断其他窗口。"
                      : isReplicateVideoMode
                        ? `第一阶段先用 ${replicateVideoReference?.frameDataUrls?.length ?? 0} 个带时间标记的关键帧锁定原片事件链；第二阶段才替换产品、人物与相似场景。`
                        : "正在识别产品卖点、设计前三秒钩子，并编排美区 TikTok Shop 转化脚本。"}
                  </p>

                  <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
                    {(videoAnalysisTaskPhase === "queued"
                      ? ["保留独立任务编号", "等待空闲分析通道", "空闲后自动开始"]
                      : isReplicateVideoMode
                        ? ["锁定原片事件链", "验证动作因果与转折", "编排 10 份同剧情方案"]
                        : ["识别产品与受众", "构建钩子与卖点", "编排 10 份脚本"]
                    ).map((label, index) => (
                      <div key={label} className={`qyh-analysis-stage flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-xs font-bold ${darkMode ? "bg-white/[.055] text-white/68" : "bg-white/72 text-[#4f5544]"}`} style={{ "--analysis-delay": `${index * 0.55}s` } as React.CSSProperties}>
                        <span className="qyh-analysis-stage-dot h-2 w-2 shrink-0 rounded-full bg-[#a7cb37]" />
                        {label}
                      </div>
                    ))}
                  </div>

                  <div className={`mt-4 h-1.5 overflow-hidden rounded-full ${darkMode ? "bg-black/24" : "bg-[#dfe7c6]"}`} aria-hidden="true">
                    <div className="qyh-analysis-progress h-full w-[34%] rounded-full bg-[#a7cb37]" />
                  </div>
                  <p className={`mt-3 text-xs leading-5 ${darkMode ? "text-white/42" : "text-[#737a64]"}`}>
                    {videoAnalysisTaskPhase === "queued"
                      ? "第 6 个及后续任务只会排队，前 5 个任务不会再被刷掉。可以安全切换窗口或刷新页面。"
                      : isReplicateVideoMode
                        ? "产品图不会参与第一阶段剧情判断，避免 AI 被新产品带偏；完成后会显示 10 份可勾选方案。"
                        : "任务已在后台运行，可以安全切换窗口或刷新页面；完成后当前窗口会自动接回结果。"}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {videoDraftError ? (
            <div className={`mt-5 rounded-[14px] border px-4 py-3 text-sm font-semibold ${darkMode ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-red-100 bg-red-50 text-red-600"}`}>
              {videoDraftError}
            </div>
          ) : null}

          {isReplicateVideoMode && replicateBlueprintText ? (
            <details className={`mt-5 overflow-hidden rounded-[14px] border ${darkMode ? "border-[#c7f64a]/22 bg-[#c7f64a]/[.045]" : "border-[#dce7b8] bg-[#f8faef]"}`}>
              <summary className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9fbd38] ${darkMode ? "text-[#e5f9ad]" : "text-[#465715]"}`}>
                <span>AI 已锁定的原片剧情 · 10 份方案共同使用</span>
                <span className={`shrink-0 text-[11px] font-semibold ${darkMode ? "text-white/42" : "text-[#77805f]"}`}>点击核对</span>
              </summary>
              <div className={`border-t px-4 py-4 ${darkMode ? "border-white/8" : "border-[#e4eacb]"}`}>
                <p className={`whitespace-pre-wrap text-xs leading-6 ${darkMode ? "text-white/68" : "text-[#555d44]"}`}>{replicateBlueprintText}</p>
              </div>
            </details>
          ) : null}

          {isGeneratingLibtvVideo && videoGenerationPlaceholders.length === 0 ? (
            <div className={`mt-5 rounded-[14px] border p-4 text-sm ${darkMode ? "border-white/10 bg-white/[.04] text-white/72" : "border-[#e5ebf3] bg-[#f8fbff] text-[#536074]"}`}>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 animate-pulse rounded-full bg-[#c7f64a]" />
                <span className="font-semibold">
                  {generatingDraftIds.length > 1
                    ? `正在同时创建 ${generatingDraftIds.length} 个带标题的视频任务…`
                    : "正在创建视频任务并上传参考素材…"}
                </span>
              </div>
            </div>
          ) : null}

          {libtvVideoError ? (
            <div className={`mt-5 rounded-[14px] border px-4 py-3 text-sm font-semibold ${darkMode ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-red-100 bg-red-50 text-red-600"}`}>
              {getPublicVideoErrorMessage(libtvVideoError, "视频生成失败，请稍后重试。")}
            </div>
          ) : null}

          {displayedVideoGenerations.length ? (
            <div className="mt-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h3 className="text-base font-black">生成的视频</h3>
                    <p className={`mt-1 text-xs ${darkMode ? "text-white/46" : "text-[#7c8798]"}`}>
                    共 {displayedVideoGenerationBatches.length} 批，按方案分析顺序排列；旧批次可独立折叠。
                    </p>
                </div>
                <div className={`text-xs font-semibold ${darkMode ? "text-white/58" : "text-[#687488]"}`}>
                  已完成 {displayedVideoGenerations.filter((item) => item.status === "completed" || Boolean(item.videoUrl)).length}
                  <span aria-hidden="true"> · </span>
                  生成中 {displayedVideoGenerations.filter((item) => item.status === "submitted" && !item.videoUrl).length}
                  <span aria-hidden="true"> · </span>
                  失败 {displayedVideoGenerations.filter((item) => item.status === "failed").length}
                  <span aria-hidden="true"> · </span>
                  已取消 {displayedVideoGenerations.filter((item) => item.status === "cancelled").length}
                </div>
                {allVideoGenerationRecords.some((item) => item.status === "submitted" && !item.videoUrl) ? (
                  <button
                    type="button"
                    onClick={() => void handleCancelVideoGenerations(allVideoGenerationRecords.filter((item) => item.status === "submitted" && !item.videoUrl).map((item) => String(item.id)))}
                    disabled={cancellingVideoIds.length > 0}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-55 ${darkMode ? "border-red-300/24 text-red-200 hover:bg-red-400/10" : "border-red-200 text-red-600 hover:bg-red-50"}`}
                  >
                    {cancellingVideoIds.length ? "正在取消…" : `取消全部（${allVideoGenerationRecords.filter((item) => item.status === "submitted" && !item.videoUrl).length}）`}
                  </button>
                ) : activeVideoBatchId ? (
                  <button
                    type="button"
                    onClick={() => void handleCancelVideoBatchSetup()}
                    disabled={cancellingVideoIds.includes(activeVideoBatchId)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-55 ${darkMode ? "border-red-300/24 text-red-200 hover:bg-red-400/10" : "border-red-200 text-red-600 hover:bg-red-50"}`}
                  >
                    {cancellingVideoIds.includes(activeVideoBatchId) ? "正在取消…" : "取消全部"}
                  </button>
                ) : null}
              </div>
              {completedLibtvVideos.length ? (
                <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 ${darkMode ? "bg-white/[.05]" : "bg-[#f5f6f7]"}`}>
                  <span className={`text-xs font-semibold ${darkMode ? "text-white/42" : "text-[#7a8697]"}`}>
                    {isCompletedVideoSelectionMode ? `已选择 ${selectedCompletedVideos.length} / ${completedLibtvVideos.length}` : `已完成 ${completedLibtvVideos.length} 个视频，默认未选择`}
                  </span>
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={toggleCompletedVideoSelectionMode}
                      aria-pressed={isCompletedVideoSelectionMode}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] ${isCompletedVideoSelectionMode ? darkMode ? "border-[#c7f64a]/50 bg-[#c7f64a]/12 text-[#dfff73]" : "border-[#a9c550] bg-[#eef8ca] text-[#4c6410]" : darkMode ? "border-white/14 text-white/72 hover:bg-white/[.06]" : "border-[#d2dae4] bg-white text-[#4d5969] hover:bg-[#f7f9fb]"}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isCompletedVideoSelectionMode ? "退出选择" : "选择"}
                    </button>
                    {isCompletedVideoSelectionMode ? (
                      <button
                        type="button"
                        onClick={toggleAllCompletedVideos}
                        aria-pressed={areAllCompletedVideosSelected}
                        className={`inline-flex min-h-9 items-center rounded-full border px-4 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] ${darkMode ? "border-white/14 text-white/72 hover:bg-white/[.06]" : "border-[#d2dae4] bg-white text-[#4d5969] hover:bg-[#f7f9fb]"}`}
                      >
                        {areAllCompletedVideosSelected ? "取消全选" : `全选（${completedLibtvVideos.length}）`}
                      </button>
                    ) : null}
                    {isCompletedVideoSelectionMode ? (
                      <div ref={videoDownloadMenuRef} className="relative">
                        <button
                          type="button"
                          onClick={() => setOpenVideoDownloadMenu((current) => !current)}
                          disabled={isDownloadingVideos || selectedCompletedVideos.length === 0}
                          aria-haspopup="menu"
                          aria-expanded={openVideoDownloadMenu}
                          aria-controls="video-download-mode-menu"
                          className={`inline-flex min-h-9 items-center gap-2 rounded-full px-4 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] disabled:cursor-not-allowed disabled:opacity-45 ${darkMode ? "bg-[#c7f64a] text-[#151914] hover:bg-[#d6ff6e]" : "bg-[#18181b] text-white hover:bg-[#303034]"}`}
                        >
                          {isDownloadingVideos ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                          {isDownloadingVideos
                            ? videoDownloadMode === "direct" && videoDownloadProgress
                              ? `下载中 ${videoDownloadProgress.completed}/${videoDownloadProgress.total}`
                              : `正在稳定打包 ${selectedCompletedVideos.length} 个…`
                            : `下载（${selectedCompletedVideos.length}）`}
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openVideoDownloadMenu ? "rotate-180" : ""}`} />
                        </button>
                        {openVideoDownloadMenu ? (
                          <div
                            id="video-download-mode-menu"
                            role="menu"
                            className={`absolute right-0 top-[calc(100%+8px)] z-40 w-[286px] overflow-hidden rounded-[14px] border p-1.5 text-left shadow-[0_18px_50px_rgba(0,0,0,.28)] ${darkMode ? "border-white/12 bg-[#202126] text-white" : "border-[#d8dee7] bg-white text-[#202631]"}`}
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void downloadSelectedVideosArchive()}
                              className={`flex w-full items-start gap-3 rounded-[10px] px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9fbd38] ${darkMode ? "hover:bg-white/[.07]" : "hover:bg-[#f4f7fa]"}`}
                            >
                              <Archive className={`mt-0.5 h-4 w-4 shrink-0 ${darkMode ? "text-[#dfff73]" : "text-[#6c861a]"}`} />
                              <span className="min-w-0">
                                <span className="flex items-center gap-2 text-xs font-black">
                                  稳定打包下载
                                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${darkMode ? "bg-[#c7f64a]/16 text-[#dfff73]" : "bg-[#eef8ca] text-[#536b14]"}`}>推荐</span>
                                </span>
                                <span className={`mt-1 block text-[11px] leading-4 ${darkMode ? "text-white/48" : "text-[#748094]"}`}>合并为一个 ZIP，数量多时更稳定，也不会触发多文件拦截</span>
                              </span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void downloadSelectedVideosDirect()}
                              className={`flex w-full items-start gap-3 rounded-[10px] px-3 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9fbd38] ${darkMode ? "hover:bg-white/[.07]" : "hover:bg-[#f4f7fa]"}`}
                            >
                              <Files className={`mt-0.5 h-4 w-4 shrink-0 ${darkMode ? "text-white/64" : "text-[#697587]"}`} />
                              <span className="min-w-0">
                                <span className="block text-xs font-black">逐个下载</span>
                                <span className={`mt-1 block text-[11px] leading-4 ${darkMode ? "text-white/48" : "text-[#748094]"}`}>按队列逐个校验并下载，可看到实时进度</span>
                              </span>
                            </button>
                            <p className={`px-3 pb-2 pt-1 text-[10px] leading-4 ${darkMode ? "text-white/36" : "text-[#8a95a5]"}`}>逐个下载时，浏览器可能询问是否允许下载多个文件。</p>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="mt-5 space-y-3">
                {displayedVideoGenerationBatches.map((batch, batchIndex) => {
                  const isCollapsed = collapsedVideoGenerationBatchIds.includes(batch.id);
                  const isPendingSetupBatch = pendingVideoGenerationBatch?.id === batch.id;
                  const completedCount = batch.videos.filter((item) => item.status === "completed" || Boolean(item.videoUrl)).length;
                  const pendingCount = batch.videos.filter((item) => item.status === "submitted" && !item.videoUrl).length;
                  const failedCount = batch.videos.filter((item) => item.status === "failed").length;
                  const batchLabel = batch.draftPageIndex === null ? "直接生成" : `第 ${batch.draftPageIndex + 1} 版方案`;

                  return (
                    <section key={batch.id} className={`overflow-hidden rounded-[14px] border ${darkMode ? "border-white/10 bg-white/[.025]" : "border-[#e1e7ef] bg-[#fafbfd]"}`}>
                      <button
                        type="button"
                        onClick={() => setCollapsedVideoGenerationBatchIds((current) => current.includes(batch.id)
                          ? current.filter((id) => id !== batch.id)
                          : [...current, batch.id])}
                        aria-expanded={!isCollapsed}
                        className={`flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#9fbd38] ${darkMode ? "hover:bg-white/[.04]" : "hover:bg-[#f5f7fa]"}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-black">{batchLabel}生成的视频</span>
                          <span className={`mt-1 block text-[11px] font-semibold ${darkMode ? "text-white/44" : "text-[#7d8999]"}`}>
                            第 {batchIndex + 1} 批 · 共 {batch.videos.length} 个 · 完成 {completedCount} · 生成中 {pendingCount}{failedCount ? ` · 失败 ${failedCount}` : ""}
                          </span>
                        </span>
                        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-200 ${isCollapsed ? "" : "rotate-180"}`} aria-hidden="true" />
                      </button>

                      {!isCollapsed ? (
                        <div className="border-t border-black/6 px-4 pb-4 pt-3 dark:border-white/8">
                          <div className={`grid items-start gap-3 ${getVideoPreviewGridClass(batch.videos[0]?.ratio)}`}>
                            {batch.videos.map((video, index) => {
                              const isSetupPlaceholder = isPendingSetupBatch && String(video.id).startsWith("pending-");
                              return (
                                <article key={video.draftId || video.id} className="min-w-0">
                                  <div className={`qyh-video-generation-frame relative isolate w-full overflow-hidden rounded-[14px] bg-[#101114] ${getVideoPreviewAspectClass(video.ratio)} ${video.videoUrl ? "is-complete" : video.status === "failed" || video.status === "cancelled" ? "is-failed" : "is-generating"}`}>
                                    {video.videoUrl ? (
                                      <>
                                        {isCreativeVideoMode(video.mode) ? (
                                          <CreativeVideoPlayer key={video.videoUrl} item={video} className="absolute inset-0 h-full w-full" />
                                        ) : (
                                          <GeneratedVideo src={video.videoUrl} controls playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
                                        )}
                                        {isCompletedVideoSelectionMode ? (
                                          <label className="absolute left-2.5 top-2.5 z-10 flex cursor-pointer items-center gap-1.5 rounded-full bg-black/72 px-2.5 py-1.5 text-[10px] font-black text-white backdrop-blur-sm">
                                            <input
                                              type="checkbox"
                                              aria-label={`选择下载 ${video.title}`}
                                              checked={selectedCompletedVideoIds.includes(String(video.id))}
                                              onChange={() => toggleCompletedVideoSelection(String(video.id))}
                                              className="h-3.5 w-3.5 accent-[#c7f64a]"
                                            />
                                            {selectedCompletedVideoIds.includes(String(video.id)) ? "已选择" : "选择"}
                                          </label>
                                        ) : null}
                                      </>
                                    ) : (
                                      <>
                                        <div className="qyh-video-generation-glow absolute inset-0" aria-hidden="true" />
                                        <div className="qyh-video-generation-scan absolute inset-0" aria-hidden="true" />
                                        <div className="absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                                          {video.status === "failed" || video.status === "cancelled" ? <X className="h-6 w-6 text-red-300" /> : <LoaderCircle className="h-6 w-6 animate-spin text-[#dfff73]" />}
                                          <span className="mt-3 text-[11px] font-black text-white">
                                            {video.status === "cancelled" ? "已取消" : video.status === "failed" ? "生成失败" : isSetupPlaceholder ? "正在提交任务" : "视频生成中"}
                                          </span>
                                          <span className="mt-1 text-[10px] font-semibold text-white/42">{video.ratio} · {video.duration}</span>
                                        </div>
                                        <span className="absolute left-2.5 top-2.5 text-[9px] font-black tabular-nums text-white/38">{String(index + 1).padStart(2, "0")}</span>
                                      </>
                                    )}
                                  </div>
                                  <h4 className="mt-2 truncate text-xs font-black">{cleanVideoOutputTitle(video.title)}</h4>
                                  <p className={`mt-1 truncate text-[10px] ${darkMode ? "text-white/42" : "text-[#8792a2]"}`}>
                                    {video.model} · {video.quality}{(video.attempts ?? 1) > 1 ? ` · 第 ${video.attempts} 次尝试` : ""}
                                  </p>
                                  {video.status === "submitted" && !isSetupPlaceholder ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleCancelVideoGenerations([String(video.id)])}
                                      disabled={cancellingVideoIds.includes(String(video.id))}
                                      className={`mt-2 text-[10px] font-bold underline-offset-2 transition hover:underline disabled:cursor-wait disabled:opacity-55 ${darkMode ? "text-red-200/72" : "text-red-600"}`}
                                    >
                                      {cancellingVideoIds.includes(String(video.id)) ? "正在取消…" : "取消生成"}
                                    </button>
                                  ) : null}
                                  {video.status === "failed" ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleRetryVideoGeneration(video)}
                                      disabled={retryingVideoIds.includes(String(video.id))}
                                      className={`mt-2 inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] disabled:cursor-wait disabled:opacity-55 ${darkMode ? "border-[#c7f64a]/30 text-[#dfff73] hover:bg-[#c7f64a]/10" : "border-[#b8ce70] bg-[#f7fbdc] text-[#536b14] hover:bg-[#eef7bd]"}`}
                                    >
                                      <RefreshCcw className={`h-3 w-3 ${retryingVideoIds.includes(String(video.id)) ? "animate-spin" : ""}`} aria-hidden="true" />
                                      {retryingVideoIds.includes(String(video.id)) ? "正在重新提交…" : "重新生成"}
                                    </button>
                                  ) : null}
                                  {video.status === "failed" || video.status === "cancelled" ? <p className="mt-1 line-clamp-2 text-[10px] font-semibold text-red-500">{getPublicVideoErrorMessage(video.error, video.status === "cancelled" ? "已取消生成。" : "生成失败，可直接重试。")}</p> : null}
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </section>
                  );
                })}
              </div>
            </div>
          ) : null}

          {videoDraftVersions.length ? (
            <div className="mt-6 border-t border-black/8 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => setAreVideoDraftsCollapsed((current) => !current)}
                aria-expanded={!areVideoDraftsCollapsed}
                className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-left transition ${darkMode ? "hover:bg-white/[.04]" : "hover:bg-[#f6f7f8]"}`}
              >
                <span>
                  <span className="block text-sm font-black">{isReplicateVideoMode ? "视频改编方案" : "视频方案"}</span>
                  <span className={`mt-0.5 block text-xs ${darkMode ? "text-white/42" : "text-[#8590a0]"}`}>
                    已提交 {videoDraftVersions.filter((draft) => draft.confirmed).length} / {videoDraftVersions.length}
                  </span>
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${areVideoDraftsCollapsed ? "" : "rotate-180"}`} />
              </button>

              {!areVideoDraftsCollapsed ? (
              <div className="mt-3 space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleAllVisibleVideoDrafts}
                      disabled={isGeneratingLibtvVideo || selectableVisibleVideoDrafts.length === 0}
                      aria-pressed={areAllVisibleVideoDraftsSelected}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-[8px] border px-3 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] disabled:cursor-not-allowed disabled:opacity-45 ${areAllVisibleVideoDraftsSelected ? darkMode ? "border-[#c7f64a]/50 bg-[#c7f64a]/12 text-[#dfff73]" : "border-[#a9c550] bg-[#eef8ca] text-[#4c6410]" : darkMode ? "border-white/14 text-white/68 hover:bg-white/[.06]" : "border-[#d5dde8] bg-white text-[#526072] hover:bg-[#f4f7fa]"}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {areAllVisibleVideoDraftsSelected ? "取消全选" : "全选本页"}
                    </button>
                    <span className={`text-[11px] font-semibold ${darkMode ? "text-white/38" : "text-[#8792a2]"}`}>本页 {visibleVideoDrafts.length} 个方案</span>
                  </div>
                  <span className={`text-[11px] font-black tabular-nums ${darkMode ? "text-white/48" : "text-[#758194]"}`}>{videoDraftPageIndex + 1} / {videoDraftPageCount}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label={`第 ${videoDraftPageIndex + 1} 页视频方案，两排每排五个`}>
                {visibleVideoDrafts.map((draft, index) => {
                  const isGeneratingThis = generatingDraftIds.includes(draft.id);
                  const draftVideo = allVideoGenerationRecords.find((item) => item.draftId === draft.id);
                  return (
                    <div
                      key={draft.id}
                      className={`flex min-h-[86px] items-start gap-2 rounded-[12px] border p-3 transition ${
                        activeDraft?.id === draft.id
                          ? darkMode
                            ? "border-[#c7f64a]/70 bg-[#282a31]"
                            : "border-[#9fbd38]/55 bg-[#f1f2f4]"
                          : darkMode
                            ? "border-white/10 bg-white/[.04]"
                            : "border-[#e6edf6] bg-[#fbfdff]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDraftSelection(draft.id)}
                        disabled={draft.confirmed || isGeneratingLibtvVideo}
                        aria-pressed={draft.selected}
                        aria-label={draft.confirmed ? `${draft.title || `版本 ${index + 1}`}已提交` : `勾选${draft.title || `版本 ${index + 1}`}`}
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          draft.selected
                            ? "border-[#c7f64a] bg-[#c7f64a] text-[#18181b]"
                            : darkMode
                              ? "border-white/24 bg-transparent text-transparent hover:border-white/42"
                              : "border-[#cdd8e6] bg-transparent text-transparent hover:border-[#9aa9bd]"
                        }`}
                      >
                        {draft.selected ? <Check className="h-3 w-3" /> : null}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDraftId(draft.id)}
                        aria-expanded={activeDraft?.id === draft.id}
                        aria-controls="active-video-draft-prompt"
                        className="min-w-0 flex-1 self-stretch text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38]"
                      >
                        <div className="flex h-full items-start justify-between gap-2">
                          <span className="line-clamp-3 text-sm font-black leading-5">{draft.title || `版本 ${index + 1}`}</span>
                          {isGeneratingThis || draftVideo?.status === "submitted" ? (
                            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-[#c7f64a]" />
                          ) : draftVideo?.status === "failed" ? (
                            <X className="h-4 w-4 shrink-0 text-red-500" />
                          ) : draft.confirmed ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34c759]" />
                          ) : null}
                        </div>
                      </button>
                    </div>
                  );
                })}
                </div>
                {videoDraftPageCount > 1 ? (
                  <nav className="flex items-center justify-center gap-1.5 py-1" aria-label="视频方案分页">
                    <button
                      type="button"
                      onClick={() => showVideoDraftPage(videoDraftPageIndex - 1)}
                      disabled={videoDraftPageIndex === 0}
                      className={`min-h-8 rounded-[8px] border px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-35 ${darkMode ? "border-white/12 text-white/66 hover:bg-white/[.06]" : "border-[#d7dfe9] bg-white text-[#556274] hover:bg-[#f4f7fa]"}`}
                    >
                      上一页
                    </button>
                    {Array.from({ length: videoDraftPageCount }, (_, pageIndex) => (
                      <button
                        key={pageIndex}
                        type="button"
                        onClick={() => showVideoDraftPage(pageIndex)}
                        aria-current={pageIndex === videoDraftPageIndex ? "page" : undefined}
                        aria-label={`第 ${pageIndex + 1} 页`}
                        className={`h-8 min-w-8 rounded-[8px] px-2 text-xs font-black transition ${pageIndex === videoDraftPageIndex ? "bg-[#c7f64a] text-[#18181b]" : darkMode ? "text-white/60 hover:bg-white/[.06]" : "text-[#667386] hover:bg-[#eef2f6]"}`}
                      >
                        {pageIndex + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => showVideoDraftPage(videoDraftPageIndex + 1)}
                      disabled={videoDraftPageIndex >= videoDraftPageCount - 1}
                      className={`min-h-8 rounded-[8px] border px-3 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-35 ${darkMode ? "border-white/12 text-white/66 hover:bg-white/[.06]" : "border-[#d7dfe9] bg-white text-[#556274] hover:bg-[#f4f7fa]"}`}
                    >
                      下一页
                    </button>
                  </nav>
                ) : null}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className={`text-xs ${darkMode ? "text-white/46" : "text-[#8593a6]"}`}>
                    已勾选 {videoDraftVersions.filter((draft) => draft.selected && !draft.confirmed).length} / 10（单次上限）
                  </span>
                  <button
                    type="button"
                    onClick={handleGenerateSelectedVideos}
                    disabled={isGeneratingLibtvVideo || !videoDraftVersions.some((draft) => draft.selected && !draft.confirmed)}
                    className="h-8 rounded-[9px] bg-[#c7f64a] px-4 text-sm font-bold text-[#18181b] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isGeneratingLibtvVideo ? "视频生成中..." : "生成勾选版本"}
                  </button>
                </div>
                {videoDraftVersions.length >= 10 ? (
                  <div className={`mt-3 rounded-[12px] border p-3 ${darkMode ? "border-white/10 bg-white/[.035]" : "border-[#e2e8f0] bg-[#f8fafc]"}`}>
                    <p className={`text-xs leading-5 ${darkMode ? "text-white/52" : "text-[#6e7a8d]"}`}>
                      已完成 {videoDraftVersions.length} 版，可在保留现有方案的同时继续扩展新方向。
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleGenerateClick("script", true)}
                      disabled={isGeneratingVideoDraft || isGeneratingLibtvVideo}
                      className={`mt-2 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-[9px] border px-3 text-xs font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] disabled:cursor-not-allowed disabled:opacity-50 ${darkMode ? "border-[#c7f64a]/28 bg-[#c7f64a]/8 text-[#dfff73] hover:bg-[#c7f64a]/14" : "border-[#b8ce6a] bg-[#f7fbe9] text-[#526811] hover:bg-[#eff7d5]"}`}
                    >
                      <RefreshCcw className={`h-3.5 w-3.5 ${isGeneratingVideoDraft ? "animate-spin" : ""}`} />
                      {isGeneratingVideoDraft
                        ? videoAnalysisTaskPhase === "queued" ? "新版本正在排队…" : "正在后台分析新的 10 版…"
                        : "再分析不同的 10 版"}
                    </button>
                  </div>
                ) : null}
              </div>

              <div id="active-video-draft-prompt" className={`min-h-[180px] rounded-[14px] border p-5 ${darkMode ? "border-white/10 bg-[#141519]" : "border-[#dbdce2] bg-[#f8f8fa]"}`}>
                {activeDraft ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-base font-black">{activeDraft.title}</h3>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyVideoDraft(activeDraft)}
                          aria-live="polite"
                          className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-3 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9fbd38] ${darkMode ? "border-white/14 text-white/72 hover:bg-white/[.06]" : "border-[#d7dee8] bg-white text-[#526072] hover:bg-[#f4f7fa]"}`}
                        >
                          {videoDraftCopyState?.draftId === activeDraft.id && videoDraftCopyState.status === "copied" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {videoDraftCopyState?.draftId === activeDraft.id
                            ? videoDraftCopyState.status === "copied" ? "已复制提示词" : "复制失败，重试"
                            : "复制提示词"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmAndGenerateVideo(activeDraft)}
                          disabled={isGeneratingLibtvVideo || activeDraft.confirmed}
                          className={`h-8 rounded-[9px] px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 ${activeDraft.confirmed ? "bg-[#3f424a] text-white" : "bg-[#c7f64a] text-[#18181b]"}`}
                        >
                          {activeDraft.confirmed ? "已提交" : generatingDraftId === activeDraft.id ? "提交中..." : "开始生成"}
                        </button>
                      </div>
                    </div>
                    <div className={`mt-4 max-h-[560px] overflow-auto whitespace-pre-wrap rounded-[12px] border p-4 text-sm leading-7 ${darkMode ? "border-white/10 bg-black/16 text-white/82" : "border-[#e5ebf3] bg-white text-[#273142]"}`}>
                      {activeDraft.content}
                    </div>
                  </>
                ) : (
                  <div className="flex min-h-[138px] items-center justify-center text-center">
                    <p className={`max-w-[42ch] text-sm leading-6 ${darkMode ? "text-white/42" : "text-[#7b8798]"}`}>
                      点击上方任一方案标题后，在这里查看完整提示词并开始生成视频。
                    </p>
                  </div>
                )}
              </div>
              </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {activePromptTab === "工作流" && (isGeneratingVideoDraft || videoDraftError) ? (
        <section className={`qyh-reveal mx-auto mt-8 max-w-[980px] rounded-[16px] border p-5 text-left ${darkMode ? "border-white/10 bg-[#18191d] text-white shadow-[0_20px_58px_rgba(0,0,0,.22)]" : "border-[#dbdce2] bg-[#ffffff] text-[#18181b] shadow-[0_18px_50px_rgba(24,24,27,.09)]"}`}>
          {isGeneratingVideoDraft ? (
            <div className={`rounded-[14px] border p-5 ${darkMode ? "border-white/10 bg-white/[.04]" : "border-[#e5ebf3] bg-[#f8fbff]"}`}>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 animate-pulse rounded-full bg-[#c7f64a]" />
                <span className="text-sm font-semibold">
                  正在并行生成成套主图 · {workflowGenerationProgress.completed}/{workflowGenerationProgress.total}
                </span>
              </div>
              <div className={`mt-4 h-2 overflow-hidden rounded-full ${darkMode ? "bg-white/10" : "bg-[#e8eef7]"}`}>
                <div
                  className="h-full rounded-full bg-[#c7f64a] transition-[width] duration-500"
                  style={{ width: `${workflowGenerationProgress.total ? Math.max(5, (workflowGenerationProgress.completed / workflowGenerationProgress.total) * 100) : 5}%` }}
                />
              </div>
              <p className={`mt-3 text-xs ${darkMode ? "text-white/42" : "text-[#7c8798]"}`}>已同时提交 {workflowGenerationProgress.total} 个独立任务；产品主体保持一致，每张主图采用不同构图。</p>
            </div>
          ) : null}
          {videoDraftError ? (
            <div className={`rounded-[14px] border px-4 py-3 text-sm font-semibold ${darkMode ? "border-red-400/30 bg-red-500/10 text-red-100" : "border-red-100 bg-red-50 text-red-600"}`}>
              {videoDraftError}
            </div>
          ) : null}
        </section>
      ) : null}

      {activePromptTab === "工作流" && latestWorkflowImages.length > 0 ? (
        <section className={`qyh-reveal mx-auto mt-8 max-w-[980px] rounded-[16px] border p-5 text-left ${darkMode ? "border-white/10 bg-[#18191d] text-white shadow-[0_20px_58px_rgba(0,0,0,.22)]" : "border-[#dbdce2] bg-[#ffffff] text-[#18181b] shadow-[0_18px_50px_rgba(24,24,27,.09)]"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black">生成结果检查</h3>
              <p className={`mt-1 text-sm ${darkMode ? "text-white/48" : "text-[#7c8798]"}`}>
                本次生成 {latestWorkflowImages.length} 张套图，已同步保存到“项目版本 / 主图”。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadWorkflowImages}
                disabled={isDownloadingWorkflowImages || latestWorkflowImages.length === 0}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] px-4 text-sm font-semibold transition disabled:opacity-50 ${darkMode ? "bg-white text-[#17191d] hover:bg-white/90" : "bg-[#17191d] text-white hover:bg-[#2a2a2a]"}`}
              >
                <Download className="h-3.5 w-3.5" />
                {isDownloadingWorkflowImages ? "打包中..." : `下载全部 (${latestWorkflowImages.length})`}
              </button>
              <button
                type="button"
                onClick={() => { setRecordTab("图片"); setPage("templates"); }}
                className={`h-8 rounded-[9px] border px-4 text-sm font-semibold transition ${darkMode ? "border-white/10 text-white/70 hover:bg-white/[.08]" : "border-[#d8e2ef] bg-white text-[#536074] hover:bg-[#f7fbff]"}`}
              >
                查看主图记录
              </button>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latestWorkflowImages.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedCase(item)}
                className={`group overflow-hidden rounded-[14px] border text-left transition ${darkMode ? "border-white/10 bg-[#141519] hover:bg-white/[.05]" : "border-[#dbdce2] bg-[#f8f8fa] hover:bg-white"}`}
              >
                <div className="relative aspect-square overflow-hidden bg-black/5">
                  <img src={item.source} alt={item.title} loading="lazy" decoding="async" className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]" />
                  <span className={`absolute right-3 top-3 rounded-full p-2 backdrop-blur ${darkMode ? "bg-black/38 text-white" : "bg-white/78 text-[#384354]"}`}>
                    <Maximize2 className="h-4 w-4" />
                  </span>
                </div>
                <div className="p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-semibold">{item.title}</span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${darkMode ? "bg-[#c7f64a]/12 text-[#dff79f]" : "bg-[#f0f1f3] text-[#30323a]"}`}>主图</span>
                  </div>
                  <p className={`mt-2 line-clamp-2 text-xs leading-5 ${darkMode ? "text-white/46" : "text-[#7c8798]"}`}>{item.prompt}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {embedded ? null : renderCases()}
    </>
  );

  const renderCases = () => {
    // 作品记录展示图片 + 视频：默认"全部"，可用 Tab 切换筛选
    const recordTabs = ["全部", "图片", "视频"] as const;
    const visibleCases = recordTab === "全部"
      ? allCases
      : recordTab === "视频"
        ? allCases.filter((item) => item.category === "视频" || Boolean(item.videoUrl))
        : allCases.filter((item) => item.category !== "视频" && !item.videoUrl);

    return (
    <section className="relative z-0 mt-16">
      <h2 className="qyh-reveal text-2xl font-bold tracking-[-0.02em]">作品记录</h2>
      <div className="mt-5 flex flex-wrap gap-4 text-sm">
        {recordTabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setRecordTab(tab)}
            className={`h-10 rounded-[8px] px-5 ${recordTab === tab ? (darkMode ? "bg-white/10 font-semibold text-white" : "bg-[#eef2f7] font-semibold text-[#151a28]") : darkMode ? "text-white/52" : "text-[#687284]"}`}
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        {visibleCases.length === 0 ? (
          <p className={`col-span-full py-12 text-center text-sm ${darkMode ? "text-white/42" : "text-[#8a95a5]"}`}>还没有作品记录，去生成一些图片或视频吧。</p>
        ) : null}
        {visibleCases.map((item) => (
          <button key={item.id} type="button" onClick={() => setSelectedCase(item)} className={`qyh-reveal qyh-card-hover group overflow-hidden rounded-[14px] text-left ${darkMode ? "border border-white/10 bg-[#18191d] shadow-[0_16px_40px_rgba(0,0,0,.24)]" : "border border-[#dbdce2] bg-[#ffffff] shadow-[0_16px_40px_rgba(24,24,27,.09)]"}`}>
            {item.videoUrl ? (
              <video src={item.videoUrl} muted playsInline className="aspect-[4/5] w-full bg-black object-cover object-top transition duration-300 group-hover:scale-[1.03]" />
            ) : item.source ? (
              <img src={item.source} alt={item.title} loading="lazy" decoding="async" className="aspect-[4/5] w-full object-cover object-top transition duration-300 group-hover:scale-[1.03]" />
            ) : (
              <span className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 bg-[#111216] text-white/42">
                {item.status === "submitted" ? <LoaderCircle className="h-5 w-5 animate-spin text-[#dfff73]" /> : <Video className="h-5 w-5" />}
                <span className="text-[11px] font-bold">{item.status === "submitted" ? "生成中" : item.status === "cancelled" ? "已取消" : "暂无成片"}</span>
              </span>
            )}
            <div className="flex items-center justify-between p-3">
              <span className="truncate text-sm font-semibold">{item.title}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${item.videoUrl ? "bg-[#c7f64a]/12 text-[#9fbd38] dark:text-[#dff79f]" : darkMode ? "bg-white/8 text-white/52" : "bg-[#e9eaee] text-[#62636a]"}`}>
                {item.videoUrl ? "视频" : item.category || "图片"}
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
    );
  };

  const renderPage = () => {
    let content: React.ReactNode;
    if (page === "home") content = renderHome();
    else if (page === "create") content = <WorkflowStudio darkMode={darkMode} onBack={() => setPage("home")} />;
    else if (page === "imageTools") content = <EcommerceMainImageGenerator darkMode={darkMode} onBack={() => setPage("home")} />;
    else if (page === "modelTools") content = <ProductRetouch darkMode={darkMode} onBack={() => setPage("home")} />;
    else if (page === "videoTools") content = <CanvasProjectLibrary darkMode={darkMode} onEnterWorkspace={() => setCanvasFullscreen(true)} onExitWorkspace={() => setCanvasFullscreen(false)} />;
    else if (page === "templates") content = renderCases();
    // 「Ai对话」由导航点击直接 onOpenChat 切到对话窗口，不会走到这里。
    // 兜底：若状态意外变成 assets，也回到首页，避免白屏。
    else if (page === "assets") content = renderHome();
    else if (page === "settings") content = <SimplePanel darkMode={darkMode} title="账户设置" subtitle={`当前账号：${maskAccount(identity.label)}`} items={["个人资料", "品牌设置", "隐私与安全", "数据备份"]} />;
    else if (page === "invite") content = <SimplePanel darkMode={darkMode} title="分享工作台" subtitle="把这个个人工作台分享给同一局域网的设备使用。" items={["局域网地址", "访问说明", "同步记录", "常见问题"]} />;
    else if (page === "membership") content = <SimplePanel darkMode={darkMode} title="本地配置" subtitle="查看模型、图片生成、下载和工作台相关设置。" items={["模型配置", "图片生成", "下载设置", "数据空间"]} />;
    else if (page === "messages") content = <SimplePanel darkMode={darkMode} title="任务提醒" subtitle="查看分析、生成、质检、导出和素材保存状态。" items={["分析完成", "图片生成", "质量检查", "待确认"]} />;
    else if (page === "more") content = <SimplePanel darkMode={darkMode} title="更多工具" subtitle="扩展商品视觉生产能力。" items={["批量尺寸", "多语言文案", "品牌风格库", "平台规范"]} />;
    else content = (
      <SimplePanel
        darkMode={darkMode}
        title={navTop.find((item) => item.key === page)?.label || "创作工具"}
        subtitle="选择工具、上传产品资料并确认平台参数，即可创建新的商品视觉任务。"
        items={["上传产品", "确认事实", "设置平台", "生成图片", "质量检查", "批量导出"]}
      />
    );

    // key={page} 变化触发 React 重挂 → 播放 qyh-page-enter 淡入过渡，消除硬切感
    return <div key={page} className="qyh-page-enter">{content}</div>;
  };

  // 画布模式：画布模式下已选中具体画布 → 全屏，折叠侧栏，主区域不留白
  const isCanvasMode = page === "videoTools" && canvasFullscreen;

  if (embedded) return <div className="studio-video-embedded qyh-motion-root">{renderPage()}{selectedCase ? <CasePreview item={selectedCase} onClose={() => setSelectedCase(null)} /> : null}</div>;

  return (
    <main className={`qyh-creator-workspace qyh-motion-root min-h-[100dvh] transition-colors duration-300 ${darkMode ? "bg-[#111216] text-[#f4f4f5]" : "bg-[#f4f4f6] text-[#18181b]"}`}>
      {mobileNavOpen ? <button type="button" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-[2px] xl:hidden" aria-label="关闭导航" /> : null}
      {isCanvasMode ? null : (
      <aside className={`qyh-nav-motion fixed bottom-0 left-0 top-0 z-[70] flex w-[264px] flex-col border-r px-3 py-5 shadow-[18px_0_50px_rgba(0,0,0,.16)] transition-transform duration-300 xl:translate-x-0 xl:shadow-none ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"} ${darkMode ? "border-white/8 bg-[#0d0e11]" : "border-[#d7d8de] bg-[#e9eaee]"}`}>
        <button type="button" onClick={() => setMobileNavOpen(false)} className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg xl:hidden ${darkMode ? "hover:bg-white/8" : "hover:bg-black/5"}`} aria-label="关闭导航">
          <X className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className={`flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left transition ${darkMode ? "hover:bg-white/[.06]" : "hover:bg-white/70"}`}
          aria-label="返回网站主页"
        >
          <StudioBrandMark className="h-10 w-10" />
          <span className={`text-base font-bold tracking-tight ${darkMode ? "text-[#f4f4f5]" : "text-[#18181b]"}`}>内部工作台</span>
        </button>
        <nav className={`mt-7 space-y-1 border-b pb-5 ${darkMode ? "border-white/10" : "border-[#d2d4da]"}`}>
          {renderNav(navTop)}
          <a href="/workspace" className={`qyh-sidebar-nav-item relative flex h-11 w-full items-center gap-3 rounded-[8px] px-4 text-sm ${darkMode ? "text-white/60 hover:bg-white/[.07] hover:text-white" : "text-[#62636a] hover:bg-white/70 hover:text-[#18181b]"}`}>
            <LayoutDashboard className="h-5 w-5" />
            <span>市场视觉分析</span>
          </a>
        </nav>
        <nav className={`mt-5 space-y-1 border-b pb-5 ${darkMode ? "border-white/10" : "border-[#d2d4da]"}`}>{renderNav(navMid)}</nav>
        <nav className="absolute bottom-8 left-3 right-3 space-y-1">
          {renderNav([
            { key: "messages", label: "消息中心", icon: Bell },
            { key: "more", label: "更多工具", icon: MoreHorizontal },
          ])}
        </nav>
      </aside>
      )}

      <section className={isCanvasMode ? "" : "xl:pl-[264px]"}>
        {isCanvasMode ? null : (
          <header className={`sticky top-0 z-50 flex h-14 items-center justify-between border-b px-4 backdrop-blur-xl xl:hidden ${darkMode ? "border-white/8 bg-[#111216]/92" : "border-[#d7d8de] bg-[#f4f4f6]/92"}`}>
            <button type="button" onClick={() => setMobileNavOpen(true)} className={`flex h-9 w-9 items-center justify-center rounded-lg ${darkMode ? "hover:bg-white/8" : "hover:bg-black/5"}`} aria-label="打开导航">
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold">商品视觉工作台</span>
            <WorkspaceStatus darkMode={darkMode} compact />
          </header>
        )}
        <div className={isCanvasMode ? "h-[100dvh]" : "mx-auto max-w-[1484px] px-4 pb-16 pt-6 sm:px-6 md:px-10 md:pt-9"}>{renderPage()}</div>
      </section>
      {selectedCase ? <CasePreview item={selectedCase} onClose={() => setSelectedCase(null)} /> : null}
    </main>
  );
}

function SimplePanel({ darkMode, title, subtitle, items }: { darkMode: boolean; title: string; subtitle: string; items: string[] }) {
  return (
    <section>
      <div className={`qyh-reveal rounded-[16px] p-7 ${darkMode ? "border border-white/10 bg-[#18191d] shadow-[0_18px_52px_rgba(0,0,0,.24)]" : "border border-[#dbdce2] bg-white shadow-[0_18px_52px_rgba(24,24,27,.08)]"}`}>
        <h1 className="text-3xl font-black">{title}</h1>
        <p className={`mt-3 max-w-2xl ${darkMode ? "text-white/58" : "text-[#6b6d76]"}`}>{subtitle}</p>
        <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => (
            <button key={item} className={`qyh-reveal qyh-card-hover flex min-h-28 items-center justify-between rounded-[14px] border p-5 text-left transition ${darkMode ? "border-white/10 bg-white/[.04] hover:border-white/20" : "border-[#dbdce2] bg-[#f8f8fa] hover:border-[#bfc1c9] hover:shadow-[0_14px_30px_rgba(24,24,27,.08)]"}`} style={{ "--reveal-delay": `${index * 70}ms` } as React.CSSProperties}>
              <span>
                <span className="block font-bold">{item}</span>
                <span className={`mt-2 block text-sm ${darkMode ? "text-white/48" : "text-[#747680]"}`}>功能入口 {index + 1}</span>
              </span>
              <ChevronRight className={`h-5 w-5 ${darkMode ? "text-white/38" : "text-[#9aa3af]"}`} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
