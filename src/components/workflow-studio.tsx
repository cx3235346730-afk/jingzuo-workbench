"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Copy, Download, ExternalLink, Images, Link2, LoaderCircle, Pencil, RefreshCw, Save, Sparkles, UploadCloud, X, ZoomIn } from "lucide-react";
import { compressImageAttachment } from "@/lib/image-compression";
import { VISUAL_WORKBENCH_PROMPT_PROFILE } from "@/lib/image/visual-workbench";
import type { SellingPointAnalysis } from "@/lib/workflow/selling-point-analysis";
import {
  buildMainImageStylePrompt,
  buildSupplementarySetPrompt,
  designAssetTypeForPlans,
  resolveMainImageStyleDirections,
} from "@/lib/workflow/main-image-styles";
import type { DesignAssetType } from "@/lib/workflow/main-image-styles";
import {
  itemIdFromUrl,
  validProductUrl,
} from "@/lib/visualflow/market-analysis";

type WorkflowStudioProps = {
  /** 深色模式(跟随 dashboard 主题)。 */
  darkMode: boolean;
  /** 返回首页的回调。 */
  onBack: () => void;
};

type ProductImage = {
  id: string;
  dataUrl: string;
  name: string;
};

type Stage = "input" | "fetching" | "select" | "planning";

type ProductGalleryResponse = {
  success?: boolean;
  data?: {
    itemId: string;
    siteId: string;
    images: string[];
    imageCount: number;
    expectedCount: number;
    complete: boolean;
    message: string;
  };
  error?: { message?: string };
};

type SellingPointAnalysisResponse = {
  success?: boolean;
  data?: SellingPointAnalysis & {
    source: "OpenAI" | "AI";
    model: string;
    analyzedImageCount: number;
  };
  error?: { message?: string };
};

type ImageDesignPlanResponse = {
  success?: boolean;
  data?: {
    source: "OpenAI";
    summary: string;
    imageAnalyses: Array<{
      imageIndex: number;
      role: string;
      visibleElements: string;
      sellingPoints: string[];
      designUse: string;
      cautions: string;
    }>;
    plans: Array<{
      number: number;
      title: string;
      goal: string;
      layout: string;
      visualFocus: string;
      copy: string;
      sourceEvidence: string;
      generationPrompt: string;
    }>;
  };
  error?: { message?: string };
};

type ImageDesignPlan = NonNullable<ImageDesignPlanResponse["data"]>;
type MainImagePlan = ImageDesignPlan["plans"][number];
const MAX_SELECTED_DESIGN_PLANS = 1;
const MAX_SELLING_POINT_IMAGES = 12;
const STYLE_EXPLORATION_COUNT = 3;
const STYLE_GENERATION_ATTEMPTS = 2;

type GeneratedStyleImage = {
  id: string;
  url: string;
  assetType: DesignAssetType;
  styleKey: string;
  styleName: string;
  styleSummary: string;
  styleTone: string;
  prompt: string;
  model?: string;
};

type GeneratedSetImage = {
  id: string;
  url: string;
  planNumber: number;
  planTitle: string;
  prompt: string;
  model?: string;
};

type WorkflowReferenceImage = {
  name: string;
  dataUrl: string;
};

type ImageGenerationResponse = {
  imageUrl?: string;
  imageUrls?: string[];
  model?: string;
  error?: string;
};

async function requestWorkflowImage(
  prompt: string,
  referenceImages: WorkflowReferenceImage[],
  label: string,
) {
  let lastError = new Error(`${label}生成失败`);

  for (let attempt = 0; attempt < STYLE_GENERATION_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          count: 1,
          sizePreset: "2k",
          aspect: "square",
          referenceImages,
          requireReference: true,
          promptProfile: VISUAL_WORKBENCH_PROMPT_PROFILE,
        }),
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(`${label}网络请求失败`);
      if (attempt + 1 < STYLE_GENERATION_ATTEMPTS) {
        await new Promise((resolve) => window.setTimeout(resolve, 1_500 * (attempt + 1)));
        continue;
      }
      throw lastError;
    }

    let payload: ImageGenerationResponse = {};
    try {
      payload = (await response.json()) as ImageGenerationResponse;
    } catch {
      lastError = new Error(`${label}返回内容不完整`);
    }

    const url = payload.imageUrls?.[0] || payload.imageUrl;
    if (response.ok && url) return { url, model: payload.model };

    lastError = new Error(payload.error || lastError.message || `${label}生成失败`);
    const retryable = response.status === 429 || response.status >= 500 || (response.ok && !url);
    if (!retryable || attempt + 1 >= STYLE_GENERATION_ATTEMPTS) throw lastError;
    await new Promise((resolve) => window.setTimeout(resolve, 1_500 * (attempt + 1)));
  }

  throw lastError;
}

/** 从美客多链接推断站点 ID(用于商品编号解析)。 */
function detectSiteId(url: string): string {
  if (/mercadolibre\.com\.mx|mercadolivre\.com\.mx/i.test(url)) return "MLM";
  if (/mercadolivre\.com\.br/i.test(url)) return "MLB";
  if (/mercadolibre\.com\.ar/i.test(url)) return "MLA";
  if (/mercadolibre\.cl/i.test(url)) return "MLC";
  return "MLM";
}

/**
 * 工作流工作室: 独立的「工作流」页面。
 *
 * 流程:
 * 1. 上传产品图片 + 填写美客多链接
 * 2. 点确认 → 服务端聚合商品页、官方接口与市场数据中的全部展示图
 * 3. 前端展示抓到的图,用户筛选
 */
export function WorkflowStudio({ darkMode, onBack }: WorkflowStudioProps) {
  const theme = {
    text: darkMode ? "text-[#f4f4f5]" : "text-[#18181b]",
    subtle: darkMode ? "text-[#adb0b8]" : "text-[#62636a]",
    card: darkMode ? "border-white/9 bg-[#18191d]" : "border-[#dbdce2] bg-[#ffffff]",
    input: darkMode
      ? "border-white/10 bg-[#18191d] text-[#f4f4f5] placeholder:text-white/36 focus:border-[#c7f64a]"
      : "border-[#dbdce2] bg-[#ffffff] text-[#18181b] placeholder:text-[#8b8d96] focus:border-[#9fbd38]",
    dashed: darkMode
      ? "border-white/16 hover:border-[#c7f64a]/42 hover:bg-[#c7f64a]/6"
      : "border-black/12 hover:border-[#9fbd38]/46 hover:bg-[#9fbd38]/5",
    primary: "bg-[#c7f64a] text-[#18181b] hover:bg-[#d2ff5a]",
    selectedRing: "ring-2 ring-[#9fbd38] dark:ring-[#c7f64a]",
  };

  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [mercadoUrl, setMercadoUrl] = useState("");
  const [isCompressing, setIsCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 抓取与筛选阶段
  const [stage, setStage] = useState<Stage>("input");
  const [fetchedImages, setFetchedImages] = useState<string[]>([]);
  const [selectedImageUrls, setSelectedImageUrls] = useState<Set<string>>(new Set());
  const [fetchError, setFetchError] = useState("");
  const [fetchNotice, setFetchNotice] = useState("");
  const [galleryComplete, setGalleryComplete] = useState(true);
  const [resolvedItemId, setResolvedItemId] = useState("");
  const [isDownloadingGallery, setIsDownloadingGallery] = useState(false);
  const [galleryDownloadError, setGalleryDownloadError] = useState("");
  const [sellingPointAnalysis, setSellingPointAnalysis] = useState<SellingPointAnalysisResponse["data"] | null>(null);
  const [isAnalyzingSellingPoints, setIsAnalyzingSellingPoints] = useState(false);
  const [sellingPointError, setSellingPointError] = useState("");
  const [sellingPointCopyState, setSellingPointCopyState] = useState<{
    key: string;
    status: "copied" | "error";
  } | null>(null);
  const sellingPointRequestIdRef = useRef(0);
  const [planError, setPlanError] = useState("");
  const [designPlan, setDesignPlan] = useState<ImageDesignPlanResponse["data"] | null>(null);
  const [editingPlanNumber, setEditingPlanNumber] = useState<number | null>(null);
  const [expandedAnalysisIndex, setExpandedAnalysisIndex] = useState<number | null>(null);
  const [expandedPlanNumber, setExpandedPlanNumber] = useState<number | null>(null);
  const [activePlanModule, setActivePlanModule] = useState<DesignAssetType>("main");
  const [selectedPlanNumbers, setSelectedPlanNumbers] = useState<Set<number>>(new Set());
  const [confirmedDesignPlan, setConfirmedDesignPlan] = useState(false);
  const [isGeneratingStyles, setIsGeneratingStyles] = useState(false);
  const [styleGenerationProgress, setStyleGenerationProgress] = useState({ completed: 0, total: 0 });
  const [generatedStyleImages, setGeneratedStyleImages] = useState<GeneratedStyleImage[]>([]);
  const [styleGenerationError, setStyleGenerationError] = useState("");
  const [selectedStyleImageId, setSelectedStyleImageId] = useState<string | null>(null);
  const [isGeneratingSet, setIsGeneratingSet] = useState(false);
  const [setGenerationProgress, setSetGenerationProgress] = useState({ completed: 0, total: 0 });
  const [generatedSetImages, setGeneratedSetImages] = useState<GeneratedSetImage[]>([]);
  const [setGenerationError, setSetGenerationError] = useState("");
  const [previewStyleUrl, setPreviewStyleUrl] = useState<string | null>(null);

  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const selected = Array.from(files).filter((file) => file.type.startsWith("image/")).slice(0, 20);
    if (selected.length === 0) return;

    setIsCompressing(true);
    try {
      const uploaded = await Promise.all(
        selected.map(async (file) => {
          try {
            const compressed = await compressImageAttachment(file);
            return {
              id: `wf-${Date.now()}-${Math.random().toString(16).slice(2)}`,
              dataUrl: compressed.dataUrl,
              name: compressed.name,
            };
          } catch {
            return null;
          }
        }),
      );
      const valid = uploaded.filter((item): item is ProductImage => Boolean(item));
      setProductImages((current) => [...current, ...valid].slice(0, 20));
    } finally {
      setIsCompressing(false);
    }
  }, []);

  const removeImage = useCallback((id: string) => {
    setProductImages((current) => current.filter((image) => image.id !== id));
  }, []);

  // 美客多链接实时校验
  const trimmedUrl = mercadoUrl.trim();
  const isValidUrl = Boolean(trimmedUrl) && Boolean(validProductUrl(trimmedUrl));
  const itemId = isValidUrl ? itemIdFromUrl(trimmedUrl, detectSiteId(trimmedUrl)) : "";
  // 只要有有效链接就能确认抓取;产品图为可选补充。
  const canSubmit = isValidUrl;

  async function requestProductGallery(url: string) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    let response: Response;
    try {
      response = await fetch("/api/workflow/product-gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new Error("抓取商品展示图超时，请稍后重试。");
      }
      throw new Error("无法连接到网站服务，请刷新页面后重试。");
    } finally {
      window.clearTimeout(timeoutId);
    }

    let payload: ProductGalleryResponse;
    try {
      payload = (await response.json()) as ProductGalleryResponse;
    } catch {
      throw new Error("服务返回内容异常，请刷新页面后重试。");
    }
    if (!response.ok || !payload.success || !payload.data) {
      throw new Error(payload.error?.message || "抓取商品展示图失败，请稍后重试。");
    }
    return payload.data;
  }

  /** 抓取链接中的完整商品展示图。 */
  async function handleConfirmAndFetch() {
    if (!canSubmit) return;
    const siteId = detectSiteId(trimmedUrl);
    const id = itemIdFromUrl(trimmedUrl, siteId);
    setResolvedItemId(id);
    setStage("fetching");
    setFetchError("");
    setFetchNotice("");
    setGalleryDownloadError("");
    sellingPointRequestIdRef.current += 1;
    setSellingPointAnalysis(null);
    setSellingPointError("");
    setIsAnalyzingSellingPoints(false);
    setPlanError("");
    setDesignPlan(null);
    setEditingPlanNumber(null);
    setExpandedAnalysisIndex(null);
    setExpandedPlanNumber(null);
    setActivePlanModule("main");
    setSelectedPlanNumbers(new Set());
    resetStyleExploration();
    setFetchedImages([]);
    setSelectedImageUrls(new Set());

    try {
      const gallery = await requestProductGallery(trimmedUrl);
      const images = gallery.images;
      if (images.length === 0) {
        setFetchError("该商品链接没有返回可用的展示图，请检查链接或换一个参考商品。");
        setStage("input");
        return;
      }
      setResolvedItemId(gallery.itemId);
      setFetchedImages(images);
      setFetchNotice(gallery.message);
      setGalleryComplete(gallery.complete);
      // 默认全选，用户可取消不需要的图片。
      setSelectedImageUrls(new Set(images));
      setStage("select");
      void analyzeSellingPoints(images, gallery.itemId, trimmedUrl);
    } catch (error) {
      setFetchError(error instanceof Error ? error.message : "抓取展示图失败，请稍后重试。");
      setStage("input");
    }
  }

  function toggleImage(url: string) {
    setSelectedImageUrls((current) => {
      const next = new Set(current);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }

  const selectedCount = selectedImageUrls.size;
  const selectedImages = fetchedImages.filter((url) => selectedImageUrls.has(url));
  const showGallerySection = stage === "fetching" || stage === "select" || stage === "planning" || Boolean(designPlan);

  async function requestSellingPointAnalysis(
    images: string[],
    analysisItemId: string,
    productUrl: string,
  ) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 195_000);
    let response: Response;
    try {
      response = await fetch("/api/workflow/selling-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productUrl,
          itemId: analysisItemId,
          images: images.slice(0, MAX_SELLING_POINT_IMAGES),
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new Error("AI 卖点分析超时，请点击重新分析。");
      }
      throw new Error("无法连接到 AI 卖点分析服务，请稍后重试。");
    } finally {
      window.clearTimeout(timeoutId);
    }

    let payload: SellingPointAnalysisResponse;
    try {
      payload = (await response.json()) as SellingPointAnalysisResponse;
    } catch {
      throw new Error("AI 卖点分析返回内容异常，请重新分析。");
    }
    if (!response.ok || !payload.success || !payload.data) {
      throw new Error(payload.error?.message || "AI 卖点分析失败，请稍后重试。");
    }
    return payload.data;
  }

  async function analyzeSellingPoints(
    images: string[],
    analysisItemId = resolvedItemId || itemId,
    productUrl = trimmedUrl,
  ) {
    if (images.length === 0) return;
    const requestId = ++sellingPointRequestIdRef.current;
    setIsAnalyzingSellingPoints(true);
    setSellingPointError("");
    setSellingPointCopyState(null);
    try {
      const analysis = await requestSellingPointAnalysis(images, analysisItemId, productUrl);
      if (requestId !== sellingPointRequestIdRef.current) return;
      setSellingPointAnalysis(analysis);
    } catch (error) {
      if (requestId !== sellingPointRequestIdRef.current) return;
      setSellingPointError(error instanceof Error ? error.message : "AI 卖点分析失败，请稍后重试。");
    } finally {
      if (requestId === sellingPointRequestIdRef.current) setIsAnalyzingSellingPoints(false);
    }
  }

  async function copySellingPointText(key: string, text: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("copy failed");
      }
      setSellingPointCopyState({ key, status: "copied" });
    } catch {
      setSellingPointCopyState({ key, status: "error" });
    }
    window.setTimeout(() => {
      setSellingPointCopyState((current) => current?.key === key ? null : current);
    }, 1_800);
  }

  async function handleDownloadGallery() {
    if (fetchedImages.length === 0 || isDownloadingGallery) return;
    setIsDownloadingGallery(true);
    setGalleryDownloadError("");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 120_000);

    try {
      const response = await fetch("/api/workflow/product-gallery/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId: resolvedItemId || itemId,
          images: fetchedImages,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as {
          error?: { message?: string };
        } | null;
        throw new Error(payload?.error?.message || "图片打包失败，请重新尝试。");
      }

      const archive = await response.blob();
      if (archive.size === 0) throw new Error("下载文件为空，请重新尝试。");
      const disposition = response.headers.get("content-disposition") ?? "";
      const responseFilename = disposition.match(/filename="?([^";]+)"?/i)?.[1];
      const filename =
        responseFilename ||
        `MercadoLibre-${resolvedItemId || itemId || "product"}-${fetchedImages.length}-images.zip`;
      const archiveUrl = URL.createObjectURL(archive);
      const anchor = document.createElement("a");
      anchor.href = archiveUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(archiveUrl), 1_000);
    } catch (error) {
      setGalleryDownloadError(
        error instanceof DOMException && error.name === "AbortError"
          ? "图片打包超时，请重新尝试。"
          : error instanceof Error
            ? error.message
            : "图片打包失败，请重新尝试。",
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsDownloadingGallery(false);
    }
  }

  async function requestImageDesignPlan(images: string[]) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 390_000);
    let response: Response;
    try {
      response = await fetch("/api/workflow/image-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productUrl: trimmedUrl,
          itemId: resolvedItemId || itemId,
          images,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new Error("AI 分析超时，请稍后重试。");
      }
      throw new Error("无法连接到 AI 分析服务，请刷新页面后重试。");
    } finally {
      window.clearTimeout(timeoutId);
    }

    let payload: ImageDesignPlanResponse;
    try {
      payload = (await response.json()) as ImageDesignPlanResponse;
    } catch {
      throw new Error("AI 分析返回内容异常，请稍后重试。");
    }
    if (!response.ok || !payload.success || !payload.data) {
      throw new Error(payload.error?.message || "AI 分析失败，请稍后重试。");
    }
    return payload.data;
  }

  async function handleConfirmSelection() {
    if (selectedImages.length === 0 || stage === "planning") return;
    setStage("planning");
    setPlanError("");
    setDesignPlan(null);
    setExpandedAnalysisIndex(null);
    setExpandedPlanNumber(null);
    setActivePlanModule("main");
    setSelectedPlanNumbers(new Set());
    resetStyleExploration();
    try {
      const plan = await requestImageDesignPlan(selectedImages);
      setDesignPlan(plan);
      setEditingPlanNumber(null);
      setSelectedPlanNumbers(new Set());
      resetStyleExploration();
      setStage("select");
    } catch (error) {
      setPlanError(error instanceof Error ? error.message : "AI 分析失败，请稍后重试。");
      setStage("select");
    }
  }

  function updateMainImagePlan(planNumber: number, patch: Partial<MainImagePlan>) {
    resetStyleExploration();
    setDesignPlan((current) => {
      if (!current) return current;
      return {
        ...current,
        plans: current.plans.map((plan) => (
          plan.number === planNumber ? { ...plan, ...patch } : plan
        )),
      };
    });
  }

  function startEditingPlan(planNumber: number) {
    setConfirmedDesignPlan(false);
    setEditingPlanNumber(planNumber);
    setExpandedPlanNumber(planNumber);
  }

  function toggleMainImagePlan(planNumber: number) {
    resetStyleExploration();
    setSelectedPlanNumbers((current) => {
      if (current.has(planNumber)) return new Set();
      return new Set([planNumber]);
    });
  }

  const selectedPlanCount = selectedPlanNumbers.size;
  const selectedStyleImage = generatedStyleImages.find((image) => image.id === selectedStyleImageId) ?? null;
  const visibleDesignPlans = designPlan?.plans.filter((plan) => (
    activePlanModule === "main" ? plan.number === 1 : plan.number !== 1
  )) ?? [];
  const supplementaryPlanTotal = designPlan?.plans.filter((plan) => plan.number !== 1).length ?? 0;
  const generatedSetCompleted = (
    selectedStyleImage?.assetType === "supplementary" ? 1 : 0
  ) + generatedSetImages.length;
  const generatedSetRemaining = Math.max(0, supplementaryPlanTotal - generatedSetCompleted);

  function switchPlanModule(nextModule: DesignAssetType) {
    if (nextModule === activePlanModule) return;
    setActivePlanModule(nextModule);
    setEditingPlanNumber(null);
    setExpandedPlanNumber(null);
    setSelectedPlanNumbers(new Set());
    resetStyleExploration();
  }

  function resetStyleExploration() {
    setConfirmedDesignPlan(false);
    setGeneratedStyleImages([]);
    setStyleGenerationError("");
    setStyleGenerationProgress({ completed: 0, total: 0 });
    setSelectedStyleImageId(null);
    setIsGeneratingSet(false);
    setSetGenerationProgress({ completed: 0, total: 0 });
    setGeneratedSetImages([]);
    setSetGenerationError("");
    setPreviewStyleUrl(null);
  }

  function selectStyleImage(imageId: string | null) {
    setSelectedStyleImageId(imageId);
    setGeneratedSetImages([]);
    setSetGenerationProgress({ completed: 0, total: 0 });
    setSetGenerationError("");
  }

  function downloadStyleImage(url: string, styleName: string, assetType: DesignAssetType) {
    const link = document.createElement("a");
    link.href = url;
    link.download = `${assetType === "main" ? "白底主图" : "产品附图"}-${styleName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function buildProductContext() {
    if (!designPlan) return "";
    return [
      designPlan.summary,
      ...designPlan.imageAnalyses.map((analysis) => [
        `参考图 ${analysis.imageIndex} 作用：${analysis.role}`,
        `可见产品特征：${analysis.visibleElements}`,
        `已识别卖点：${analysis.sellingPoints.join("、")}`,
        `设计建议：${analysis.designUse}`,
      ].join("\n")),
    ].join("\n\n");
  }

  async function handleGenerateStyleImages() {
    if (!designPlan || selectedPlanCount === 0 || isGeneratingStyles) return;

    const selectedPlans = designPlan.plans.filter((plan) => selectedPlanNumbers.has(plan.number));
    const assetType = designAssetTypeForPlans(selectedPlans);
    const assetLabel = assetType === "main" ? "白底主图" : "产品附图";
    const uploadedReferences = productImages.map((image, index) => ({
      name: `用户产品图${index + 1}-${image.name}`,
      dataUrl: image.dataUrl,
    }));
    const galleryReferences = selectedImages.map((url, index) => ({
      name: `商品展示图${index + 1}`,
      dataUrl: url,
    }));
    const referenceImages = [...uploadedReferences, ...galleryReferences].slice(0, 10);

    if (referenceImages.length === 0) {
      setStyleGenerationError("缺少可用的产品参考图，请返回上方至少选择一张商品图。");
      return;
    }

    setIsGeneratingStyles(true);
    setConfirmedDesignPlan(false);
    setGeneratedStyleImages([]);
    setSelectedStyleImageId(null);
    setPreviewStyleUrl(null);
    setStyleGenerationError("");
    const productContext = buildProductContext();
    const styleDirections = resolveMainImageStyleDirections(
      selectedPlans,
      productContext,
      STYLE_EXPLORATION_COUNT,
      assetType,
    );
    setStyleGenerationProgress({ completed: 0, total: styleDirections.length });

    const jobs = styleDirections.map(async (style, index): Promise<GeneratedStyleImage> => {
      const prompt = buildMainImageStylePrompt(
        selectedPlans,
        style,
        index,
        styleDirections.length,
        productContext,
        assetType,
      );

      try {
        const generated = await requestWorkflowImage(prompt, referenceImages, style.name);
        return {
          id: `workflow-style-${Date.now()}-${style.key}`,
          url: generated.url,
          assetType,
          styleKey: style.key,
          styleName: style.name,
          styleSummary: style.summary,
          styleTone: style.tone,
          prompt,
          model: generated.model,
        };
      } finally {
        setStyleGenerationProgress((current) => ({
          ...current,
          completed: current.completed + 1,
        }));
      }
    });

    try {
      const settled = await Promise.allSettled(jobs);
      const successful = settled
        .filter((result): result is PromiseFulfilledResult<GeneratedStyleImage> => result.status === "fulfilled")
        .map((result) => result.value);
      const failures = settled.filter((result) => result.status === "rejected");

      setGeneratedStyleImages(successful);
      setConfirmedDesignPlan(successful.length > 0);

      if (successful.length === 0) {
        const firstFailure = failures[0];
        setStyleGenerationError(
          firstFailure?.status === "rejected" && firstFailure.reason instanceof Error
            ? firstFailure.reason.message
            : `三种${assetLabel}全部生成失败，请检查图片模型配置后重试。`,
        );
        return;
      }

      if (failures.length > 0) {
        setStyleGenerationError(`已自动补生成，当前完成 ${successful.length}/${STYLE_EXPLORATION_COUNT} 张，仍有 ${failures.length} 张失败，可再次补生成。`);
      }

      const recordResponse = await fetch("/api/creative-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          records: successful.map((image, index) => ({
            id: image.id,
            title: `${image.assetType === "main" ? "白底主图" : "产品附图"} · ${image.styleName}`,
            category: image.assetType === "main" ? "主图" : "详情页",
            source: image.url,
            prompt: image.prompt,
            status: "completed",
            createdAt: Date.now() + index,
            mode: "工作流",
            model: image.model,
            ratio: "1:1",
            quality: "2K",
          })),
        }),
      });
      if (!recordResponse.ok) {
        setStyleGenerationError((current) => (
          current
            ? `${current} 图片已生成，但作品记录保存失败。`
            : "图片已生成，但作品记录保存失败。"
        ));
      }
    } catch (error) {
      setStyleGenerationError(error instanceof Error ? error.message : `生成三种${assetLabel}时发生错误。`);
    } finally {
      setIsGeneratingStyles(false);
    }
  }

  async function handleGenerateImageSet() {
    if (!designPlan || !selectedStyleImage || selectedStyleImage.assetType !== "supplementary" || isGeneratingSet) return;

    const selectedPlanNumber = [...selectedPlanNumbers][0];
    const completedPlanNumbers = new Set(generatedSetImages.map((image) => image.planNumber));
    const remainingPlans = designPlan.plans.filter((plan) => (
      plan.number !== 1
      && plan.number !== selectedPlanNumber
      && !completedPlanNumbers.has(plan.number)
    ));

    if (remainingPlans.length === 0) return;

    const uploadedReferences: WorkflowReferenceImage[] = productImages.map((image, index) => ({
      name: `产品事实图${index + 1}-${image.name}`,
      dataUrl: image.dataUrl,
    }));
    const galleryReferences: WorkflowReferenceImage[] = selectedImages.map((url, index) => ({
      name: `商品事实图${index + 1}`,
      dataUrl: url,
    }));
    const productReferences = [...uploadedReferences, ...galleryReferences].slice(0, 9);
    if (productReferences.length === 0) {
      setSetGenerationError("缺少产品事实图，无法继续生成套图。");
      return;
    }

    const referenceImages: WorkflowReferenceImage[] = [
      {
        name: "用户已确认的附图风格基准图（统一字体、配色、图标、光影与修图质感）",
        dataUrl: selectedStyleImage.url,
      },
      ...productReferences,
    ];
    const productContext = buildProductContext();
    const results: PromiseSettledResult<GeneratedSetImage>[] = new Array(remainingPlans.length);
    let nextPlanIndex = 0;

    setIsGeneratingSet(true);
    setSetGenerationError("");
    setSetGenerationProgress({ completed: 0, total: remainingPlans.length });

    const workers = Array.from(
      { length: Math.min(3, remainingPlans.length) },
      async () => {
        while (nextPlanIndex < remainingPlans.length) {
          const currentIndex = nextPlanIndex;
          nextPlanIndex += 1;
          const plan = remainingPlans[currentIndex];
          const prompt = buildSupplementarySetPrompt(
            plan,
            {
              name: selectedStyleImage.styleName,
              summary: selectedStyleImage.styleSummary,
              tone: selectedStyleImage.styleTone,
            },
            currentIndex,
            remainingPlans.length,
            productContext,
          );

          try {
            const generated = await requestWorkflowImage(prompt, referenceImages, `附图 ${plan.number}`);
            results[currentIndex] = {
              status: "fulfilled",
              value: {
                id: `workflow-set-${Date.now()}-${plan.number}`,
                url: generated.url,
                planNumber: plan.number,
                planTitle: plan.title,
                prompt,
                model: generated.model,
              },
            };
          } catch (reason) {
            results[currentIndex] = { status: "rejected", reason };
          } finally {
            setSetGenerationProgress((current) => ({
              ...current,
              completed: current.completed + 1,
            }));
          }
        }
      },
    );

    try {
      await Promise.all(workers);
      const successful = results
        .filter((result): result is PromiseFulfilledResult<GeneratedSetImage> => result?.status === "fulfilled")
        .map((result) => result.value)
        .sort((left, right) => left.planNumber - right.planNumber);
      const failures = results.filter((result) => result?.status === "rejected");

      setGeneratedSetImages((current) => (
        [...current, ...successful].sort((left, right) => left.planNumber - right.planNumber)
      ));

      if (successful.length > 0) {
        const recordResponse = await fetch("/api/creative-records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            records: successful.map((image, index) => ({
              id: image.id,
              title: `套图附图 ${image.planNumber} · ${image.planTitle}`,
              category: "详情页",
              source: image.url,
              prompt: image.prompt,
              status: "completed",
              createdAt: Date.now() + index,
              mode: "工作流套图",
              model: image.model,
              ratio: "1:1",
              quality: "2K",
            })),
          }),
        });
        if (!recordResponse.ok) {
          setSetGenerationError("套图已生成，但部分作品记录保存失败。");
        }
      }

      if (failures.length > 0) {
        const firstFailure = failures[0];
        const reason = firstFailure?.status === "rejected" && firstFailure.reason instanceof Error
          ? firstFailure.reason.message
          : "";
        setSetGenerationError(
          `${successful.length} 张生成成功，${failures.length} 张生成失败${reason ? `：${reason}` : "，可点击按钮补生成"}`,
        );
      }
    } finally {
      setIsGeneratingSet(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8 md:py-12">
      {/* 顶栏:返回 + 标题 */}
      <div className="mb-8 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06]`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">返回</span>
        </button>
        <span className={`h-5 w-px border-l ${darkMode ? "border-white/10" : "border-black/10"}`} />
        <span className="flex items-center gap-2 text-sm font-bold">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#c7f64a] text-[#18181b]">
            <Sparkles className="h-4 w-4" />
          </span>
          工作流
        </span>
      </div>

      {/* 标题区 */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold md:text-3xl">
          商品<span className="qyh-gradient-text">工作流</span>
        </h1>
        <p className={`mt-2 text-sm leading-6 ${theme.subtle}`}>
          {stage === "select"
            ? "已抓取商品链接中的展示图，勾选要保留的图片。"
            : "上传产品图片,并填写一个美客多商品链接,作为工作流的事实来源。"}
        </p>
      </div>

      <div className="space-y-6">
          {/* 错误反馈 */}
          {fetchError ? (
            <div className="rounded-[12px] border border-amber-400/40 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              {fetchError}
            </div>
          ) : null}

          {/* 步骤 1:产品图上传 */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">1</span>
                产品图片
                <span className={`ml-2 text-xs font-normal ${theme.subtle}`}>可选</span>
              </h2>
              <span className={`text-xs ${theme.subtle}`}>{productImages.length}/20 张</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                void handleUpload(event.target.files);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            />
            {productImages.length === 0 ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCompressing}
                className={`flex w-full flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed p-8 transition disabled:opacity-60 ${theme.dashed}`}
              >
                <UploadCloud className={`h-8 w-8 ${theme.subtle}`} />
                <span className={`text-sm font-medium ${theme.text}`}>
                  {isCompressing ? "正在处理图片..." : "点击上传产品图"}
                </span>
                <span className={`text-xs ${theme.subtle}`}>支持多张,建议上传正面、背面、细节图</span>
              </button>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {productImages.map((image) => (
                  <div
                    key={image.id}
                    className={`group relative aspect-square overflow-hidden rounded-[10px] border ${darkMode ? "border-white/12" : "border-black/10"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.dataUrl} alt={image.name} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(image.id)}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100"
                      aria-label="删除"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {productImages.length < 20 ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isCompressing}
                    className={`flex aspect-square items-center justify-center rounded-[10px] border-2 border-dashed transition disabled:opacity-60 ${theme.dashed}`}
                    aria-label="继续上传"
                  >
                    <UploadCloud className={`h-5 w-5 ${theme.subtle}`} />
                  </button>
                ) : null}
              </div>
            )}
          </section>

          {/* 步骤 2:美客多链接 */}
          <section>
            <h2 className="mb-2 text-sm font-semibold">
              <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">2</span>
              美客多商品链接
            </h2>
            <div className="relative">
              <Link2 className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${theme.subtle}`} />
              <input
                type="url"
                inputMode="url"
                value={mercadoUrl}
                onChange={(event) => setMercadoUrl(event.target.value)}
                placeholder="https://articulo.mercadolibre.com.mx/MLM-..."
                className={`w-full rounded-[12px] border py-3 pl-10 pr-3 text-sm outline-none transition ${theme.input}`}
              />
            </div>
            {trimmedUrl ? (
              isValidUrl ? (
                <p className="mt-2 flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  链接有效
                  {itemId ? <span className={theme.subtle}>· 商品编号 {itemId}</span> : null}
                  <a
                    href={trimmedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`ml-auto inline-flex items-center gap-1 ${theme.subtle} hover:underline`}
                  >
                    打开 <ExternalLink className="h-3 w-3" />
                  </a>
                </p>
              ) : (
                <p className="mt-2 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                  请输入有效的美客多商品链接(含 MLM/MLB/MLA/MLC 编号)
                </p>
              )
            ) : (
              <p className={`mt-2 text-xs ${theme.subtle}`}>粘贴商品链接，将自动抓取链接内的全部展示图（一般约 10 张）。</p>
            )}
          </section>

          {/* 确认并抓取 */}
          <button
            type="button"
            onClick={() => void handleConfirmAndFetch()}
            disabled={!canSubmit || stage === "fetching"}
            className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-sm font-semibold transition disabled:opacity-40 ${theme.primary}`}
          >
            {stage === "fetching" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {stage === "select" || stage === "planning" ? "重新抓取全部展示图" : stage === "fetching" ? "正在抓取展示图" : "抓取全部展示图"}
          </button>
          {!canSubmit ? (
            <p className={`text-center text-xs ${theme.subtle}`}>
              请填写有效的美客多链接后继续(产品图片为可选)
            </p>
          ) : null}
      </div>

      {/* 抓取中状态 */}
      {stage === "fetching" ? (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold">
            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">3</span>
            商品展示图
          </h2>
          <div className={`flex flex-col items-center justify-center rounded-[14px] border py-16 ${theme.card}`}>
            <LoaderCircle className="h-8 w-8 animate-spin text-[#c7f64a] dark:text-[#c7f64a]" />
            <p className={`mt-4 text-sm font-medium ${theme.text}`}>正在抓取全部商品展示图...</p>
            <p className={`mt-1 text-xs ${theme.subtle}`}>商品编号 {resolvedItemId}</p>
          </div>
        </section>
      ) : null}

      {/* 流程 3:抓取到的图片 */}
      {showGallerySection && stage !== "fetching" ? (
        <section className="mt-8 space-y-5">
          <h2 className="text-sm font-semibold">
            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#c7f64a] text-[11px] font-bold text-[#18181b]">3</span>
            商品展示图
          </h2>
          {/* 操作栏 */}
          <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${darkMode ? "border-white/10" : "border-black/10"}`}>
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#c7f64a] text-[#18181b]">
                <Images className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className={`text-sm font-bold ${theme.text}`}>抓取到的图片已展开显示</p>
                <p className={`mt-0.5 text-xs ${theme.subtle}`}>
                  <span className="font-semibold">{selectedCount}</span>
                  <span> / {fetchedImages.length} 张已选</span>
                  {resolvedItemId ? <span> · {resolvedItemId}</span> : null}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleDownloadGallery()}
                disabled={isDownloadingGallery || fetchedImages.length === 0}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 font-semibold transition disabled:cursor-wait disabled:opacity-55 ${
                  darkMode
                    ? "border-white/14 bg-white/[.06] text-white hover:bg-white/[.1]"
                    : "border-black/10 bg-white text-[#252936] shadow-sm hover:bg-[#f5f7fb]"
                }`}
              >
                {isDownloadingGallery ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloadingGallery ? "正在打包" : `全部下载 ${fetchedImages.length} 张`}
              </button>
              <button
                type="button"
                onClick={() => setSelectedImageUrls(new Set(fetchedImages))}
                className={`rounded-md px-2.5 py-1.5 font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
              >
                全选
              </button>
              <button
                type="button"
                onClick={() => setSelectedImageUrls(new Set())}
                disabled={stage === "planning"}
                className={`rounded-md px-2.5 py-1.5 font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
              >
                清空
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage("input");
                  setFetchedImages([]);
                  setSelectedImageUrls(new Set());
                  setFetchNotice("");
                  setGalleryDownloadError("");
                  sellingPointRequestIdRef.current += 1;
                  setSellingPointAnalysis(null);
                  setSellingPointError("");
                  setIsAnalyzingSellingPoints(false);
                  setPlanError("");
                  setDesignPlan(null);
                  setEditingPlanNumber(null);
                  setExpandedAnalysisIndex(null);
                  setExpandedPlanNumber(null);
                  setConfirmedDesignPlan(false);
                }}
                disabled={stage === "planning"}
                className={`rounded-md px-2.5 py-1.5 font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
              >
                重新填写
              </button>
            </div>
          </div>
          {fetchNotice ? (
            <div
              className={`rounded-[10px] border px-3 py-2 text-xs ${
                galleryComplete
                  ? "border-emerald-500/20 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }`}
            >
              {fetchNotice}
            </div>
          ) : null}
          {galleryDownloadError ? (
            <div className="rounded-[10px] border border-rose-500/20 bg-rose-500/8 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {galleryDownloadError}
            </div>
          ) : null}

          {isAnalyzingSellingPoints || sellingPointAnalysis || sellingPointError ? (
            <section
              aria-live="polite"
              className={`rounded-[14px] border p-4 sm:p-5 ${
                darkMode
                  ? "border-[#c7f64a]/20 bg-[#c7f64a]/[.045]"
                  : "border-[#9fbd38]/25 bg-[#f8fbea]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#c7f64a] text-[#18181b]">
                    {isAnalyzingSellingPoints ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className={`text-sm font-bold ${theme.text}`}>AI 商品卖点简介</h3>
                    <p className={`mt-1 text-xs leading-5 ${theme.subtle}`}>
                      {isAnalyzingSellingPoints
                        ? `正在综合分析前 ${Math.min(fetchedImages.length, MAX_SELLING_POINT_IMAGES)} 张抓取图片…`
                        : sellingPointAnalysis
                          ? `${sellingPointAnalysis.source} 已分析 ${sellingPointAnalysis.analyzedImageCount} 张商品图`
                          : "卖点分析未完成，不影响继续筛选和生成方案。"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {sellingPointAnalysis ? (
                    <button
                      type="button"
                      onClick={() => void copySellingPointText(
                        "all",
                        [
                          sellingPointAnalysis.summary,
                          ...sellingPointAnalysis.sellingPoints.map((point, index) => (
                            `${index + 1}. ${point.title}：${point.description}`
                          )),
                          sellingPointAnalysis.caveat,
                        ].join("\n"),
                      )}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition ${
                        darkMode
                          ? "border-white/14 bg-white/[.05] text-white hover:bg-white/[.1]"
                          : "border-black/10 bg-white text-[#31343d] hover:bg-[#f3f5ea]"
                      }`}
                    >
                      {sellingPointCopyState?.key === "all" && sellingPointCopyState.status === "copied" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {sellingPointCopyState?.key === "all"
                        ? sellingPointCopyState.status === "copied" ? "已复制全部" : "复制失败"
                        : "复制全部卖点"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void analyzeSellingPoints(selectedImages)}
                    disabled={isAnalyzingSellingPoints || selectedCount === 0}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-50 ${
                      darkMode
                        ? "border-white/14 bg-white/[.05] text-white hover:bg-white/[.1]"
                        : "border-black/10 bg-white text-[#31343d] hover:bg-[#f3f5ea]"
                    }`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzingSellingPoints ? "animate-spin" : ""}`} />
                    按已选图片重新分析
                  </button>
                </div>
              </div>

              {sellingPointAnalysis && !isAnalyzingSellingPoints ? (
                <div className="mt-4">
                  <p className={`max-w-[72ch] text-sm font-medium leading-6 ${theme.text}`}>
                    {sellingPointAnalysis.summary}
                  </p>
                  <ul className={`mt-4 divide-y border-y ${darkMode ? "divide-white/10 border-white/10" : "divide-[#dce4bf] border-[#dce4bf]"}`}>
                    {sellingPointAnalysis.sellingPoints.map((point) => (
                      <li
                        key={`${point.title}-${point.evidenceImageIndexes.join("-")}`}
                        className="py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className={`text-sm font-bold ${theme.text}`}>{point.title}</span>
                            <p className={`mt-1 text-xs leading-5 ${theme.subtle}`}>{point.description}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className={`text-[11px] ${theme.subtle}`}>
                              图 {point.evidenceImageIndexes.join("、")}
                            </span>
                            <button
                              type="button"
                              onClick={() => void copySellingPointText(
                                `${point.title}-${point.evidenceImageIndexes.join("-")}`,
                                `${point.title}：${point.description}\n参考图片：图 ${point.evidenceImageIndexes.join("、")}`,
                              )}
                              aria-label={`复制卖点：${point.title}`}
                              className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition hover:bg-black/[.05] dark:hover:bg-white/[.08] ${theme.subtle}`}
                            >
                              {sellingPointCopyState?.key === `${point.title}-${point.evidenceImageIndexes.join("-")}` && sellingPointCopyState.status === "copied" ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {sellingPointCopyState?.key === `${point.title}-${point.evidenceImageIndexes.join("-")}`
                                ? sellingPointCopyState.status === "copied" ? "已复制" : "失败"
                                : "复制"}
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className={`mt-3 text-[11px] leading-5 ${theme.subtle}`}>{sellingPointAnalysis.caveat}</p>
                </div>
              ) : null}

              {sellingPointError && !isAnalyzingSellingPoints ? (
                <p className="mt-4 text-sm leading-6 text-amber-700 dark:text-amber-300">{sellingPointError}</p>
              ) : null}
            </section>
          ) : null}

          {/* 图片筛选网格 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {fetchedImages.map((url, index) => {
              const selected = selectedImageUrls.has(url);
              return (
                <div
                  key={url}
                  className={`group overflow-hidden rounded-[10px] border bg-white transition ${darkMode ? "border-white/12 bg-white/[.04]" : "border-black/10 bg-white"} ${selected ? theme.selectedRing : "opacity-70 hover:opacity-100"}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (stage !== "planning") toggleImage(url);
                    }}
                    className="relative block aspect-square w-full overflow-hidden bg-white"
                    aria-pressed={selected}
                    aria-label={`展示图 ${index + 1}${selected ? "(已选)" : ""}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`展示图 ${index + 1}`} className="h-full w-full object-contain" loading="lazy" />
                    <span
                      className={`absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
                        selected
                          ? "border-[#c7f64a] bg-[#c7f64a] text-[#18181b] dark:border-[#c7f64a] dark:bg-[#c7f64a] dark:text-black"
                          : "border-white/70 bg-black/30 text-transparent group-hover:border-white"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  </button>
                  <div className={`flex h-9 items-center justify-between border-t px-2 ${darkMode ? "border-white/10 bg-black/20" : "border-black/8 bg-[#f7f8fb]"}`}>
                    <span className={`text-xs font-semibold ${darkMode ? "text-white/70" : "text-[#5f6673]"}`}>图 {index + 1}</span>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      打开 <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 确认筛选 */}
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={() => void handleConfirmSelection()}
            className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-sm font-semibold transition disabled:opacity-40 ${theme.primary}`}
          >
            {stage === "planning" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {stage === "planning" ? "AI 正在生成 10 张设计方案" : `确认筛选并生成方案(${selectedCount} 张)`}
          </button>
          {selectedCount === 0 ? (
            <p className={`text-center text-xs ${theme.subtle}`}>请至少选择一张展示图</p>
          ) : null}
          {planError ? (
            <div className="rounded-[12px] border border-amber-400/40 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              {planError}
            </div>
          ) : null}
          {designPlan ? (
            <div className="space-y-6 border-t pt-6 dark:border-white/10">
              <section className={`rounded-[12px] border p-4 ${theme.card}`}>
                <p className={`text-xs font-semibold ${theme.subtle}`}>{designPlan.source} · 深度分析与设计规划</p>
                <h3 className={`mt-2 text-lg font-bold ${theme.text}`}>电商主图设计策略</h3>
                <p className={`mt-2 text-sm leading-6 ${theme.subtle}`}>{designPlan.summary}</p>
              </section>

              <section>
                <h3 className={`text-sm font-bold ${theme.text}`}>每张产品展示图的卖点分析</h3>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {designPlan.imageAnalyses.map((analysis) => {
                    const isExpanded = expandedAnalysisIndex === analysis.imageIndex;
                    const detailId = `selling-point-detail-${analysis.imageIndex}`;
                    return (
                      <article key={`${analysis.imageIndex}-${analysis.role}`} className={`rounded-[12px] border p-4 ${theme.card}`}>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <h4 className={`min-w-0 text-sm font-bold [overflow-wrap:anywhere] ${theme.text}`}>图 {analysis.imageIndex} · {analysis.role}</h4>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className={`rounded-md px-2 py-1 text-[11px] ${darkMode ? "bg-white/8 text-white/60" : "bg-black/[.04] text-[#6e7180]"}`}>卖点 {analysis.sellingPoints.length}</span>
                            <button
                              type="button"
                              onClick={() => setExpandedAnalysisIndex(isExpanded ? null : analysis.imageIndex)}
                              aria-expanded={isExpanded}
                              aria-controls={detailId}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
                            >
                              {isExpanded ? "收起详情" : "查看详情"}
                              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                            </button>
                          </div>
                        </div>
                        {isExpanded ? (
                          <div id={detailId}>
                            <p className={`mt-3 text-xs leading-5 [overflow-wrap:anywhere] ${theme.subtle}`}>{analysis.visibleElements}</p>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {analysis.sellingPoints.map((point) => (
                                <span key={point} className="rounded-md bg-[#c7f64a]/10 px-2 py-1 text-[11px] font-semibold text-[#575a62] dark:text-[#e2f6aa]">{point}</span>
                              ))}
                            </div>
                            <p className={`mt-3 text-xs leading-5 [overflow-wrap:anywhere] ${theme.subtle}`}>设计用途：{analysis.designUse}</p>
                            <p className="mt-2 text-xs leading-5 text-amber-700 [overflow-wrap:anywhere] dark:text-amber-300">注意：{analysis.cautions}</p>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              </section>

              <section>
                <div>
                  <h3 className={`text-sm font-bold ${theme.text}`}>主图与附图设计方案</h3>
                  <p className={`mt-1 text-xs ${theme.subtle}`}>主图固定为白底商品图，附图用于产品介绍、场景和卖点展示，两类图片使用独立生成规则。</p>
                </div>

                <div className={`mt-4 grid gap-2 rounded-[12px] border p-1.5 sm:grid-cols-2 ${darkMode ? "border-white/10 bg-black/15" : "border-black/8 bg-black/[.025]"}`}>
                  <button
                    type="button"
                    onClick={() => switchPlanModule("main")}
                    aria-pressed={activePlanModule === "main"}
                    className={`flex min-h-16 items-center gap-3 rounded-[9px] px-4 text-left transition ${
                      activePlanModule === "main"
                        ? darkMode
                          ? "bg-white/10 text-white shadow-sm"
                          : "bg-white text-[#1d1d1f] shadow-sm"
                        : theme.subtle
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
                      activePlanModule === "main" ? "bg-[#c7f64a]/15 text-[#c7f64a]" : darkMode ? "bg-white/6" : "bg-black/[.045]"
                    }`}>
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">主图</span>
                      <span className={`mt-0.5 block text-[11px] leading-4 ${activePlanModule === "main" ? theme.subtle : ""}`}>纯白背景 · 产品与使用动作排版</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchPlanModule("supplementary")}
                    aria-pressed={activePlanModule === "supplementary"}
                    className={`flex min-h-16 items-center gap-3 rounded-[9px] px-4 text-left transition ${
                      activePlanModule === "supplementary"
                        ? darkMode
                          ? "bg-white/10 text-white shadow-sm"
                          : "bg-white text-[#1d1d1f] shadow-sm"
                        : theme.subtle
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
                      activePlanModule === "supplementary" ? "bg-[#c7f64a]/15 text-[#c7f64a]" : darkMode ? "bg-white/6" : "bg-black/[.045]"
                    }`}>
                      <Images className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">附图</span>
                      <span className={`mt-0.5 block text-[11px] leading-4 ${activePlanModule === "supplementary" ? theme.subtle : ""}`}>产品介绍 · 场景、文案与卖点模块</span>
                    </span>
                  </button>
                </div>

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className={`text-sm font-bold ${theme.text}`}>
                      {activePlanModule === "main" ? "主图方案（白底图）" : "附图方案（产品介绍展示图）"}
                    </h4>
                    <p className={`mt-1 text-xs ${theme.subtle}`}>
                      {activePlanModule === "main"
                        ? "背景始终保持纯白，通过产品、配件和抠像使用动作形成专业层次。"
                        : "允许品牌色与真实场景，请选择一个卖点方向生成三种不同设计风格。"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-semibold ${theme.subtle}`}>已选 {selectedPlanCount} / {MAX_SELECTED_DESIGN_PLANS}</span>
                    <button
                      type="button"
                      onClick={() => {
                        resetStyleExploration();
                        setSelectedPlanNumbers(new Set());
                      }}
                      className={`h-8 rounded-md px-2.5 text-xs font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
                    >
                      清空
                    </button>
                    {confirmedDesignPlan ? (
                      <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                        已确认当前方案
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="mt-3 space-y-3">
                  {visibleDesignPlans.map((plan) => {
                    const isEditing = editingPlanNumber === plan.number;
                    const isExpanded = expandedPlanNumber === plan.number;
                    const isSelected = selectedPlanNumbers.has(plan.number);
                    const detailId = `main-image-plan-detail-${plan.number}`;
                    const fieldClass = `w-full rounded-md border px-2.5 py-2 text-xs leading-5 outline-none transition ${theme.input}`;
                    const textareaFieldClass = `min-h-20 w-full resize-y rounded-md border px-2.5 py-2 text-xs leading-5 outline-none transition ${theme.input}`;
                    return (
                      <article
                        key={plan.number}
                        className={`rounded-[12px] border p-4 transition ${
                          isSelected
                            ? "border-[#c7f64a]/70 bg-[#c7f64a]/[.065] shadow-[0_0_0_1px_rgba(199,246,74,.12)]"
                            : theme.card
                        }`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex min-w-0 flex-1 gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#c7f64a] text-sm font-bold text-[#18181b]">{plan.number}</span>
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <div className="grid gap-2">
                                  <input
                                    className={fieldClass}
                                    value={plan.title}
                                    onChange={(event) => updateMainImagePlan(plan.number, { title: event.target.value })}
                                    aria-label={`图 ${plan.number} 标题`}
                                  />
                                  <textarea
                                    className={textareaFieldClass}
                                    value={plan.goal}
                                    onChange={(event) => updateMainImagePlan(plan.number, { goal: event.target.value })}
                                    aria-label={`图 ${plan.number} 目标`}
                                  />
                                </div>
                              ) : (
                                <>
                                  <h4 className={`text-sm font-bold [overflow-wrap:anywhere] ${theme.text}`}>{plan.title}</h4>
                                  <p className={`mt-1 line-clamp-1 text-xs leading-5 [overflow-wrap:anywhere] ${theme.subtle}`}>{plan.goal}</p>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {!isEditing ? (
                              <button
                                type="button"
                                onClick={() => setExpandedPlanNumber(isExpanded ? null : plan.number)}
                                aria-expanded={isExpanded}
                                aria-controls={detailId}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
                              >
                                {isExpanded ? "收起详情" : "查看详情"}
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => isEditing ? setEditingPlanNumber(null) : startEditingPlan(plan.number)}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition hover:bg-black/[.045] dark:hover:bg-white/[.06] ${theme.subtle}`}
                            >
                              {isEditing ? <Save className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                              {isEditing ? "保存" : "修改"}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleMainImagePlan(plan.number)}
                              aria-pressed={isSelected}
                              aria-label={`${isSelected ? "取消选择" : "选择"}主图方案 ${plan.number}`}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition ${
                                isSelected
                                  ? "border-[#c7f64a] bg-[#c7f64a] text-[#18181b] shadow-sm"
                                  : darkMode
                                    ? "border-white/14 bg-white/[.035] text-white/72 hover:border-[#c7f64a]/70 hover:text-white"
                                    : "border-black/10 bg-white text-[#606775] hover:border-[#c7f64a]/70 hover:text-[#575a62]"
                              }`}
                            >
                              <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                isSelected ? "border-white/70 bg-white/15" : "border-current/35"
                              }`}>
                                {isSelected ? <Check className="h-3 w-3" /> : null}
                              </span>
                              {isSelected ? "已选择" : "选择"}
                            </button>
                          </div>
                        </div>
                        {isEditing ? (
                          <div id={detailId} className="mt-4 grid gap-3 md:grid-cols-2">
                            <label className={`text-xs font-semibold ${theme.text}`}>文案
                              <input
                                className={`mt-1.5 ${fieldClass}`}
                                value={plan.copy}
                                onChange={(event) => updateMainImagePlan(plan.number, { copy: event.target.value })}
                              />
                            </label>
                            <label className={`text-xs font-semibold ${theme.text}`}>视觉重点
                              <textarea
                                className={`mt-1.5 ${textareaFieldClass}`}
                                value={plan.visualFocus}
                                onChange={(event) => updateMainImagePlan(plan.number, { visualFocus: event.target.value })}
                              />
                            </label>
                            <label className={`text-xs font-semibold ${theme.text}`}>版式
                              <textarea
                                className={`mt-1.5 ${textareaFieldClass}`}
                                value={plan.layout}
                                onChange={(event) => updateMainImagePlan(plan.number, { layout: event.target.value })}
                              />
                            </label>
                            <label className={`text-xs font-semibold ${theme.text}`}>依据
                              <textarea
                                className={`mt-1.5 ${textareaFieldClass}`}
                                value={plan.sourceEvidence}
                                onChange={(event) => updateMainImagePlan(plan.number, { sourceEvidence: event.target.value })}
                              />
                            </label>
                            <label className={`text-xs font-semibold ${theme.text} md:col-span-2`}>提示词
                              <textarea
                                className={`mt-1.5 min-h-28 ${textareaFieldClass}`}
                                value={plan.generationPrompt}
                                onChange={(event) => updateMainImagePlan(plan.number, { generationPrompt: event.target.value })}
                              />
                            </label>
                          </div>
                        ) : isExpanded ? (
                          <div id={detailId} className="mt-4 grid gap-3 text-xs leading-5 md:grid-cols-2">
                            <p className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] md:col-span-2 ${theme.subtle}`}>
                              <span className={`font-semibold ${theme.text}`}>文案：</span>{plan.copy}
                            </p>
                            <p className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${theme.subtle}`}><span className={`font-semibold ${theme.text}`}>版式：</span>{plan.layout}</p>
                            <p className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${theme.subtle}`}><span className={`font-semibold ${theme.text}`}>视觉重点：</span>{plan.visualFocus}</p>
                            <p className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${theme.subtle}`}><span className={`font-semibold ${theme.text}`}>依据：</span>{plan.sourceEvidence}</p>
                            <p className={`min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] ${theme.subtle}`}><span className={`font-semibold ${theme.text}`}>提示词：</span>{plan.generationPrompt}</p>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPlanNumber(null);
                    void handleGenerateStyleImages();
                  }}
                  disabled={selectedPlanCount === 0 || isGeneratingStyles}
                  className={`mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${theme.primary}`}
                >
                  {isGeneratingStyles ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {isGeneratingStyles
                    ? `正在并行生成 ${styleGenerationProgress.completed}/${styleGenerationProgress.total}`
                    : generatedStyleImages.length > 0
                      ? `重新生成 3 张${activePlanModule === "main" ? "白底主图" : "产品附图"}`
                      : `按已选方案生成 3 张${activePlanModule === "main" ? "白底主图" : "产品附图"}`}
                </button>
                <p className={`mt-2 text-center text-[11px] leading-5 ${theme.subtle}`}>
                  已启用 visual-design-workbench Skill：锁定产品原色，并自动强化匹配的节日或品类主题。
                </p>
                {selectedPlanCount === 0 ? (
                  <p className={`mt-2 text-center text-xs ${theme.subtle}`}>
                    请先选择一个{activePlanModule === "main" ? "白底主图" : "产品附图"}方案
                  </p>
                ) : null}
                {isGeneratingStyles ? (
                  <div className="mt-3 space-y-2">
                    <div className={`h-1.5 overflow-hidden rounded-full ${darkMode ? "bg-white/8" : "bg-black/8"}`}>
                      <div
                        className="h-full rounded-full bg-[#c7f64a] transition-all duration-300"
                        style={{
                          width: `${styleGenerationProgress.total > 0
                            ? Math.round((styleGenerationProgress.completed / styleGenerationProgress.total) * 100)
                            : 0}%`,
                        }}
                      />
                    </div>
                    <p className={`text-center text-xs ${theme.subtle}`}>
                      三个独立{activePlanModule === "main" ? "白底主图" : "产品附图"}任务正在同时生成，单个任务失败不会影响其他结果。
                    </p>
                  </div>
                ) : null}
                {styleGenerationError ? (
                  <div className="mt-3 rounded-[10px] border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-300">
                    {styleGenerationError}
                  </div>
                ) : null}

                {generatedStyleImages.length > 0 ? (
                  <section className="mt-7 border-t pt-6 dark:border-white/10">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className={`text-xs font-semibold ${theme.subtle}`}>
                          {generatedStyleImages[0]?.assetType === "main" ? "白底主图" : "产品附图"} · {generatedStyleImages[0]?.styleTone} · 已生成 {generatedStyleImages.length}/{STYLE_EXPLORATION_COUNT}
                        </p>
                        <h3 className={`mt-1 text-lg font-bold ${theme.text}`}>
                          选择你喜欢的{generatedStyleImages[0]?.assetType === "main" ? "白底主图" : "产品附图"}风格
                        </h3>
                        <p className={`mt-1 text-xs ${theme.subtle}`}>
                          {generatedStyleImages[0]?.assetType === "main"
                            ? "三张都保持纯白背景，但产品、使用动作和细节模块的排版各不相同。"
                            : "产品主体和品牌调性保持一致，场景、卖点模块与画面节奏各不相同。"}
                        </p>
                      </div>
                      {selectedStyleImage ? (
                        <button
                          type="button"
                          onClick={() => downloadStyleImage(selectedStyleImage.url, selectedStyleImage.styleName, selectedStyleImage.assetType)}
                          className={`inline-flex h-9 w-fit items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${theme.primary}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          下载已选风格
                        </button>
                      ) : (
                        <span className={`text-xs font-semibold ${theme.subtle}`}>请选择一个喜欢的风格</span>
                      )}
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {generatedStyleImages.map((image) => {
                        const isFavorite = selectedStyleImageId === image.id;
                        return (
                          <article
                            key={image.id}
                            className={`overflow-hidden rounded-[12px] border transition ${
                              isFavorite
                                ? "border-[#c7f64a] bg-[#c7f64a]/[.06] shadow-[0_0_0_1px_rgba(199,246,74,.18)]"
                                : theme.card
                            }`}
                          >
                            <div className="group relative aspect-square overflow-hidden bg-black/[.04]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={image.url}
                                alt={`${image.styleName}${image.assetType === "main" ? "白底主图" : "产品附图"}`}
                                loading="lazy"
                                className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]"
                              />
                              <div className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition group-hover:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => setPreviewStyleUrl(image.url)}
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/70"
                                  aria-label={`放大查看${image.styleName}`}
                                >
                                  <ZoomIn className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => downloadStyleImage(image.url, image.styleName, image.assetType)}
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/70"
                                  aria-label={`下载${image.styleName}`}
                                >
                                  <Download className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                            <div className="p-3">
                              <div className="flex min-w-0 items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className={`truncate text-sm font-bold ${theme.text}`}>{image.styleName}</h4>
                                  <p className={`mt-1 line-clamp-2 text-xs leading-5 ${theme.subtle}`}>{image.styleSummary}</p>
                                </div>
                                <span className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold ${
                                  darkMode ? "bg-white/8 text-white/55" : "bg-black/[.045] text-[#6e7180]"
                                }`}>1:1 · 2K</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => selectStyleImage(isFavorite ? null : image.id)}
                                aria-pressed={isFavorite}
                                className={`mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition ${
                                  isFavorite
                                    ? "border-[#c7f64a] bg-[#c7f64a] text-[#18181b]"
                                    : darkMode
                                      ? "border-white/12 text-white/70 hover:border-[#c7f64a]/70 hover:text-white"
                                      : "border-black/10 text-[#606775] hover:border-[#c7f64a]/70 hover:text-[#575a62]"
                                }`}
                              >
                                <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                  isFavorite ? "border-white/70 bg-white/15" : "border-current/35"
                                }`}>
                                  {isFavorite ? <Check className="h-3 w-3" /> : null}
                                </span>
                                {isFavorite ? "已选择此风格" : "选择此风格"}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {selectedStyleImage ? (
                      <div className="mt-4 flex items-center justify-center gap-2 rounded-[10px] bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                        已选择“{selectedStyleImage.styleName}”，生成结果已保存到作品记录的“{selectedStyleImage.assetType === "main" ? "主图" : "详情页"}”分类。
                      </div>
                    ) : null}

                    {selectedStyleImage?.assetType === "supplementary" ? (
                      <section className={`mt-5 rounded-[12px] border p-4 ${theme.card}`}>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className={`text-[11px] font-semibold ${theme.subtle}`}>套图风格已锁定</p>
                            <h4 className={`mt-1 text-base font-bold ${theme.text}`}>生成其余产品附图</h4>
                            <p className={`mt-1 max-w-2xl text-xs leading-5 ${theme.subtle}`}>
                              将“{selectedStyleImage.styleName}”作为整套视觉基准，统一字体样式、字号层级、品牌色、图标、光线与产品修图质感；每张附图仍按不同卖点使用独立构图。
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleGenerateImageSet()}
                            disabled={isGeneratingSet || generatedSetRemaining === 0}
                            className={`inline-flex h-11 min-w-40 shrink-0 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${theme.primary}`}
                          >
                            {isGeneratingSet ? <LoaderCircle className="h-4 w-4 animate-spin" /> : generatedSetRemaining === 0 ? <Check className="h-4 w-4" /> : <Images className="h-4 w-4" />}
                            {isGeneratingSet
                              ? `生成套图 ${setGenerationProgress.completed}/${setGenerationProgress.total}`
                              : generatedSetRemaining === 0
                                ? "套图已完成"
                                : generatedSetImages.length > 0
                                  ? `补生成剩余 ${generatedSetRemaining} 张`
                                  : `生成套图（${generatedSetRemaining} 张）`}
                          </button>
                        </div>

                        {isGeneratingSet ? (
                          <div className="mt-4">
                            <div className={`h-1.5 overflow-hidden rounded-full ${darkMode ? "bg-white/8" : "bg-black/8"}`}>
                              <div
                                className="h-full rounded-full bg-[#c7f64a] transition-all duration-300"
                                style={{
                                  width: `${setGenerationProgress.total > 0
                                    ? Math.round((setGenerationProgress.completed / setGenerationProgress.total) * 100)
                                    : 0}%`,
                                }}
                              />
                            </div>
                            <p className={`mt-2 text-xs ${theme.subtle}`}>
                              正在生成整套附图，可同时处理 3 张；已完成的图片会立即保留，单张失败不会中断整套任务。
                            </p>
                          </div>
                        ) : null}

                        {setGenerationError ? (
                          <div className="mt-4 rounded-[9px] border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-300">
                            {setGenerationError}
                          </div>
                        ) : null}

                        {generatedSetImages.length > 0 ? (
                          <div className="mt-5 border-t pt-5 dark:border-white/10">
                            <div className="flex items-end justify-between gap-3">
                              <div>
                                <h4 className={`text-sm font-bold ${theme.text}`}>套图生成结果</h4>
                                <p className={`mt-1 text-xs ${theme.subtle}`}>
                                  已完成 {generatedSetCompleted}/{supplementaryPlanTotal} 张附图，全部结果已保存到作品记录。
                                </p>
                              </div>
                              <span className={`shrink-0 text-xs font-semibold ${theme.subtle}`}>1:1 · 2K</span>
                            </div>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              {generatedSetImages.map((image) => (
                                <article key={image.id} className={`overflow-hidden rounded-[10px] border ${theme.card}`}>
                                  <div className="group relative aspect-square overflow-hidden bg-black/[.04]">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={image.url}
                                      alt={`附图 ${image.planNumber} ${image.planTitle}`}
                                      loading="lazy"
                                      className="h-full w-full object-contain transition duration-300 group-hover:scale-[1.02]"
                                    />
                                    <div className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition group-hover:opacity-100">
                                      <button
                                        type="button"
                                        onClick={() => setPreviewStyleUrl(image.url)}
                                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/70"
                                        aria-label={`放大查看附图 ${image.planNumber}`}
                                      >
                                        <ZoomIn className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => downloadStyleImage(image.url, `附图-${image.planNumber}-${image.planTitle}`, "supplementary")}
                                        className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/70"
                                        aria-label={`下载附图 ${image.planNumber}`}
                                      >
                                        <Download className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="p-3">
                                    <p className={`text-[10px] font-semibold ${theme.subtle}`}>附图 {image.planNumber}</p>
                                    <h5 className={`mt-1 line-clamp-1 text-xs font-bold ${theme.text}`}>{image.planTitle}</h5>
                                  </div>
                                </article>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </section>
                    ) : null}
                  </section>
                ) : null}
              </section>
            </div>
          ) : null}
        </section>
      ) : null}

      {previewStyleUrl ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setPreviewStyleUrl(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewStyleUrl} alt="主图风格预览" className="max-h-[90vh] max-w-[90vw] rounded-[10px] object-contain" />
          <button
            type="button"
            onClick={() => setPreviewStyleUrl(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/18 text-white transition hover:bg-white/28"
            aria-label="关闭预览"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
