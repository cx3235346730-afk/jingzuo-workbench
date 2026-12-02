"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import styles from "./cinematic-home.module.css";
import { StudioSiteHeader } from "./studio-site-header";
import { FeatureShowcase } from "./feature-showcase";
import { editorialMotionScope, SpotlightLink, useEditorialMotion } from "./editorial-motion";

const films = [
  { title: "不止想象", subtitle: "BEYOND IMAGINATION", category: "科幻叙事", name: "星际之间", file: "hero-video-1-720p.mp4" },
  { title: "细节，自有力量", subtitle: "POWER IN EVERY DETAIL", category: "产品美学", name: "时间的艺术", file: "hero-video-3-720p.mp4" },
  { title: "让灵感有形", subtitle: "IDEAS INTO REALITY", category: "品牌影像", name: "气息的形状", file: "hero-video-2-720p.mp4" },
  { title: "向前，不设限", subtitle: "NEVER STOP EXPLORING", category: "速度与激情", name: "即刻出发", file: "hero-video-4-720p.mp4" },
  { title: "创意，无界", subtitle: "CREATE WITHOUT LIMITS", category: "空间想象", name: "四季之间", file: "hero-video-5-720p.mp4" },
];

export function CinematicHome() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [heroVisible, setHeroVisible] = useState(true);
  const [preview, setPreview] = useState<number | null>(null);
  const heroRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLElement>(null);
  useEditorialMotion(pageRef);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const previewPlayer = useRef<HTMLVideoElement>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  const players = useRef<(HTMLVideoElement | null)[]>([]);
  const film = films[active];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight - 100);
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.intersectionRatio >= 0.25), { threshold: 0.25 });
    if (heroRef.current) observer.observe(heroRef.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => { observer.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);

  useEffect(() => {
    const dialog = previewDialog.current;
    if (preview !== null) {
      previewTrigger.current = document.activeElement as HTMLElement;
      dialog?.showModal();
      previewPlayer.current?.play().catch(() => {});
    } else {
      previewPlayer.current?.pause();
      dialog?.close();
      previewTrigger.current?.focus();
    }
  }, [preview]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) players.current[0]?.pause();
    const onChange = () => { if (reducedMotion.matches) setPaused(true); };
    onChange();
    reducedMotion.addEventListener("change", onChange);
    return () => reducedMotion.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    players.current.forEach((player, index) => {
      if (!player) return;
      player.muted = muted;
      if (index !== active || paused || !heroVisible || preview !== null || document.hidden) player.pause();
      else player.play().catch(() => setPaused(true));
    });
    const onVisibility = () => {
      const player = players.current[active];
      if (!player) return;
      if (document.hidden) player.pause();
      else if (!paused && heroVisible && preview === null) player.play().catch(() => setPaused(true));
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active, paused, muted, heroVisible, preview]);

  function selectFilm(index: number) {
    if (index === active) return;
    const player = players.current[index];
    if (player) player.currentTime = 0;
    setProgress(0);
    setFailed(false);
    setActive(index);
  }

  return (
    <main ref={pageRef} className={`${styles.page} ${editorialMotionScope}`}>
      <a className={styles.skipLink} href="#selected-films">跳转到精选影像</a>
      <section ref={heroRef} className={styles.hero} aria-label="内部工作台影像首页">
        <div className={styles.media} aria-hidden="true">
          {films.map((item, index) => (
            <video
              key={item.file}
              ref={(element) => { players.current[index] = element; }}
              className={`${styles.video} ${index === active ? styles.activeVideo : ""}`}
              src={`/videos/cinematic/${item.file}`}
              muted={muted}
              playsInline
              preload={index === 0 ? "auto" : "metadata"}
              onTimeUpdate={(event) => {
                if (index === active && event.currentTarget.duration) {
                  setProgress(event.currentTarget.currentTime / event.currentTarget.duration);
                }
              }}
              onEnded={() => { if (index === active) selectFilm((active + 1) % films.length); }}
              onError={() => { if (index === active) { setFailed(true); setPaused(true); } }}
            />
          ))}
        </div>
        <div className={styles.shade} />
        <StudioSiteHeader
          transparent={!scrolled}
          primaryAction={<Link href="/?view=home" className={styles.headerAction}>让想象成为下一幕 <ArrowUpRight size={18} aria-hidden="true" /></Link>}
        />
        <div className={styles.center} key={active}>
          <p className={styles.eyebrow}>A NEW VISION OF CREATION</p>
          <h1>{film.title}</h1>
          <p className={styles.tagline}>{film.subtitle}</p>
        </div>
        <div className={styles.sideLabel}>IMAGINATION IN MOTION — 2026</div>
        <div className={styles.bottom}>
          <div className={styles.filmInfo}>
            <span className={styles.filmNumber}>0{active + 1}<span> / 05</span></span>
            <div><p>{film.name}</p><span>{film.category} · AI CREATIVE FILM</span></div>
          </div>
          <div className={styles.switcher} aria-label="选择背景视频">
            {films.map((item, index) => <button key={item.file} aria-label={`播放${item.name}`} aria-pressed={active === index} className={active === index ? styles.selected : ""} onClick={() => selectFilm(index)}><span>0{index + 1}</span><span className={styles.track}>{active === index && <progress max={1} value={progress} />}</span></button>)}
          </div>
          <div className={styles.controls}>
            <button aria-label={muted ? "开启声音" : "静音"} onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
            <button aria-label={paused ? "播放背景视频" : "暂停背景视频"} onClick={() => setPaused(!paused)}>{paused ? <Play size={17} /> : <Pause size={17} />}</button>
          </div>
        </div>
        {failed && <p className={styles.error} role="status">这段影像暂时无法播放，请选择其他视频。</p>}
      </section>
      <FeatureShowcase featureId="image" ambientVideo compactLayout />
      <section id="selected-films" className={styles.editorial} aria-labelledby="films-heading">
        <div className={styles.sectionIntro}><span>SELECTED FILMS / 01—05</span><h2 id="films-heading" data-reveal="title">想象，正在发生。</h2><p data-reveal="rise" data-reveal-delay="1">从遥远星际，到日常的一束光。<br />用影像，让每个创意被看见。</p></div>
        <div className={styles.filmGrid}>{films.map((item, index) => <button key={item.file} className={styles.filmCard} data-reveal="rise" data-reveal-delay={index} onClick={() => setPreview(index)} aria-label={`观看完整影像：${item.name}`}>
          <div className={styles.filmThumb}><video src={`/videos/cinematic/${item.file}#t=0.5`} muted playsInline preload="metadata" aria-hidden="true" /><span className={styles.playBadge}><Play size={20} fill="currentColor" /></span><span className={styles.filmCategory}>{item.category}</span></div>
          <div className={styles.filmCaption}><span>0{index + 1}</span><h3>{item.name}</h3><ArrowUpRight size={19} /></div>
        </button>)}</div>
      </section>
      <section className={styles.toolsSection} aria-labelledby="create-heading">
        <div className={styles.toolsIntro}><span>FROM VISION TO CREATION</span><h2 id="create-heading" data-reveal="title">你的下一幕，<br />从这里开始。</h2><p data-reveal="rise" data-reveal-delay="1">把灵感交给创作，把时间留给想象。</p><Link href="/?view=home">进入创作工作台 <ArrowUpRight size={20} /></Link></div>
        <div className={styles.toolList}>{[{title:"商品视觉",text:"从产品图到品牌画面",view:"image"},{title:"动态影像",text:"让静态灵感自由生长",view:"video"},{title:"自由画布",text:"把想法连接成新的可能",view:"canvas"},{title:"作品资料库",text:"为每一次创作留存灵感",view:"library"}].map((item,index)=><SpotlightLink key={item.view} href={`/?view=${item.view}`} delay={index}><span>0{index+1}</span><div><h3>{item.title}</h3><p>{item.text}</p></div><ArrowUpRight size={24} /></SpotlightLink>)}</div>
      </section>
      <footer className={styles.footer}><div className={styles.footerTop}><Link href="/" className={styles.footerWordmark}>内部工作台<span>INTERNAL WORKBENCH</span></Link><p>CREATE<br />WITHOUT LIMITS.</p><Link href="/?newChat=1" className={styles.footerAction}>开启下一次创作 <ArrowUpRight size={20} /></Link></div><div className={styles.footerBottom}><span>© {new Date().getFullYear()} 内部工作台</span><span>让创意自由发生，让想象成为现实。</span><a href="#">回到顶部 ↑</a></div></footer>
      <dialog ref={previewDialog} className={styles.previewDialog} aria-label={preview !== null ? `${films[preview].name}完整影像` : "完整影像"} onCancel={() => setPreview(null)} onClick={event => { if (event.target === event.currentTarget) setPreview(null); }}>
        {preview !== null && <div><div className={styles.previewHeader}><span>0{preview+1} / {films[preview].name}</span><button aria-label="关闭影像预览" onClick={() => setPreview(null)}><X size={22} /></button></div><video ref={previewPlayer} key={preview} src={`/videos/cinematic/${films[preview].file}`} controls playsInline /><p>{films[preview].category} · 内部工作台</p></div>}
      </dialog>
    </main>
  );
}
