"use client";

/* eslint-disable @next/next/no-img-element */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, Check, ChevronDown, CircleHelp, Command, Compass, Copy, FolderOpen, Grid2X2, ImageIcon, Layers, LayoutDashboard, List, LoaderCircle, MessageSquare, Moon, Plus, Search, Settings2, SlidersHorizontal, Star, Sun, Video, WandSparkles, Workflow, X } from "lucide-react";
import { useTheme } from "./use-system-color-scheme";
import { useQyhMotion } from "./use-qyh-motion";
import Link from "next/link";
import { StudioSiteHeader } from "./studio-site-header";
import { StudioWorkbenchHome, type WorkbenchDestination } from "./studio-workbench-home";
import type { StudioLaunchDraft, StudioReferenceImage } from "./use-studio-launch-draft";
import type { VideoComposerSettings, VideoCreationAction } from "@/lib/video/composer-settings";
import { workbenchReferences } from "@/lib/workbench-references";
import { getFeatureDetail } from "@/lib/feature-details";
import type { StudioRecord } from "@/lib/studio/library";
import { pendingStudioVideoIds, refreshPendingStudioVideos } from "@/lib/studio/record-refresh";
import { StudioRecordCover } from "./studio-record-cover";
import { ImageRecordReview } from "./image-record-review";
import { imageReviewLabels } from "@/lib/studio/image-review";
import { VideoGenerationModel } from "./video-generation-model";
import { getResponseDownloadFilename, saveBlobAsDownload } from "@/lib/video/browser-download";
import { pauseOtherGeneratedVideos } from "@/lib/video/playback";
import { GeneratedVideo } from "./generated-video";
import { StudioImageCaseLibrary } from "./studio-image-case-library";
import { generationCases } from "@/lib/portfolio/generation-cases";
import { VideoSelectionArea, VideoSelectionTarget } from "./video-selection-area";
import { getStudioDownloadableVideos } from "@/lib/video/selection";
import caseLibraryStyles from "./studio-image-case-library.module.css";
import recordStyles from "./studio-record-cards.module.css";

const loading = () => <div className="studio-loading" role="status"><LoaderCircle className="animate-spin" /><span>正在打开创作空间…</span></div>;
const MainImage = dynamic(() => import("./product-story-studio").then(m => m.ProductStoryStudio), { loading });
const Retouch = dynamic(() => import("./product-retouch").then(m => m.ProductRetouch), { loading });
const WorkflowEditor = dynamic(() => import("./workflow-studio").then(m => m.WorkflowStudio), { loading });
const Canvas = dynamic(() => import("./canvas-project-library").then(m => m.CanvasProjectLibrary), { ssr: false, loading });
const VideoEditor = dynamic(() => import("./qingyehui-dashboard").then(m => m.QingyehuiDashboard), { loading });
const Chat = dynamic(() => import("./qingyehui-home").then(m => m.AIChatWorkspace), { loading });
const Chuhaijiang = dynamic(() => import("./chuhaijiang/workbench").then(m => m.ChuhaijiangWorkbench), { loading });
const OfficeChuhaijiang = dynamic(() => import("./chuhaijiang/office-workbench").then(m => m.OfficeWorkbench), { loading });
const Market = dynamic(() => import("./visualflow/market-analysis-panel").then(m => m.MarketAnalysisPanel), { loading });

type View = "home" | "image" | "retouch" | "video" | "workflow" | "canvas" | "chat" | "market" | "chuhaijiang" | "library" | "settings";
type ToolView = Exclude<View, "home" | "library" | "settings">;
const tools: { id: ToolView; label: string; desc: string; icon: typeof ImageIcon; color: string; tag: string }[] = [
  { id: "image", label: "商品主图", desc: "让产品成为视觉焦点", icon: ImageIcon, color: "iris", tag: "主图 · 场景 · 卖点" },
  { id: "retouch", label: "产品精修", desc: "还原材质，打磨每个细节", icon: WandSparkles, color: "peach", tag: "精修 · 白底 · 光影" },
  { id: "video", label: "商品视频", desc: "从产品图片到动态叙事", icon: Video, color: "blue", tag: "创意视频 · 视频复刻" },
  { id: "workflow", label: "成套创作", desc: "串联从分析到出图的流程", icon: Workflow, color: "green", tag: "套图 · 详情页 · 工作流" },
  { id: "canvas", label: "自由画布", desc: "把灵感与素材放在一起", icon: Layers, color: "rose", tag: "无限画布 · 节点创作" },
  { id: "chat", label: "AI 创意助手", desc: "分析产品，推敲文案与创意", icon: MessageSquare, color: "iris", tag: "对话 · 人设 · 图像" },
  { id: "chuhaijiang", label: "出海匠", desc: "TikTok 选品、达人、内容与店铺运营", icon: Compass, color: "green", tag: "TikTok Shop · 达人 · 运营" },
  { id: "market", label: "市场洞察", desc: "从竞品与市场寻找设计方向", icon: Compass, color: "blue", tag: "竞品 · 卖点 · 视觉分析" },
];
const titles: Record<View, string> = { home: "创作工作台", image: "商品主图", retouch: "产品精修", video: "商品视频", workflow: "成套创作", canvas: "自由画布", chat: "AI 创意助手", market: "市场洞察", chuhaijiang: "出海匠", library: "作品资料库", settings: "工作台设置" };
const inspirations = workbenchReferences;
const viewValues = Object.keys(titles) as View[];
function validView(value: string | null): View { return viewValues.includes(value as View) ? value as View : "home"; }
const recordDateFormatter = new Intl.DateTimeFormat("zh-CN", { month: "short", day: "numeric" });
function readableDate(date?: number) { return date ? recordDateFormatter.format(date) : "已保存"; }

export function StudioWorkspace({ initialView = "home", officeWebsite = false }: { initialView?: string; officeWebsite?: boolean }) {
  const [view, setView] = useState<View>(validView(initialView));
  const [openedTools, setOpenedTools] = useState<ToolView[]>(() => tools.some(tool => tool.id === initialView) ? [initialView as ToolView] : []);
  const [downloading, setDownloading] = useState(false);
  const { darkMode, cycleMode } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(() => tools.some(tool => tool.id === initialView && tool.id !== "canvas"));
  useEffect(() => {
    if (window.matchMedia("(min-width: 1200px)").matches) {
      setToolsExpanded(true);
    }
  }, []);
  const [launchDraft, setLaunchDraft] = useState<(StudioLaunchDraft & { target: WorkbenchDestination }) | undefined>();
  const launchSequence = useRef(0);
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<"search" | "create" | "help" | null>(null);
  const [notice, setNotice] = useState("");
  const [recordState, setRecordState] = useState<{ items: StudioRecord[]; loading: boolean; error: string }>({ items: [], loading: true, error: "" });
  const recordRequestVersion = useRef(0);
  const recordsEtag = useRef<string | null>(null);
  const pendingVideoKey = useMemo(() => pendingStudioVideoIds(recordState.items).join(","), [recordState.items]);
  const [filter, setFilter] = useState("全部作品");
  const [librarySource, setLibrarySource] = useState<"creations" | "cases">("cases");
  const [listView, setListView] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<StudioRecord | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [compact, setCompact] = useState(false);
  const [health, setHealth] = useState<{ chat: boolean; image: boolean; workspace: boolean } | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [healthBusy, setHealthBusy] = useState(false);
  const [inspiration, setInspiration] = useState<(typeof inspirations)[number] | null>(null);
  const modalRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  useQyhMotion(".studio-app");

  const navigate = useCallback((next: View) => {
    setView(next);
    if (tools.some(tool => tool.id === next)) setOpenedTools(current => current.includes(next as ToolView) ? current : [...current, next as ToolView]);
    if (tools.some(tool => tool.id === next) && next !== "canvas") setToolsExpanded(true);
    setMobileOpen(false); setDialog(null); setSelectedRecord(null); setInspiration(null); setSearch("");
    const url = new URL(window.location.href);
    url.searchParams.delete("newChat");
    url.searchParams.set("view", next);
    url.searchParams.set("workspace", "1");
    window.history.pushState({}, "", url);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  const launchTool = (target: WorkbenchDestination, text?: string, videoSettings?: VideoComposerSettings, videoAction?: VideoCreationAction, referenceImages?: StudioReferenceImage[]) => {
    if (text || videoSettings || videoAction || referenceImages?.length) setLaunchDraft({ id: ++launchSequence.current, target, text: text ?? "", videoSettings: target === "video" ? videoSettings : undefined, videoAction: target === "video" ? videoAction : undefined, referenceImages });
    navigate(target);
  };
  const reloadRecords = useCallback(async (signal?: AbortSignal, silent = false) => {
    const version = ++recordRequestVersion.current;
    setRecordState(s => ({ ...s, loading: silent ? s.loading : true, error: "" }));
    try {
      const response = await fetch("/api/studio/records", { cache: "no-store", signal, headers: recordsEtag.current ? { "If-None-Match": recordsEtag.current } : undefined });
      if (response.status === 304) {
        if (!signal?.aborted && version === recordRequestVersion.current) setRecordState(s => ({ ...s, loading: false, error: "" }));
        return;
      }
      if (!response.ok) throw new Error("暂时无法读取作品，请稍后重试。");
      const data = await response.json() as { records: StudioRecord[] };
      if (signal?.aborted || version !== recordRequestVersion.current) return;
      recordsEtag.current = response.headers.get("ETag");
      setRecordState({ items: Array.isArray(data.records) ? data.records : [], loading: false, error: "" });
    } catch (error) {
      if (signal?.aborted || version !== recordRequestVersion.current) return;
      setRecordState(s => ({ ...s, loading: false, error: error instanceof Error ? error.message : "作品加载失败" }));
    }
  }, []);
  const checkHealth = useCallback(async (signal?: AbortSignal) => {
    setHealthBusy(true); setHealthError(false);
    try {
      const response = await fetch("/api/health", { cache: "no-store", signal });
      if (!response.ok) throw new Error();
      const result = await response.json(); setHealth(result.services);
    } catch { if (!signal?.aborted) setHealthError(true); }
    finally { if (!signal?.aborted) setHealthBusy(false); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void checkHealth(controller.signal);
    const onPop = () => { const next = validView(new URLSearchParams(window.location.search).get("view")); setView(next); if (tools.some(tool => tool.id === next)) setOpenedTools(current => current.includes(next as ToolView) ? current : [...current, next as ToolView]); setDialog(null); setSelectedRecord(null); setInspiration(null); };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearch(""); setSelectedRecord(null); setInspiration(null); setDialog("search"); }
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("popstate", onPop); window.addEventListener("keydown", onKey);
    try {
      const saved = JSON.parse(localStorage.getItem("studio-preferences") || "{}");
      setReduceMotion(saved.reduceMotion === true); setCompact(saved.compact === true);
      const savedFavorites = JSON.parse(localStorage.getItem("studio-favorites") || "[]");
      if (Array.isArray(savedFavorites)) setFavorites(savedFavorites.filter((id): id is string => typeof id === "string"));
    } catch { /* Corrupt optional preferences do not block the workspace. */ }
    return () => { controller.abort(); window.removeEventListener("popstate", onPop); window.removeEventListener("keydown", onKey); };
  }, [checkHealth]);
  useEffect(() => {
    if (view !== "home" && view !== "library") return;
    const controller = new AbortController(); void reloadRecords(controller.signal);
    return () => controller.abort();
  }, [view, reloadRecords]);
  useEffect(() => {
    if (view !== "home" && view !== "library") return;
    const controller = new AbortController();
    let refreshing = false;
    const refresh = async () => {
      if (document.visibilityState === "hidden" || refreshing) return;
      refreshing = true;
      try {
        if (pendingVideoKey) await refreshPendingStudioVideos(pendingVideoKey.split(","), controller.signal);
      } catch {
        // A provider read failure leaves saved works intact; the next visible read can recover.
      }
      try { if (!controller.signal.aborted) await reloadRecords(controller.signal, true); }
      finally { refreshing = false; }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const onFocus = () => { void refresh(); };
    if (pendingVideoKey) void refresh();
    const timer = pendingVideoKey ? window.setInterval(() => { void refresh(); }, 30_000) : undefined;
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onVisible); };
  }, [view, pendingVideoKey, reloadRecords]);
  useEffect(() => {
    setSelectedRecord(current => current ? recordState.items.find(record => record.id === current.id) || current : current);
  }, [recordState.items]);
  useEffect(() => { pauseOtherGeneratedVideos(); }, [view]);
  useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(""), 3200); return () => window.clearTimeout(id); }, [notice]);
  const hasModal = Boolean(dialog || selectedRecord || inspiration);
  useEffect(() => {
    if (hasModal) {
      if (!modalRef.current?.open) restoreFocus.current = document.activeElement as HTMLElement;
      modalRef.current?.showModal();
      if (dialog === "search") searchRef.current?.focus();
    } else {
      modalRef.current?.close(); restoreFocus.current?.focus();
    }
  }, [hasModal, dialog]);
  useEffect(() => {
    if (!mobileOpen) return;
    sidebarRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileOpen(false); menuRef.current?.focus(); }
      if (event.key !== "Tab") return;
      const controls = sidebarRef.current?.querySelectorAll<HTMLElement>("button, a[href]");
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", trap);
    return () => window.removeEventListener("keydown", trap);
  }, [mobileOpen]);
  useEffect(() => {
    const refresh = () => { void reloadRecords(); };
    window.addEventListener("studio-records-updated", refresh);
    return () => window.removeEventListener("studio-records-updated", refresh);
  }, [reloadRecords]);
  const closeModal = () => { setDialog(null); setSelectedRecord(null); setInspiration(null); if (dialog === "search") setSearch(""); };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setNotice("已复制到剪贴板"); } catch { setNotice("复制失败，请选中文字后手动复制"); }
  };
  const savePreference = (key: "reduceMotion" | "compact", value: boolean) => {
    if (key === "reduceMotion") setReduceMotion(value); else setCompact(value);
    try { localStorage.setItem("studio-preferences", JSON.stringify({ reduceMotion, compact, [key]: value })); setNotice("偏好已保存"); } catch { setNotice("浏览器无法保存偏好，本次使用仍然生效"); }
  };
  const downloadRecord = async (record: StudioRecord) => {
    if (downloading) return;
    setDownloading(true);
    try {
      const video = record.category.includes("视频");
      const response = await fetch(video ? `/api/videos/download?id=${encodeURIComponent(String(record.id))}&url=${encodeURIComponent(record.videoUrl || record.source)}&name=${encodeURIComponent(record.title)}` : "/api/images/download", video ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ imageUrls: [record.source], name: record.title, single: true }) });
      if (!response.ok || response.headers.get("Content-Type")?.includes("application/json")) {
        const error = await response.json().catch(() => ({})); throw new Error(error.error || "下载失败，请稍后重试");
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("文件为空，请稍后重试");
      saveBlobAsDownload(blob, getResponseDownloadFilename(response, `${record.title}.${video ? "mp4" : "png"}`));
      setNotice("作品已准备好下载");
    } catch (error) { setNotice(error instanceof Error ? error.message : "下载失败"); }
    finally { setDownloading(false); }
  };
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    setFavorites(next); try { localStorage.setItem("studio-favorites", JSON.stringify(next)); } catch { setNotice("收藏仅在本次使用中保留"); }
  };
  const matchingRecords = useMemo(() => {
    const query = search.toLowerCase();
    return query ? recordState.items.filter(item => `${item.title} ${item.prompt} ${item.category}`.toLowerCase().includes(query)) : recordState.items;
  }, [recordState.items, search]);
  const filteredRecords = useMemo(() => {
    const favoriteIds = favoritesOnly ? new Set(favorites) : null;
    return matchingRecords.filter(item => (filter === "全部作品" || (filter === "商品视频" ? item.category.includes("视频") : !item.category.includes("视频"))) && (!favoriteIds || favoriteIds.has(String(item.id))));
  }, [matchingRecords, filter, favoritesOnly, favorites]);
  const searchedRecords = matchingRecords;
  const searchedTools = tools.filter(tool => `${tool.label}${tool.desc}${tool.tag}`.toLowerCase().includes(search.toLowerCase()));
  const recordCards = (items: StudioRecord[]) => <VideoSelectionArea videos={getStudioDownloadableVideos(items)} label="我的作品视频批量选择" directSelection={view === "library"} defaultDownloadMode="individual"><div className={`studio-records ${recordStyles.records} ${view === "library" ? recordStyles.libraryGrid : ""} ${listView && view === "library" ? `is-list ${recordStyles.list}` : ""}`}>{items.map(item => <VideoSelectionTarget key={item.id} as="article" className={`studio-record-card ${item.category.includes("视频") ? recordStyles.videoCard : ""}`} ids={getStudioDownloadableVideos([item]).map(video => video.id)} label={`选择视频：${item.title}`}>
    <button className="studio-record-open" aria-label={`查看作品详情：${item.title}`} data-video-select-toggle onClick={() => setSelectedRecord(item)}><StudioRecordCover record={item} /><div className="studio-record-caption" data-record-detail><strong>{item.title}</strong><span>{item.category}{item.status && item.status !== "completed" ? ` · ${{ submitted: "生成中", failed: "失败", cancelled: "已取消" }[item.status]}` : ""} <i /> {readableDate(item.createdAt)}</span>{!item.category.includes("视频") && <span className={recordStyles.reviewBadge} data-status={item.imageReview?.status || "pending"}>{item.imageReview ? imageReviewLabels[item.imageReview.status] : "未记录验收"}</span>}</div></button>
    <button className={`studio-favorite ${favorites.includes(String(item.id)) ? "is-selected" : ""}`} aria-label={`${favorites.includes(String(item.id)) ? "取消收藏" : "收藏"}${item.title}`} aria-pressed={favorites.includes(String(item.id))} onClick={() => toggleFavorite(String(item.id))}><Star size={16} /></button>
  </VideoSelectionTarget>)}</div></VideoSelectionArea>;
  const emptyRecords = <div className="studio-empty"><div className="studio-empty-icon"><FolderOpen size={28} /></div><h3>{search || favoritesOnly || filter !== "全部作品" ? "没有找到匹配的作品" : "你的下一件作品，会出现在这里"}</h3><p>{search || favoritesOnly || filter !== "全部作品" ? "试试其他关键词，或调整筛选条件。" : "完成创作后，在这里预览、收藏和下载。"}</p><button className="studio-button secondary" onClick={() => search || favoritesOnly || filter !== "全部作品" ? (setSearch(""), setFavoritesOnly(false), setFilter("全部作品")) : navigate("image")}>{search || favoritesOnly || filter !== "全部作品" ? "清除筛选" : "开始创作"}<ArrowRight size={16} /></button></div>;
  const showRecordCards = view === "home" || (view === "library" && librarySource === "creations");
  const recordsContent = !showRecordCards ? null : recordState.loading ? <div className="studio-loading" role="status"><LoaderCircle className="animate-spin" />正在整理作品…</div> : recordState.error ? <div className="studio-empty" role="alert"><p>{recordState.error}</p><button className="studio-button secondary" onClick={() => void reloadRecords()}>重新加载</button></div> : filteredRecords.length ? recordCards(view === "home" ? filteredRecords.slice(0, 4) : filteredRecords) : emptyRecords;

  return <div className={`studio-app ${reduceMotion ? "studio-reduce-motion" : ""} ${compact ? "studio-compact" : ""} ${view === "canvas" && canvasFullscreen ? "is-canvas-fullscreen" : ""}`}>
    <a href="#studio-main" className="studio-skip">跳转到工作区</a>
    <StudioSiteHeader workspace active={view === "canvas" || view === "market" || view === "library" ? view : "home"} onNavigate={navigate} onSearch={() => { setSearch(""); setSelectedRecord(null); setInspiration(null); setDialog("search"); }} onOpenWorkspaceNavigation={() => setMobileOpen(true)} workspaceNavigationOpen={mobileOpen} workspaceNavigationRef={menuRef} />
    {mobileOpen && <button className="studio-nav-scrim" aria-label="关闭导航" onClick={() => setMobileOpen(false)} />}
    <aside id="studio-tool-navigation" ref={sidebarRef} className={`studio-sidebar ${mobileOpen ? "is-open" : ""}`}>
      <div className="studio-space-label"><span>创作空间</span><button className="studio-sidebar-close studio-icon" aria-label="关闭工作台导航" onClick={() => { setMobileOpen(false); menuRef.current?.focus(); }}><X size={18} /></button></div>
      <button className="studio-new" onClick={() => setDialog("create")}><Plus size={18} />新建创作<ArrowUpRight size={16} /></button>
      <nav aria-label="工作台导航">
        <button data-primary-destination className={`studio-nav-item ${view === "home" ? "is-active" : ""}`} aria-current={view === "home" ? "page" : undefined} onClick={() => navigate("home")}><LayoutDashboard size={18} />创作工作台</button>
        <button data-primary-destination className={`studio-nav-item ${view === "library" ? "is-active" : ""}`} aria-current={view === "library" ? "page" : undefined} onClick={() => navigate("library")}><FolderOpen size={18} />我的作品</button>
        <button data-primary-destination className={`studio-nav-item ${view === "canvas" ? "is-active" : ""}`} aria-current={view === "canvas" ? "page" : undefined} onClick={() => navigate("canvas")}><Layers size={18} />自由画布</button>
        <details className="studio-tool-menu" open={toolsExpanded} onToggle={event => setToolsExpanded(event.currentTarget.open)}>
          <summary>创作工具<ChevronDown size={14} /></summary>
          <Link className="studio-nav-item" href="/workspace/tk-videos"><Video size={18} />Symphony 商家视频</Link>
          {tools.filter(tool => tool.id !== "canvas").map(tool => <button key={tool.id} data-primary-destination={tool.id === "market" || undefined} className={`studio-nav-item ${view === tool.id ? "is-active" : ""}`} aria-current={view === tool.id ? "page" : undefined} onClick={() => navigate(tool.id)}><tool.icon size={18} />{tool.label}</button>)}
        </details>
      </nav>
      {recordState.items.length > 0 && <section className="studio-rail-recents" aria-label="最近作品">
        <p className="studio-nav-label">最近作品</p>
        {recordState.items.slice(0, 3).map(item => <button key={item.id} onClick={() => { setDialog(null); setSelectedRecord(item); }}><ImageIcon size={14} /><span>{item.title}</span></button>)}
      </section>}
      <div className="studio-sidebar-bottom">
        <button className={`studio-nav-item ${view === "settings" ? "is-active" : ""}`} onClick={() => navigate("settings")}><Settings2 size={18} />工作台设置</button>
        <button className="studio-nav-item" onClick={() => setDialog("help")}><CircleHelp size={18} />使用帮助</button>
      </div>
    </aside>
    <div className="studio-body">
      <main id="studio-main" ref={mainRef} tabIndex={-1} className={`studio-main ${view === "home" ? "studio-workbench-main" : view === "library" ? "studio-library-main" : view === "settings" ? "" : "studio-tool-main"}`}>
        {view !== "canvas" && getFeatureDetail(view) && <div className="studio-feature-guide"><Link href={`/features/${view}`}><CircleHelp size={14} />了解{getFeatureDetail(view)?.name} · 查看介绍与案例<ArrowUpRight size={14} /></Link></div>}
        <div hidden={view !== "home"} className="studio-workbench-home-container">
          <StudioWorkbenchHome onLaunch={launchTool} onLibrary={() => navigate("library")} onAllTools={() => setDialog("create")} onReference={index => setInspiration(inspirations[index])} recent={view === "home" ? recordsContent : null} recordCount={recordState.items.length} favorites={favorites} onToggleFavorite={toggleFavorite} active={view === "home"} reduceMotion={reduceMotion} />
        </div>
        {view === "library" && <div className="studio-page-enter">
          <div className="studio-page-heading"><div><span className="studio-eyebrow">YOUR COLLECTION</span><h1>作品资料库<span className="studio-heading-dot">.</span></h1><p>管理你的创作，也从案例中寻找新的灵感。</p></div><button className="studio-button primary" onClick={() => setDialog("create")}><Plus size={17} />新建创作</button></div>
          <div className={caseLibraryStyles.collectionTabs} role="group" aria-label="作品资料库内容">
            <button type="button" aria-pressed={librarySource === "cases"} onClick={() => setLibrarySource("cases")}>图片案例<span>{generationCases.length}</span></button>
            <button type="button" aria-pressed={librarySource === "creations"} onClick={() => setLibrarySource("creations")}>我的创作<span>{recordState.items.length}</span></button>
          </div>
          <div hidden={librarySource !== "cases"}><StudioImageCaseLibrary favorites={favorites} onToggleFavorite={toggleFavorite} /></div>
          <div hidden={librarySource !== "creations"}>
            <div className="studio-library-toolbar"><div className="studio-tabs" role="group" aria-label="作品分类">{["全部作品", "商品图片", "商品视频"].map(tab => <button key={tab} aria-pressed={filter === tab} className={filter === tab ? "is-active" : ""} onClick={() => setFilter(tab)}>{tab}</button>)}</div><div className="studio-library-actions"><label className="studio-inline-search"><Search size={16} /><input aria-label="搜索作品" value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索作品…" /></label><button className={`studio-icon bordered ${favoritesOnly ? "selected" : ""}`} aria-label="只看收藏" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}><Star size={17} /></button><button className="studio-icon bordered" aria-label={listView ? "切换网格视图" : "切换列表视图"} onClick={() => setListView(!listView)}>{listView ? <Grid2X2 size={17} /> : <List size={17} />}</button></div></div><p className="studio-result-count">{filteredRecords.length} 件作品{favoritesOnly ? " · 已收藏" : ""}</p>{recordsContent}
          </div>
        </div>}
        {view === "settings" && <div className="studio-page-enter"><div className="studio-page-heading"><div><span className="studio-eyebrow">MAKE IT YOURS</span><h1>适合你的创作节奏<span className="studio-heading-dot">.</span></h1><p>调整外观与交互，查看当前服务状态。</p></div></div><div className="studio-settings-grid"><section className="studio-settings-card"><div className="studio-settings-title"><SlidersHorizontal size={20} /><h2>外观与体验</h2></div><div className="studio-setting-row"><div><strong>界面主题</strong><p>在明亮空间与深色工作台之间切换</p></div><button className="studio-button secondary" onClick={cycleMode}>{darkMode ? <Moon size={16} /> : <Sun size={16} />}{darkMode ? "深色" : "浅色"}</button></div><div className="studio-setting-row"><div><strong>减少动态效果</strong><p>关闭入场动画与悬停位移，减少视觉干扰</p></div><button role="switch" aria-label="减少动态效果" aria-checked={reduceMotion} className={`studio-toggle ${reduceMotion ? "on" : ""}`} onClick={() => savePreference("reduceMotion", !reduceMotion)}><span /></button></div><div className="studio-setting-row"><div><strong>紧凑布局</strong><p>收紧区块间距，在同一屏看到更多内容</p></div><button role="switch" aria-label="紧凑布局" aria-checked={compact} className={`studio-toggle ${compact ? "on" : ""}`} onClick={() => savePreference("compact", !compact)}><span /></button></div><p className="studio-settings-footnote">这些偏好与收藏保存在当前浏览器。</p></section><section className="studio-settings-card"><div className="studio-settings-title"><Workflow size={20} /><h2>服务连接</h2><button className="studio-text-button" disabled={healthBusy} onClick={() => void checkHealth()}>{healthBusy ? "检查中…" : "重新检查"}</button></div>{[{ key: "workspace", name: "作品与工作区存储" }, { key: "chat", name: "AI 对话服务" }, { key: "image", name: "图像生成服务" }].map(service => <div className="studio-service-row" key={service.key}><span>{service.name}</span><span className={`studio-service-state ${!healthError && health?.[service.key as keyof typeof health] ? "ready" : ""}`}><i />{healthBusy ? "正在检查" : healthError ? "检查失败" : health?.[service.key as keyof typeof health] ? "已连接" : "待配置或连接异常"}</span></div>)}<p className="studio-settings-footnote">生成能力取决于对应服务的配置与连接状态。</p><a className="studio-button secondary" href="/settings">市场分析偏好<ArrowUpRight size={15} /></a></section></div></div>}
        <div hidden={["home", "library", "settings"].includes(view)} className="studio-tool-space studio-page-enter">{view !== "canvas" && <div className="studio-tool-heading"><div><span className="studio-eyebrow">CREATIVE WORKSPACE</span><h1>{titles[view]}</h1><p>{tools.find(tool => tool.id === view)?.desc}</p></div><button className="studio-button secondary" onClick={() => navigate("library")}><FolderOpen size={16} />作品资料库</button></div>}{openedTools.map(toolView => <div key={toolView} hidden={toolView !== view} className={`studio-tool-surface studio-legacy-${toolView}`}>
          {toolView === "image" && <MainImage darkMode={darkMode} onBack={() => navigate("home")} launchDraft={launchDraft?.target === "image" ? launchDraft : undefined} />}
          {toolView === "retouch" && <Retouch darkMode={darkMode} onBack={() => navigate("home")} />}
          {toolView === "workflow" && <WorkflowEditor darkMode={darkMode} onBack={() => navigate("home")} />}
          {toolView === "canvas" && <Canvas darkMode={darkMode} active={view === "canvas"} onEnterWorkspace={() => setCanvasFullscreen(true)} onExitWorkspace={() => setCanvasFullscreen(false)} />}
          {toolView === "video" && <VideoEditor identity={{ method: "password", label: "我的设计空间" }} onLogout={() => navigate("home")} onOpenChat={() => navigate("chat")} embedded initialMode="视频" launchDraft={launchDraft?.target === "video" ? launchDraft : undefined} />}
          {toolView === "chat" && <Chat onBack={() => navigate("home")} onCreateClick={() => navigate("image")} embedded active={view === "chat" && !hasModal} launchDraft={launchDraft?.target === "chat" ? launchDraft : undefined} />}
          {toolView === "chuhaijiang" && (officeWebsite
            ? <OfficeChuhaijiang active={view === "chuhaijiang"} embedded />
            : <Chuhaijiang active={view === "chuhaijiang"} />)}
          {toolView === "market" && <Market onBack={() => navigate("home")} />}
        </div>)}</div>
      </main>
    </div>
    <dialog ref={modalRef} className="studio-dialog" aria-label={dialog === "search" ? "搜索工具与作品" : selectedRecord ? "作品详情" : inspiration ? "风格参考" : dialog === "help" ? "使用指南" : "开启新创作"} onCancel={closeModal} onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className="studio-dialog-inner"><button className="studio-icon studio-dialog-close" aria-label="关闭弹窗" onClick={closeModal}><X size={20} /></button>
      {(dialog === "create" || dialog === "search") && <><span className="studio-eyebrow">LET’S CREATE SOMETHING</span><h2>{dialog === "search" ? "找到你的下一步" : "今天，想创作什么？"}</h2>{dialog === "search" && <label className="studio-modal-search"><Search size={20} /><input ref={searchRef} aria-label="搜索工具和作品" placeholder="输入工具名称、作品名称…" value={search} onChange={e => setSearch(e.target.value)} /></label>}<div className="studio-tool-picker">{(dialog === "search" ? searchedTools : tools).map(tool => <button key={tool.id} className={`tone-${tool.color}`} onClick={() => navigate(tool.id)}><span className="studio-tool-icon"><tool.icon size={21} /></span><span><strong>{tool.label}</strong><small>{tool.tag}</small></span><ArrowUpRight size={17} /></button>)}</div>{dialog === "search" && <div className="studio-search-records"><h3>作品</h3>{search ? searchedRecords.slice(0, 5).map(item => <button key={item.id} onClick={() => { setDialog(null); setSelectedRecord(item); }}><ImageIcon size={16} />{item.title}<ArrowUpRight size={15} /></button>) : <p>输入关键词搜索已保存的作品</p>}{search && !searchedRecords.length && <p>没有匹配的作品</p>}</div>}</>}
      {selectedRecord && <><span className="studio-eyebrow">YOUR CREATION</span><h2>{selectedRecord.title}</h2><div className="studio-preview">{selectedRecord.category.includes("视频") ? selectedRecord.status && selectedRecord.status !== "completed" ? <div className="studio-loading">{selectedRecord.status === "submitted" ? "视频生成中，完成后可以预览" : selectedRecord.status === "failed" ? "视频生成失败，请在商品视频中重试" : "任务已取消"}</div> : <GeneratedVideo key={selectedRecord.id} src={selectedRecord.videoUrl || selectedRecord.source} controls playsInline exclusivePreview /> : <img src={selectedRecord.source} alt={selectedRecord.title} />}</div><p className="studio-preview-meta">{selectedRecord.category} · {readableDate(selectedRecord.createdAt)}</p>{selectedRecord.category.includes("视频") && <VideoGenerationModel model={selectedRecord.model} />}{!selectedRecord.category.includes("视频") && <ImageRecordReview record={selectedRecord} />}{selectedRecord.prompt && <div className="studio-prompt"><strong>创作提示词</strong><p>{selectedRecord.prompt}</p></div>}<div className="studio-dialog-actions"><button className="studio-button primary" disabled={downloading || Boolean(selectedRecord.status && selectedRecord.status !== "completed")} onClick={() => void downloadRecord(selectedRecord)}><ArrowDownToLine size={16} />{downloading ? "下载中…" : "下载作品"}</button>{selectedRecord.prompt && <button className="studio-button secondary" onClick={() => void copy(selectedRecord.prompt)}><Copy size={16} />复制提示词</button>}</div></>}
      {inspiration && <><span className="studio-eyebrow">STYLE REFERENCE / 风格示例</span><h2>{inspiration.title}</h2><div className="studio-inspiration-preview"><img src={inspiration.image} alt={inspiration.title} /></div><div className="studio-prompt"><strong>试试这个创作方向</strong><p>{inspiration.prompt}</p></div><div className="studio-dialog-actions"><button className="studio-button primary" onClick={() => { launchTool("image", inspiration.prompt); }}>用我的产品开始<ArrowUpRight size={16} /></button><button className="studio-button secondary" onClick={() => void copy(inspiration.prompt)}><Copy size={16} />复制提示词</button></div><p className="studio-settings-footnote">创作方向会带入工具。上传自己的产品图，确认参数后再生成。</p></>}
      {dialog === "help" && <><span className="studio-eyebrow">A QUICK START</span><h2>从产品，到作品。</h2><div className="studio-help-steps"><div><span>01</span><h3>选择创作工具</h3><p>主图与场景选「商品主图」，成组视觉选「成套创作」。</p></div><div><span>02</span><h3>上传真实产品素材</h3><p>提供清晰产品图、核心卖点和参考风格，再确认平台、语言与尺寸。</p></div><div><span>03</span><h3>生成、检查与导出</h3><p>确认产品外形与文案后下载；已保存的作品可以在资料库继续查看。</p></div></div><div className="studio-help-tip"><Command size={17} /><span>按 ⌘ K / Ctrl K 快速查找工具；按 Esc 关闭弹窗。</span></div><button className="studio-button primary" onClick={() => { closeModal(); navigate("image"); }}>开始我的第一件作品<ArrowRight size={16} /></button></>}
      {notice && <p className="studio-modal-notice" role="status">{notice}</p>}
      </div>
    </dialog>
    {notice && !hasModal && <div className="studio-toast" role="status"><Check size={17} />{notice}</div>}
  </div>;
}
