"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, Grid2X2, List, Search, Star, X } from "lucide-react";
import { caseCategoryLabels, featuredCases, generationCases, type CaseCategory, type GenerationCase } from "@/lib/portfolio/generation-cases";
import { distributeCaseColumns } from "@/lib/portfolio/case-columns";
import styles from "./studio-image-case-library.module.css";

const categoryOrder: CaseCategory[] = ["creative", "detail", "commerce", "product", "fabric", "fashion"];
const categories = categoryOrder.map(id => ({ id, label: caseCategoryLabels[id], count: generationCases.filter(item => item.category === id).length }));
const featuredIds = new Set(featuredCases.map(item => item.id));
const groups = categoryOrder.map(category => generationCases.filter(item => item.category === category && !featuredIds.has(item.id)));
const orderedCases = [...featuredCases, ...Array.from({ length: Math.max(...groups.map(group => group.length)) }, (_, index) => groups.flatMap(group => group[index] ? [group[index]] : [])).flat()];

function subscribeColumns(listener: () => void) {
  const breakpoints = [window.matchMedia("(min-width: 700px)"), window.matchMedia("(min-width: 1100px)")];
  breakpoints.forEach(query => query.addEventListener("change", listener));
  return () => breakpoints.forEach(query => query.removeEventListener("change", listener));
}
function getColumns() { return window.matchMedia("(min-width: 1100px)").matches ? 4 : window.matchMedia("(min-width: 700px)").matches ? 3 : 2; }
function getServerColumns() { return 4; }

function CaseImage({ work }: { work: GenerationCase }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p className={styles.imageError} role="alert">图片暂时无法显示。<a href={work.original} target="_blank" rel="noreferrer">打开原图</a></p> : <Image src={work.preview} alt={`${work.title}完整图片案例`} width={work.width} height={work.height} unoptimized loading="eager" onError={() => setFailed(true)} />;
}

function CaseThumbnail({ work }: { work: GenerationCase }) {
  const long = work.height * 9 > work.width * 16;
  const viewport = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const animation = useRef<Animation | null>(null);
  const resize = useRef<ResizeObserver | null>(null);
  const hovered = useRef(false);
  const stop = () => {
    hovered.current = false;
    animation.current?.cancel();
    animation.current = null;
    resize.current?.disconnect();
    resize.current = null;
  };
  const play = () => {
    const frame = viewport.current;
    const media = image.current;
    if (!hovered.current || !frame || !media?.complete || !media.naturalWidth) return;
    animation.current?.cancel();
    const distance = media.getBoundingClientRect().height - frame.clientHeight;
    if (distance <= 0) return;
    animation.current = media.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${distance}px)` }], { duration: Math.max(1800, distance / 36 * 1000), easing: "linear", fill: "forwards" });
  };
  useEffect(() => () => { animation.current?.cancel(); resize.current?.disconnect(); }, []);
  return <div ref={viewport} className={styles.cover} data-long-preview={long} onPointerEnter={event => {
    if (!long || event.pointerType === "touch" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || viewport.current?.closest(".studio-reduce-motion")) return;
    hovered.current = true;
    play();
    resize.current?.disconnect();
    resize.current = new ResizeObserver(play);
    resize.current.observe(viewport.current!);
  }} onPointerLeave={stop}>
    <Image ref={image} src={work.preview} alt={`${work.categoryLabel}案例 ${work.number}`} width={work.width} height={work.height} unoptimized sizes="(max-width: 699px) 50vw, (max-width: 1099px) 33vw, 25vw" onLoad={play} />
    <span className={styles.openHint} aria-hidden="true"><ArrowUpRight size={20} /></span>
    {long && <span className={styles.longImage}>长图 · 悬停预览</span>}
  </div>;
}

export function StudioImageCaseLibrary({ favorites, onToggleFavorite, variant = "library" }: { favorites: string[]; onToggleFavorite: (id: string) => void; variant?: "library" | "inspiration" }) {
  const columnCount = useSyncExternalStore(subscribeColumns, getColumns, getServerColumns);
  const pageSize = 70;
  const dialogTitleId = useId();
  const [category, setCategory] = useState<"all" | CaseCategory>("all");
  const [search, setSearch] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [listView, setListView] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [geometry, setGeometry] = useState({ columnWidth: 240, captionHeight: 52, rowGap: 16 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const query = search.trim().toLowerCase();
  const base = category === "all" ? orderedCases : generationCases.filter(item => item.category === category);
  const filtered = base.filter(item => (!favoritesOnly || favorites.includes(`case:${item.id}`)) && `${item.title} ${item.categoryLabel} ${item.number} ${item.id}`.toLowerCase().includes(query));
  const visible = filtered.slice(0, limit);
  const selected = selectedId ? filtered.find(item => item.id === selectedId) : undefined;
  const selectedIndex = selected ? filtered.indexOf(selected) : -1;
  const isOpen = Boolean(selected);
  const hasMore = visible.length < filtered.length;
  const columns = distributeCaseColumns(visible, { ...geometry, columnCount });

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || listView) return;
    const observer = new ResizeObserver(() => {
      const gridStyle = getComputedStyle(grid);
      const column = grid.firstElementChild;
      const caption = grid.querySelector<HTMLElement>("[data-case-caption]");
      const columnWidth = (grid.clientWidth - (columnCount - 1) * parseFloat(gridStyle.columnGap)) / columnCount;
      const captionHeight = caption?.getBoundingClientRect().height ?? 52;
      const rowGap = column ? parseFloat(getComputedStyle(column).rowGap) : 16;
      setGeometry(previous => Math.abs(previous.columnWidth - columnWidth) < 0.1 && Math.abs(previous.captionHeight - captionHeight) < 0.1 && previous.rowGap === rowGap ? previous : { columnWidth, captionHeight, rowGap });
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [columnCount, listView]);

  useEffect(() => {
    if (!hasMore || isOpen || !loadMoreRef.current) return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (!active || !entries.some(entry => entry.isIntersecting)) return;
      // Append once while approaching the bottom; existing cards keep their columns.
      observer.disconnect();
      setLimit(value => Math.min(value + pageSize, filtered.length));
    }, { rootMargin: `0px 0px ${Math.max(640, window.innerHeight)}px 0px`, threshold: 0 });
    observer.observe(loadMoreRef.current);
    return () => { active = false; observer.disconnect(); };
  }, [hasMore, limit, filtered.length, isOpen]);

  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => { dialog.close(); document.body.style.overflow = previousOverflow; trigger?.focus({ preventScroll: true }); };
  }, [isOpen]);

  function openCase(work: GenerationCase) { triggerRef.current = document.activeElement as HTMLElement; setSelectedId(work.id); }
  function toggleCaseFavorite(work: GenerationCase) {
    const key = `case:${work.id}`;
    if (favoritesOnly && selectedId === work.id && favorites.includes(key)) setSelectedId(null);
    onToggleFavorite(key);
  }
  function step(direction: number) {
    const next = filtered[selectedIndex + direction];
    if (!next) return;
    setSelectedId(next.id);
    imageRef.current?.scrollTo({ top: 0 });
    bodyRef.current?.scrollTo({ top: 0 });
  }
  function clearFilters() { setCategory("all"); setSearch(""); setFavoritesOnly(false); setLimit(pageSize); }

  const renderCase = (work: GenerationCase) => <article key={work.id} data-case-id={work.id} className={styles.card}>
    <button type="button" className={styles.openCase} aria-label={`查看图片案例：${work.title}`} onClick={() => openCase(work)}>
      <CaseThumbnail work={work} />
      <div className={styles.caption} data-case-caption><h2>{work.title}</h2><span>{work.categoryLabel}<small>#{work.number}</small></span></div>
    </button>
    <button type="button" className={styles.favorite} aria-label={`${favorites.includes(`case:${work.id}`) ? "取消收藏" : "收藏"}图片案例：${work.title}`} aria-pressed={favorites.includes(`case:${work.id}`)} onClick={() => toggleCaseFavorite(work)}><Star size={16} /></button>
  </article>;

  return <section className={`${styles.library} ${variant === "inspiration" ? styles.inspiration : ""}`} aria-label={variant === "inspiration" ? "灵感图片案例" : "图片案例资料库"}>
    {variant !== "inspiration" && <div className={styles.intro}><p>六个创作方向，从视觉构想到完整呈现。</p></div>}
    <div className={styles.categories} role="group" aria-label={variant === "inspiration" ? "灵感图片案例分类" : "图片案例分类"}>
      <button type="button" aria-pressed={category === "all"} onClick={() => { setCategory("all"); setLimit(pageSize); }}>全部案例<span>{generationCases.length}</span></button>
      {categories.map(item => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => { setCategory(item.id); setLimit(pageSize); }}>{item.label}<span>{item.count}</span></button>)}
    </div>
    <div className={styles.toolbar}>
      <p role="status" aria-live="polite">{category === "all" ? "全部案例" : caseCategoryLabels[category]}<span>显示 {visible.length} / {filtered.length} 张{favoritesOnly ? " · 已收藏" : ""}</span></p>
      <div className={styles.actions}>
        <label className={styles.search}><Search size={16} /><span className={styles.srOnly}>{variant === "inspiration" ? "搜索灵感图片案例" : "搜索图片案例"}</span><input type="search" placeholder="搜索分类、标题或编号" value={search} onChange={event => { setSearch(event.target.value); setLimit(pageSize); }} /></label>
        <button type="button" className={styles.iconButton} aria-label="只看收藏的图片案例" aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(value => !value); setLimit(pageSize); }}><Star size={17} /></button>
        <button type="button" className={styles.iconButton} aria-label={listView ? "图片案例切换网格视图" : "图片案例切换列表视图"} onClick={() => setListView(value => !value)}>{listView ? <Grid2X2 size={17} /> : <List size={17} />}</button>
      </div>
    </div>
    <div ref={gridRef} className={`${styles.grid} ${listView ? styles.list : ""}`} data-case-columns={listView ? 1 : columnCount}>
      {listView ? visible.map(renderCase) : columns.map((items, column) => <div key={column} className={styles.column}>{items.map(renderCase)}</div>)}
    </div>
    {!filtered.length && <div className={styles.empty}><Search size={26} /><h2>没有找到匹配的图片案例</h2><p>调整分类、收藏条件或搜索关键词。</p><button type="button" className="studio-button secondary" onClick={clearFilters}>清除筛选 <ArrowRight size={16} /></button></div>}
    {filtered.length > 0 && <div ref={loadMoreRef} className={styles.more}>{hasMore ? <><p>继续向下滑动，加载更多图片</p><button type="button" className="studio-button secondary" onClick={() => setLimit(value => Math.min(value + pageSize, filtered.length))}>加载更多图片 <ArrowDown size={16} /><span>{visible.length} / {filtered.length}</span></button></> : <p role="status">已展示全部 {filtered.length} 张{category === "all" ? "图片" : caseCategoryLabels[category]}案例</p>}</div>}
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={dialogTitleId} onCancel={() => setSelectedId(null)} onClick={event => { if (event.target === event.currentTarget) setSelectedId(null); }} onKeyDown={event => { if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); } if (event.key === "ArrowRight") { event.preventDefault(); step(1); } }}>
      {selected && <>
        <div className={styles.dialogHeader}><span>{selected.categoryLabel} <small>/ #{selected.number}</small></span><div><button type="button" className={styles.iconButton} aria-label="上一个图片案例" disabled={selectedIndex === 0} onClick={() => step(-1)}><ArrowLeft size={18} /></button><span className={styles.position}>{selectedIndex + 1} / {filtered.length}</span><button type="button" className={styles.iconButton} aria-label="下一个图片案例" disabled={selectedIndex === filtered.length - 1} onClick={() => step(1)}><ArrowRight size={18} /></button><button autoFocus type="button" className={styles.iconButton} aria-label="关闭图片案例详情" onClick={() => setSelectedId(null)}><X size={20} /></button></div></div>
        <div className={styles.detailBody} ref={bodyRef}>
          <div className={styles.fullImage} ref={imageRef}><CaseImage key={selected.id} work={selected} /></div>
          <div className={styles.detailCopy}><span className={styles.detailLabel}>IMAGE REFERENCE</span><h2 id={dialogTitleId}>{selected.title}</h2><p>{selected.description}</p><dl><div><dt>案例分类</dt><dd>{selected.categoryLabel}</dd></div><div><dt>原图尺寸</dt><dd>{selected.width} × {selected.height}</dd></div><div><dt>原图大小</dt><dd>{(selected.bytes / 1024 / 1024).toFixed(1)} MB</dd></div></dl><a className="studio-button primary" href={selected.original} target="_blank" rel="noreferrer">查看完整原图 <ArrowUpRight size={16} /></a><a className="studio-button secondary" href={selected.original} download={`${selected.id}${selected.original.slice(selected.original.lastIndexOf("."))}`}><ArrowDownToLine size={16} />下载原图</a><button type="button" className="studio-button secondary" aria-pressed={favorites.includes(`case:${selected.id}`)} onClick={() => toggleCaseFavorite(selected)}><Star size={16} />{favorites.includes(`case:${selected.id}`) ? "已收藏此案例" : "收藏此案例"}</button><p className={styles.source}>公开版示例图。<a href={selected.sourceUrl} target="_blank" rel="noreferrer">查看来源 <ArrowUpRight size={12} /></a></p></div>
        </div>
      </>}
    </dialog>
  </section>;
}
