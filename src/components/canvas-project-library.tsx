"use client";

import Image from "next/image";
import {
  ArrowRight,
  Clock3,
  FileText,
  ImageIcon,
  Layers3,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CanvasModeWorkspace, deleteCanvasProjectData, readCanvasProjectCover } from "./canvas-mode-workspace";
import { createClientId } from "@/lib/client-id";
import type { CanvasCoverItem } from "@/lib/canvas-project-cover";
import styles from "./canvas-project-library.module.css";

const PROJECTS_STORAGE_KEY = "ai-workbench:canvas-projects:v1";

type CanvasProject = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
};

function createDefaultProject(): CanvasProject {
  const now = Date.now();
  return {
    id: "default",
    name: "默认画布",
    createdAt: now,
    updatedAt: now,
  };
}

function parseProjects(value: unknown): CanvasProject[] | null {
  if (!Array.isArray(value)) return null;
  const projects = value.filter((item): item is CanvasProject => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return typeof record.id === "string"
      && typeof record.name === "string"
      && typeof record.createdAt === "number"
      && typeof record.updatedAt === "number";
  });
  return projects.length ? projects : null;
}

function formatUpdatedAt(value: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

function createProjectId() {
  return `canvas-${createClientId()}`;
}

function loadProjects() {
  if (typeof window === "undefined") return [createDefaultProject()];
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    const restored = raw ? parseProjects(JSON.parse(raw) as unknown) : null;
    return restored ?? [createDefaultProject()];
  } catch {
    window.localStorage.removeItem(PROJECTS_STORAGE_KEY);
    return [createDefaultProject()];
  }
}

function CanvasPreview({ canvasId, revision, active }: { canvasId: string; revision: string; active: boolean }) {
  const element = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState<CanvasCoverItem[]>([]);
  useEffect(() => {
    if (!active || !element.current) return;
    let cancelled = false;
    let started = false;
    const load = () => {
      if (started) return;
      started = true;
      void readCanvasProjectCover(canvasId).then(items => { if (!cancelled) setCover(items); }).catch(() => { if (!cancelled) setCover([]); });
    };
    if (typeof IntersectionObserver === "undefined") { load(); return () => { cancelled = true; }; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { load(); observer.disconnect(); }
    }, { rootMargin: "200px" });
    observer.observe(element.current);
    return () => { cancelled = true; observer.disconnect(); };
  }, [canvasId, revision, active]);

  return <div ref={element} className={styles.preview} data-cover-count={cover.length} aria-hidden="true">
    <span className={styles.previewBadge}><Layers3 size={11} />自由画布</span>
    {cover.length ? <div className={styles.coverMosaic} data-count={cover.length}>
      {cover.map(item => {
        const still = item.type === "image" ? item.source : item.poster;
        return <div className={styles.coverTile} data-cover-type={item.type} key={item.id}>
          {item.type === "text" ? <div className={styles.coverText}><FileText size={14} /><span>{item.source}</span></div> : <>
            <span className={styles.coverUnavailable}><ImageIcon size={18} /></span>
            {still && <Image className={styles.coverBackdrop} src={still} alt="" fill unoptimized sizes="(max-width: 600px) 45vw, 25vw" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.visibility = "hidden"; }} />}
            {item.type === "video" && !item.poster
              ? <video src={item.source} preload="metadata" muted playsInline onError={event => { event.currentTarget.style.visibility = "hidden"; }} />
              : still && <Image data-cover-main="true" src={still} alt="" fill unoptimized sizes="(max-width: 600px) 45vw, 25vw" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.visibility = "hidden"; }} />}
            {item.type === "video" && <span className={styles.coverVideo}><Play size={12} fill="currentColor" /></span>}
          </>}
        </div>;
      })}
    </div> : <svg className={styles.previewGraphic} viewBox="0 0 260 108" fill="none">
      <path className={styles.previewLink} d="M78 69C100 69 92 39 112 39M158 39C180 39 170 72 192 72" />
      <circle className={styles.previewPoint} cx="78" cy="69" r="2.5" /><circle className={styles.previewPoint} cx="192" cy="72" r="2.5" />
      <rect className={styles.previewNode} x="25" y="45" width="53" height="45" rx="9" />
      <rect className={styles.previewNode} x="104" y="15" width="54" height="49" rx="9" />
      <rect className={styles.previewNode} x="192" y="48" width="46" height="44" rx="9" />
      <rect className={styles.previewCyan} x="36" y="56" width="12" height="12" rx="4" /><path className={styles.previewLine} d="M36 77H66M36 82H56" />
      <rect className={styles.previewViolet} x="116" y="26" width="13" height="13" rx="4" /><path className={styles.previewLine} d="M116 48H146M116 53H136" />
      <rect className={styles.previewBlue} x="203" y="59" width="12" height="12" rx="4" /><path className={styles.previewLine} d="M203 80H227" />
    </svg>}
  </div>;
}

export function CanvasProjectLibrary({ darkMode, active = true, onEnterWorkspace, onExitWorkspace }: { darkMode: boolean; active?: boolean; onEnterWorkspace?: () => void; onExitWorkspace?: () => void }) {
  const [projects, setProjects] = useState<CanvasProject[]>(loadProjects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState<CanvasProject | null>(null);
  const [draftName, setDraftName] = useState("");
  const [search, setSearch] = useState("");
  const [coverRevision, setCoverRevision] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // 进入/退出画布编辑时通知外层（用于折叠侧栏、全屏显示）
  useEffect(() => {
    if (activeProjectId) onEnterWorkspace?.();
    else onExitWorkspace?.();
  }, [activeProjectId, onEnterWorkspace, onExitWorkspace]);

  useEffect(() => {
    window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    if (!createOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, [createOpen]);

  useEffect(() => {
    if (!active || activeProjectId) return;
    const refresh = () => { if (document.visibilityState === "visible") setCoverRevision(value => value + 1); };
    const onStorage = (event: StorageEvent) => { if (event.key === PROJECTS_STORAGE_KEY) refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("focus", refresh); window.removeEventListener("storage", onStorage); };
  }, [active, activeProjectId]);

  const sortedProjects = useMemo(
    () => [...projects].sort((first, second) => second.updatedAt - first.updatedAt),
    [projects],
  );
  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;
  const visibleProjects = sortedProjects.filter(project => project.name.toLowerCase().includes(search.trim().toLowerCase()));

  const touchProject = (projectId: string) => {
    setProjects((current) => current.map((project) => (
      project.id === projectId ? { ...project, updatedAt: Date.now() } : project
    )));
  };

  const openProject = (projectId: string) => {
    touchProject(projectId);
    setActiveProjectId(projectId);
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setDraftName("");
  };

  const deleteProject = () => {
    if (!deleteCandidate || deleteCandidate.id === "default") return;
    setProjects((current) => current.filter((item) => item.id !== deleteCandidate.id));
    void deleteCanvasProjectData(deleteCandidate.id);
    setDeleteCandidate(null);
  };

  const createProject = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const now = Date.now();
    const project: CanvasProject = {
      id: createProjectId(),
      name: draftName.trim() || `未命名画布 ${projects.length + 1}`,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((current) => [project, ...current]);
    setActiveProjectId(project.id);
    closeCreate();
  };

  if (activeProject) {
    return (
      <CanvasModeWorkspace
        key={activeProject.id}
        darkMode={darkMode}
        active={active}
        canvasId={activeProject.id}
        canvasName={activeProject.name}
        onBack={() => {
          touchProject(activeProject.id);
          setActiveProjectId(null);
        }}
      />
    );
  }

  return (
    <section className={styles.library} aria-label="我的画布">
      <div className={styles.libraryContent}>
        <div className={styles.libraryToolbar}>
          <div>
            <h1>最近画布<span>{projects.length}</span></h1>
            <p><Clock3 size={11} />按最近使用排序</p>
          </div>
          <label className={styles.librarySearch}><Search size={15} /><input type="search" aria-label="搜索画布" placeholder="搜索画布…" value={search} onChange={event => setSearch(event.target.value)} /></label>
        </div>

        <div className={styles.projectGrid}>
          {!search.trim() && <button type="button" className={styles.newProjectCard} onClick={() => setCreateOpen(true)}><span className={styles.newProjectIcon}><Plus size={23} strokeWidth={1.6} /></span><strong>创建新的画布</strong><small>从空白画布开始创作</small></button>}
          {visibleProjects.map((project) => (
            <article
              key={project.id}
              className={`${styles.projectCard} group`}
            >
              <button type="button" onClick={() => openProject(project.id)} className={styles.openProject} aria-label={`打开${project.name}`}>
                <CanvasPreview canvasId={project.id} revision={`${project.updatedAt}:${coverRevision}`} active={active} />
                <span className={styles.projectInfo}>
                  <span className={styles.projectIcon}>{project.id === "default" ? <Sparkles size={16} /> : <Layers3 size={16} />}</span>
                  <span className={styles.projectCopy}>
                    <strong className={styles.projectName} title={project.name}>{project.name}</strong>
                    <span className={styles.projectDate}><Clock3 size={12} /><time dateTime={new Date(project.updatedAt).toISOString()}>更新于 {formatUpdatedAt(project.updatedAt)}</time></span>
                  </span>
                  <span className={styles.projectArrow} aria-hidden="true"><ArrowRight size={15} /></span>
                </span>
              </button>
              {project.id !== "default" ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setDeleteCandidate(project);
                  }}
                  className={styles.deleteProject}
                  aria-label={`删除${project.name}`}
                  title={`删除${project.name}`}
                >
                  <Trash2 size={14} />
                </button>
              ) : null}
            </article>
          ))}
        </div>
        {!visibleProjects.length && <p className={styles.noProjects}>没有找到“{search}”，试试其他画布名称。</p>}
      </div>

      {createOpen ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/58 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-canvas-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCreate();
          }}
        >
          <form onSubmit={createProject} className={`${styles.createDialog} w-full max-w-[440px] overflow-hidden rounded-[8px] border shadow-[0_30px_80px_rgba(0,0,0,.35)] ${darkMode ? "border-white/12 bg-[#23262c] text-white" : "border-[#dfe5ed] bg-white text-[#172033]"}`}>
            <div className={`flex items-center justify-between border-b px-5 py-4 ${darkMode ? "border-white/8" : "border-[#e6ebf1]"}`}>
              <div>
                <h2 id="new-canvas-title" className="text-base font-black">新建画布</h2>
                <p className={`mt-1 text-xs ${darkMode ? "text-white/42" : "text-[#7b8796]"}`}>创建后会进入独立的无限画布。</p>
              </div>
              <button type="button" onClick={closeCreate} className={`flex h-8 w-8 items-center justify-center rounded-[6px] transition ${darkMode ? "text-white/48 hover:bg-white/8 hover:text-white" : "text-[#7b8796] hover:bg-[#f1f4f8] hover:text-[#172033]"}`} title="关闭">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-5">
              <label htmlFor="canvas-name" className={`mb-2 block text-xs font-black ${darkMode ? "text-white/62" : "text-[#4c596b]"}`}>画布名称</label>
              <input
                ref={inputRef}
                id="canvas-name"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                placeholder={`未命名画布 ${projects.length + 1}`}
                maxLength={40}
                className={`h-11 w-full rounded-[7px] border px-3.5 text-sm outline-none transition focus:border-[#9fbd38] focus:ring-2 focus:ring-[#c7f64a]/15 ${darkMode ? "border-white/10 bg-[#18191d] text-white placeholder:text-white/24" : "border-[#dbdce2] bg-white text-[#18181b] placeholder:text-[#8b8d96]"}`}
              />
            </div>
            <div className={`flex justify-end gap-2 border-t px-5 py-4 ${darkMode ? "border-white/8 bg-white/[.025]" : "border-[#e6ebf1] bg-[#fafbfd]"}`}>
              <button type="button" onClick={closeCreate} className={`h-10 rounded-[7px] border px-4 text-sm font-bold transition ${darkMode ? "border-white/10 text-white/62 hover:bg-white/7 hover:text-white" : "border-[#dbe2ea] text-[#596679] hover:bg-white"}`}>取消</button>
              <button type="submit" className="h-10 rounded-[7px] bg-[#c7f64a] px-5 text-sm font-black text-[#18181b] transition hover:bg-[#d2ff5a]">创建并进入</button>
            </div>
          </form>
        </div>
      ) : null}

      {deleteCandidate ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/58 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-canvas-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDeleteCandidate(null);
          }}
        >
          <div className={`w-full max-w-[420px] overflow-hidden rounded-[8px] border shadow-[0_30px_80px_rgba(0,0,0,.35)] ${darkMode ? "border-white/12 bg-[#23262c] text-white" : "border-[#dfe5ed] bg-white text-[#172033]"}`}>
            <div className="px-5 pb-4 pt-5">
              <span className={`mb-4 flex h-10 w-10 items-center justify-center rounded-[7px] ${darkMode ? "bg-[#ef4444]/14 text-[#ff7474]" : "bg-[#fff0f0] text-[#dc3f3f]"}`}>
                <Trash2 className="h-4 w-4" />
              </span>
              <h2 id="delete-canvas-title" className="text-base font-black">删除“{deleteCandidate.name}”</h2>
              <p className={`mt-2 text-sm leading-6 ${darkMode ? "text-white/48" : "text-[#6f7b8d]"}`}>该画布中的节点、素材与连线都会从本机删除，此操作无法撤销。</p>
            </div>
            <div className={`flex justify-end gap-2 border-t px-5 py-4 ${darkMode ? "border-white/8 bg-white/[.025]" : "border-[#e6ebf1] bg-[#fafbfd]"}`}>
              <button type="button" onClick={() => setDeleteCandidate(null)} className={`h-10 rounded-[7px] border px-4 text-sm font-bold transition ${darkMode ? "border-white/10 text-white/62 hover:bg-white/7 hover:text-white" : "border-[#dbe2ea] text-[#596679] hover:bg-white"}`}>取消</button>
              <button type="button" onClick={deleteProject} className="h-10 rounded-[7px] bg-[#dc3f3f] px-5 text-sm font-black text-white transition hover:bg-[#c73333]">确认删除</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
