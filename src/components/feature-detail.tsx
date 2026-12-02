/* eslint-disable @next/next/no-img-element -- Local reference images retain their native dimensions. */
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Plus } from "lucide-react";
import { featureDetails, type FeatureDetail } from "@/lib/feature-details";
import { StudioBrandMark } from "./studio-brand-mark";
import { FeatureShowcase } from "./feature-showcase";
import styles from "./feature-detail.module.css";

export function FeatureDetailPage({ feature }: { feature: FeatureDetail }) {
  const creationHref = `/?view=${feature.id}&workspace=1`;
  return <div className={styles.page}>
    <a href="#feature-content" className={styles.skip}>跳转到功能介绍</a>
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="内部工作台首页"><StudioBrandMark /><span>内部工作台<small>INTERNAL WORKBENCH</small></span></Link>
      <nav aria-label="功能导航"><Link href="/">首页</Link>{featureDetails.map(item => <Link key={item.id} href={`/features/${item.id}`} aria-current={item.id === feature.id ? "page" : undefined}>{item.name}</Link>)}</nav>
      <Link href={creationHref} className={styles.headerAction}>进入创作 <ArrowUpRight size={16} /></Link>
    </header>
    <main id="feature-content">
      <section className={styles.intro} aria-labelledby="feature-heading">
        <div className={styles.breadcrumb}><Link href="/">首页</Link><span>/</span><span>{feature.name}</span></div>
        <div className={styles.introGrid}><div><span className={styles.eyebrow}>{feature.english} / INTERNAL WORKBENCH</span><h1 id="feature-heading">{feature.title[0]}<br />{feature.title[1]}</h1></div><div className={styles.introCopy}><p>{feature.description}</p><Link className={styles.primary} href={creationHref}>开始{feature.name}创作 <ArrowUpRight size={19} /></Link></div></div>
        <div className={styles.introBottom}><div className={styles.tags}>{feature.tags.map(tag => <span key={tag}>{tag}</span>)}</div><a href="#overview">探索功能 <ArrowDown size={15} /></a></div>
      </section>
      {feature.id === "canvas" && <figure className={styles.heroMedia}>
        {feature.video ? <video src={feature.video} poster="/qingyehui/homepage-demo-video-icon-3-e3760fb8.png" controls playsInline preload="metadata" aria-label={`${feature.name}参考短片`} /> : <img src={feature.image} alt={`${feature.name}视觉方向参考`} fetchPriority="high" />}
        <figcaption><span>{feature.video ? "CREATIVE FILM" : "VISUAL EXPLORATION"} / {feature.name}</span><span>灵感参考 · 非效果保证</span></figcaption>
      </figure>}
      <FeatureShowcase featureId={feature.id} />
      <section id="overview" className={styles.overview} aria-labelledby="overview-heading">
        <div className={styles.sectionLabel}><span>YOUR CREATIVE WORKSPACE</span><span>功能介绍</span></div>
        <div className={styles.statement}><h2 id="overview-heading">{feature.statement.split("\n").map(line => <span key={line}>{line}</span>)}</h2><p>{feature.body}</p></div>
        <div className={styles.capabilities}>{feature.capabilities.map((item, index) => <article key={item.title}><span>0{index + 1}</span><h3>{item.title}</h3><p>{item.text}</p></article>)}</div>
      </section>
      {feature.id === "canvas" && <section className={styles.examples} aria-labelledby="examples-heading">
        <div className={styles.sectionLabel}><span>02 / SELECTED REFERENCES</span><span>视觉参考</span></div>
        <div className={styles.sectionHeading}><h2 id="examples-heading">好的表达，让产品说话。</h2><p>不同品类，不同方向。<br />从合适的参考，找到自己的视觉语言。</p></div>
        <div className={styles.exampleGrid}>{feature.examples.map((item, index) => <figure key={item.title}><div className={styles.exampleImage}><img src={item.image} alt={item.title} loading="lazy" /></div><figcaption><span>0{index + 1}</span><div><h3>{item.title}</h3><p>{item.category}</p></div></figcaption></figure>)}</div>
        <p className={styles.referenceNote}>此处展示公开部署版的示例素材。</p>
      </section>}
      <section className={styles.process} aria-labelledby="process-heading">
        <div className={styles.sectionLabel}><span>YOUR CREATIVE PROCESS</span><span>如何开始</span></div>
        <div className={styles.sectionHeading}><h2 id="process-heading">把复杂的事，分成三步。</h2><Link href={creationHref}>打开创作工具 <ArrowUpRight size={19} /></Link></div>
        <ol>{feature.steps.map((step, index) => <li key={step.title}><span>0{index + 1}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
      </section>
      <section className={styles.faq} aria-labelledby="faq-heading"><div><span className={styles.eyebrow}>BEFORE YOU CREATE</span><h2 id="faq-heading">创作之前</h2><p>明确素材与能力边界，<br />让下一步更有把握。</p></div><div>{/* Native disclosure state can be restored by the browser before hydration. */}{feature.questions.map(question => <details key={question.title} suppressHydrationWarning><summary>{question.title}<Plus size={18} /></summary><p>{question.text}</p></details>)}<details suppressHydrationWarning><summary>使用前需要确认哪些事项？<Plus size={18} /></summary><p>请确认素材的使用权限。生成任务需要相应服务可用，可能产生模型调用费用；点击“进入创作”只打开工具，不会自动提交任务。</p></details></div></section>
      <section className={styles.closing}><span>{feature.english}</span><h2>下一个好作品，<br />从你的想法开始。</h2><Link href={creationHref}>进入{feature.name}创作 <ArrowUpRight size={23} /></Link></section>
      <section className={styles.related} aria-label="探索其他功能"><div className={styles.sectionLabel}><span>KEEP EXPLORING</span><span>更多创作可能</span></div>{featureDetails.filter(item => item.id !== feature.id).map(item => <Link key={item.id} href={`/features/${item.id}`}><span>{item.english}</span><h3>{item.name}</h3><ArrowUpRight size={22} /></Link>)}</section>
    </main>
    <footer className={styles.footer}><Link href="/">内部工作台<span>INTERNAL WORKBENCH</span></Link><div><span>© {new Date().getFullYear()} 内部工作台</span><Link href="/?view=home&workspace=1">创作工作台 <ArrowUpRight size={15} /></Link><a href="#feature-content">回到顶部 ↑</a></div></footer>
  </div>;
}
