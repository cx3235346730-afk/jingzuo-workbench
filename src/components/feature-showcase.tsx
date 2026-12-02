"use client";

/* eslint-disable @next/next/no-img-element -- Imported, optimized local showcase assets. */
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, X, ZoomIn } from "lucide-react";
import styles from "./feature-showcase.module.css";

const asset = (name: string) => `/qingyehui/showcase/${name}`;
const videoCases = [
  { title: "海边风格", type: "配饰展示", index: 1 },
  { title: "旷野骑行", type: "创意叙事", index: 2 },
  { title: "雪山户外", type: "服饰带货", index: 3 },
];
const imageTools = [
  { title: "AI 换背景", index: 1, description: "保留画面中的主体，探索季节、环境与品牌氛围。用新的场景，讲述同一件产品的不同可能。", before: "forthpage-demo-img-1-1.webp", after: "forthpage-demo-img-1-3.webp" },
  { title: "AI 修图", index: 2, description: "围绕材质、边缘与光影打磨画面，让产品细节更清晰，让基础素材更适合后续展示。", before: "forthpage-demo-img-2-1.webp", after: "forthpage-demo-img-2-2.webp" },
  { title: "AI 换装", index: 3, description: "以人物参考与服饰素材组织穿搭展示，探索不同款式的视觉效果，为服装内容提供新的表达方向。", before: "forthpage-demo-img-3-1.webp", after: "forthpage-demo-img-3-2.webp" },
  { title: "AI 换脸", index: 4, description: "通过人物参考调整面部表现，观察身份特征与整体画面的匹配。人物素材使用前应确认本人同意与授权。", before: "forthpage-demo-img-4-1.webp", after: "forthpage-demo-img-4-2.webp" },
  { title: "AI 消除", index: 5, description: "减少画面中不需要的物体与背景干扰，让视觉重点重新回到主体。查看处理前后，理解构图如何变得更干净。", before: "forthpage-demo-img-5-1.webp", after: "forthpage-demo-img-5-2.webp" },
  { title: "AI 洗图", index: 6, description: "围绕参考画面重新梳理细节与视觉质感，探索同一主题的不同表达。处理不改变原素材的权利归属。", before: "forthpage-demo-img-6-1.webp", after: "forthpage-demo-img-6-2.webp" },
];
const detailCases = [
  { title: "航拍设备", category: "IMAGING / 影像器材", file: "example-1.webp" },
  { title: "轻薄笔记本", category: "COMPUTING / 数码产品", file: "example-2.webp" },
  { title: "智能腕表", category: "WEARABLE / 智能穿戴", file: "example-3.webp" },
];

function SourceCaption() {
  return <p className={styles.source}>青叶荟公开展示案例 · 素材已保存到本站本地，仅作功能与效果参考；实际可用工具以创作工作台为准。</p>;
}

export function FeatureShowcase({ featureId, ambientVideo = false, compactLayout = false }: { featureId: string; ambientVideo?: boolean; compactLayout?: boolean }) {
  const [videoIndex, setVideoIndex] = useState(0);
  const [toolIndex, setToolIndex] = useState(featureId === "retouch" ? 1 : 0);
  const [background, setBackground] = useState("forthpage-demo-img-1-3.webp");
  const [comparison, setComparison] = useState(50);
  const [comparisonRenderedWidth, setComparisonRenderedWidth] = useState(1600);
  const [preview, setPreview] = useState<number | null>(null);
  const [videoError, setVideoError] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const previewDialog = useRef<HTMLDialogElement>(null);
  const previewTrigger = useRef<HTMLElement | null>(null);
  const comparisonFrame = useRef<HTMLDivElement>(null);
  const dragPointer = useRef<number | null>(null);
  const sections = featureId === "image" ? ["video", "tools", "details"] : featureId === "video" ? ["video"] : featureId === "retouch" ? ["tools"] : featureId === "workflow" ? ["details"] : [];
  const activeCase = videoCases[videoIndex];
  const tool = imageTools[toolIndex];
  const after = toolIndex === 0 ? background : tool.after;
  const clipId = useId().replaceAll(":", "");
  const comparisonWidth = toolIndex === 2 ? 900 : 1600;
  const comparisonHeight = toolIndex === 2 ? 1200 : 900;
  const comparisonX = comparisonWidth * comparison / 100;
  const handleScale = comparisonWidth / comparisonRenderedWidth;

  const updateComparison = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width > 0) setComparison(Math.round(Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100))));
  };
  const startComparisonDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    if (event.pointerType === "mouse") event.preventDefault();
    dragPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateComparison(event);
  };
  const endComparisonDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragPointer.current !== event.pointerId) return;
    if (event.type === "pointerup") updateComparison(event);
    dragPointer.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  useEffect(() => {
    const frame = comparisonFrame.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setComparisonRenderedWidth(entry.contentRect.width);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const dialog = previewDialog.current;
    if (preview !== null) {
      previewTrigger.current = document.activeElement as HTMLElement;
      dialog?.showModal();
    } else {
      dialog?.close();
      previewTrigger.current?.focus();
    }
  }, [preview]);
  useEffect(() => {
    const video = player.current;
    if (!video) return;
    let visible = false;
    const syncPlayback = () => {
      if (!visible || document.hidden) video.pause();
      else if (ambientVideo) void video.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    });
    const onVisibility = syncPlayback;
    observer.observe(video);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { observer.disconnect(); video.pause(); document.removeEventListener("visibilitychange", onVisibility); };
  }, [videoIndex, ambientVideo]);

  if (!sections.length) return null;
  return <div className={`${styles.showcase} ${compactLayout ? styles.homeLayout : ""}`}>
    <nav className={styles.contents} aria-label="案例栏目">
      {sections.includes("video") && <a href="#showcase-video">01 / 带货与创意视频 <ArrowUpRight size={14} /></a>}
      {sections.includes("tools") && <a href="#showcase-tools">02 / 多种 AI 工具 <ArrowUpRight size={14} /></a>}
      {sections.includes("details") && <a href="#showcase-details">03 / 电商详情页 <ArrowUpRight size={14} /></a>}
    </nav>
    {sections.includes("video") && <section id="showcase-video" className={styles.videoSection} aria-labelledby="video-showcase-heading">
      <div className={styles.sectionHead}><div><span>PRODUCT IN MOTION / 01</span><h2 id="video-showcase-heading" data-reveal="title">带货 / 创意视频</h2></div><p data-reveal="rise" data-reveal-delay="1">上传产品图片，将静态素材延展成动态内容。种草、介绍、展示、模仿与广告，不同表达，都从清晰的产品与镜头方向开始。</p></div>
      <div className={styles.videoStage} data-reveal="rise" data-reveal-delay="1">
        <div className={styles.videoMain}>
          <video
            ref={player}
            key={activeCase.index}
            src={asset(`video-feature-demo-${activeCase.index}-720p.mp4#t=0.15`)}
            className={ambientVideo ? styles.ambientVideo : undefined}
            controls={!ambientVideo}
            autoPlay={ambientVideo}
            muted={ambientVideo}
            disablePictureInPicture={ambientVideo}
            disableRemotePlayback={ambientVideo}
            tabIndex={ambientVideo ? -1 : undefined}
            playsInline
            preload="metadata"
            onEnded={() => {
              if (!ambientVideo) return;
              setVideoIndex(index => (index + 1) % videoCases.length);
              setVideoError(false);
            }}
            onError={() => setVideoError(true)}
            aria-label={`${activeCase.title}案例成片`}
          />
          <div className={styles.videoCaption}><span>0{videoIndex + 1} / {activeCase.type}</span><h3>{activeCase.title}</h3><span>REFERENCE FILM</span></div>{videoError && <p role="alert">此案例暂时无法播放，请切换其他案例。</p>}
        </div>
        <aside className={styles.referencePanel} aria-label="此成片的参考素材"><span>THE INGREDIENTS</span><h3>三份素材，<br />一个新故事。</h3>{["主体", "人物", "场景"].map((label, i) => <figure key={`${activeCase.index}-${label}`}><img src={asset(`video-feature-composition-${activeCase.index}-${i + 1}.webp`)} alt={`${activeCase.title}${label}参考图`} loading="lazy" /><figcaption><span>0{i + 1}</span>{label}参考</figcaption></figure>)}</aside>
      </div>
      <div className={styles.caseSwitch} data-reveal="rise" data-reveal-delay="2" aria-label="选择视频案例">{videoCases.map((item, i) => <button key={item.index} aria-pressed={i === videoIndex} onClick={() => { player.current?.pause(); setVideoIndex(i); setVideoError(false); }}><span>0{i + 1}</span><strong>{item.title}</strong><small>{item.type}</small>{i === videoIndex ? <Check size={16} /> : <ArrowUpRight size={16} />}</button>)}</div>
      <div className={styles.sectionFoot}><SourceCaption /><Link href="/?view=video&workspace=1">用自己的素材开始创作 <ArrowUpRight size={17} /></Link></div>
    </section>}
    {sections.includes("tools") && <section id="showcase-tools" className={styles.toolSection} aria-labelledby="tool-showcase-heading">
      <div className={styles.sectionHead}><div><span>IMAGE, REIMAGINED / 02</span><h2 id="tool-showcase-heading" data-reveal="title">多种 AI 工具</h2></div><p data-reveal="rise" data-reveal-delay="1">从更换背景，到材质精修；从服饰展示，到清理画面。把不同的视觉问题拆开，用合适的方式处理，让创意不止于一种结果。</p></div>
      <div className={styles.toolLayout}>
        <div className={styles.toolIndex} data-reveal="rise" aria-label="AI 工具案例类别">{imageTools.map((item, i) => <button key={item.title} aria-pressed={toolIndex === i} onClick={() => { setToolIndex(i); setComparison(50); }}><span>0{i + 1}</span>{item.title}<ArrowUpRight size={16} /></button>)}<p>展示原站案例，不表示本站已接入全部六项功能。</p></div>
        <div className={styles.toolDisplay} data-reveal="rise" data-reveal-delay="1"><div ref={comparisonFrame} className={`${styles.comparison} ${toolIndex === 2 ? styles.portraitComparison : ""}`} role="group" aria-label="按住图片左右拖动，查看处理前后对比" onPointerDown={startComparisonDrag} onPointerMove={event => { if (dragPointer.current === event.pointerId) updateComparison(event); }} onPointerUp={endComparisonDrag} onPointerCancel={endComparisonDrag} onLostPointerCapture={event => { if (dragPointer.current === event.pointerId) dragPointer.current = null; }}>
          <svg viewBox={`0 0 ${comparisonWidth} ${comparisonHeight}`} role="img" aria-label={`${tool.title}处理前后案例对比`}>
            <defs><clipPath id={clipId}><rect x={0} y={0} width={comparisonX} height={comparisonHeight} /></clipPath></defs>
            <image href={asset(after)} width={comparisonWidth} height={comparisonHeight} preserveAspectRatio="xMidYMid meet" />
            <image href={asset(tool.before)} width={comparisonWidth} height={comparisonHeight} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${clipId})`} />
            <line x1={comparisonX} x2={comparisonX} y1={0} y2={comparisonHeight} className={styles.comparisonLine} />
            <circle cx={comparisonX} cy={comparisonHeight / 2} r={23 * handleScale} className={styles.comparisonHandle} /><text x={comparisonX} y={comparisonHeight / 2} dy=".32em" fontSize={25 * handleScale} textAnchor="middle" className={styles.handleText}>↔</text>
          </svg><span className={styles.beforeTag}>BEFORE</span><span className={styles.afterTag}>AFTER</span>
        </div><label className={styles.compareControl}><span>按住图片左右拖动对比</span><input type="range" min={0} max={100} value={comparison} onChange={event => setComparison(Number(event.target.value))} aria-label={`${tool.title}前后对比位置`} /></label>
          <div className={styles.toolDescription}><h3>{tool.title}</h3><p>{tool.description}</p></div>
          {toolIndex === 0 && <div className={styles.sceneChoices} aria-label="背景案例选择">{[{ file: "forthpage-demo-img-1-3.webp", label: "春暖花开" }, { file: "forthpage-demo-img-1-4.webp", label: "夏日海滩" }, { file: "forthpage-demo-img-1-2.webp", label: "雪山冬日" }].map(scene => <button key={scene.file} aria-pressed={background === scene.file} onClick={() => setBackground(scene.file)}><img src={asset(scene.file)} alt="" loading="lazy" /><span>{scene.label}</span>{background === scene.file && <Check size={13} />}</button>)}</div>}
        </div>
      </div>
      <div className={styles.sectionFoot}><SourceCaption /><Link href="/?view=retouch&workspace=1">打开本站产品精修 <ArrowUpRight size={17} /></Link></div>
    </section>}
    {sections.includes("details") && <section id="showcase-details" className={styles.detailSection} aria-labelledby="detail-showcase-heading">
      <div className={styles.sectionHead}><div><span>FROM PRODUCT TO PAGE / 03</span><h2 id="detail-showcase-heading" data-reveal="title">电商详情页配套<br />一键生成</h2></div><p data-reveal="rise" data-reveal-delay="1">用一张或多张产品白底图作为起点，把主图、卖点与使用场景组织成配套的详情内容。面向不同品类，建立统一的画面风格与清晰的信息层级。</p></div>
      <div className={styles.productStrip} data-reveal="rise"><div><span>ACROSS CATEGORIES</span><h3>不同品类，同样值得好设计。</h3><p>从数码、穿戴，到生活与家居。将产品信息转化为直观的视觉内容。</p></div><div aria-label="原站产品示例">{[1,2,3,4,5].map(i => <img key={i} src={asset(`detail-product-${i}.webp`)} alt={`产品示例 ${i}`} loading="lazy" />)}</div></div>
      <div className={styles.detailGrid}>{detailCases.map((item, i) => <button key={item.file} className={styles.detailCard} data-reveal="rise" data-reveal-delay={i} onClick={() => setPreview(i)} aria-label={`查看${item.title}完整详情长图`}><div className={styles.longThumb}><img src={asset(item.file)} alt={`${item.title}详情页案例`} loading="lazy" /><span><ZoomIn size={17} />查看完整长图</span></div><div className={styles.detailCaption}><span>0{i + 1}</span><div><h3>{item.title}</h3><p>{item.category}</p></div><ArrowUpRight size={20} /></div></button>)}</div>
      <div className={styles.detailLogic} data-reveal="rise">{[{ title: "先呈现产品", text: "让主视觉传达品类、质感和第一印象。" }, { title: "再解释卖点", text: "用细节、场景与信息图回答购买前的问题。" }, { title: "最后形成整套", text: "统一配色与表达，串联成完整的视觉逻辑。" }].map(item => <article key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
      <div className={styles.sectionFoot}><SourceCaption /><Link href="/?view=workflow&workspace=1">开始规划自己的成套内容 <ArrowUpRight size={17} /></Link></div>
      <dialog ref={previewDialog} className={styles.preview} aria-label={preview !== null ? `${detailCases[preview].title}完整详情长图` : "完整详情长图"} onCancel={() => setPreview(null)} onClick={event => { if (event.target === event.currentTarget) setPreview(null); }}>
        {preview !== null && <><div className={styles.previewHeader}><span>{detailCases[preview].title} / 完整参考长图</span><button aria-label="关闭长图预览" onClick={() => setPreview(null)}><X size={22} /></button></div><div className={styles.previewBody} key={preview}><img src={asset(detailCases[preview].file)} alt={`${detailCases[preview].title}完整详情页`} /><p>青叶荟公开案例，仅作设计参考；图中品牌、规格与宣传内容不代表本站产品承诺。</p></div></>}
      </dialog>
    </section>}
  </div>;
}
