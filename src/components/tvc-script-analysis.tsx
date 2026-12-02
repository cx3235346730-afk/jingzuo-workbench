import { ScanLine, Clapperboard, ChevronDown, Info } from "lucide-react";
import type { VideoScriptPlan } from "@/lib/video/script-plan";
import styles from "./tvc-script-analysis.module.css";

/** Structured reading view; the executable prompts and generation actions stay separate. */
export function TvcScriptAnalysis({ plan }: { plan: VideoScriptPlan }) {
  const report = plan.productAnalysis;
  if (!report) return null;
  return <div className={styles.report}>
    <section aria-label="产品图片与卖点分析">
      <div className={styles.heading}><span className={styles.step}>01</span><ScanLine size={17} /><h3>产品分析与卖点提炼</h3><small>{plan.referenceImageCount ? `${plan.referenceImageCount} 张参考图` : "基于产品文字"}</small></div>
      <div className={styles.overview}><h4>{report.productName}</h4><p>{report.positioning}</p><div className={styles.meta}><span>{report.market}</span><span>{report.language}</span></div><dl><div><dt>目标受众</dt><dd>{report.audience}</dd></div>{report.useScenarios.length > 0 && <div><dt>使用场景</dt><dd>{report.useScenarios.join(" · ")}</dd></div>}<div><dt>核心主张</dt><dd>{report.coreProposition}</dd></div></dl></div>
      <p className={styles.caption}>从产品事实到用户利益，再到镜头中的视觉证明。</p>
      <ol className={styles.points} aria-label="广告卖点优先级">
        {report.sellingPoints.map(point => <li key={point.id}>
          <div className={styles.pointHeading}><span>{String(point.priority).padStart(2, "0")}</span><h4>{point.title}</h4></div>
          <div className={styles.evidence}>{point.factIds.map(id => {
            const fact = report.facts.find(fact => fact.id === id);
            return fact && <p key={id}><small>{fact.basis === "brief" ? "用户提供" : `图 ${fact.imageIndex} · ${fact.location}`}{fact.basis === "label" ? " · 包装标注，非实测" : ""}</small>{fact.detail}</p>;
          })}</div>
          <dl className={styles.pointDetails}><div><dt>用户利益</dt><dd>{point.benefit}</dd></div><div><dt>视觉证明</dt><dd>{point.visualProof}</dd></div><div><dt>广告文案</dt><dd>{point.adCopy}</dd></div></dl>
        </li>)}
      </ol>
      {!report.sellingPoints.length && <p className={styles.caption}>图片或文字不足以确认功能卖点，本次只策划外观展示。补充产品信息图可完善分析。</p>}
      <details className={styles.details}><summary>查看全部产品事实与一致性锁定<ChevronDown size={15} /></summary><div><ul>{report.facts.map(fact => <li key={fact.id}><strong>{fact.basis === "brief" ? "用户文字" : `图 ${fact.imageIndex} · ${fact.location}`}</strong><p>{fact.detail}{fact.basis === "label" ? "（来自图片标注，未经独立验证）" : ""}</p></li>)}</ul><h4>产品一致性锁定</h4><p>{report.productLock}</p></div></details>
      {(report.uncertainties.length > 0 || report.creativeAssumptions.length > 0) && <div className={styles.notes}><Info size={16} /><div>{report.uncertainties.length > 0 && <><h4>待确认 · 不作为广告承诺</h4><ul>{report.uncertainties.map((text, index) => <li key={index}>{text}</li>)}</ul></>}{report.creativeAssumptions.length > 0 && <details><summary>创作假设与适用范围</summary><ul>{report.creativeAssumptions.map((text, index) => <li key={index}>{text}</li>)}</ul></details>}</div></div>}
    </section>
    {plan.storyboard?.length ? <section className={styles.storyboard} aria-label="TVC 广告镜头脚本">
      <div className={styles.heading}><span className={styles.step}>02</span><Clapperboard size={17} /><h3>TVC 广告分镜</h3><small>{plan.storyboard.length} 镜 · {plan.totalSeconds} 秒</small></div>
      <p className={styles.caption}>下方完整提示词与拆分版本，使用同一套卖点、镜头与声画设计。</p>
      <ol className={styles.shots}>{plan.storyboard.map((shot, index) => <li key={index}><details open={index === 0}>
        <summary><span className={styles.time}>{shot.startSeconds}–{shot.endSeconds}s</span><strong>{shot.title}</strong><ChevronDown size={15} /></summary>
        <div className={styles.shotBody}>{shot.sellingPointIds.length > 0 && <div className={styles.tags}>{shot.sellingPointIds.map(id => <span key={id}>{report.sellingPoints.find(point => point.id === id)?.title}</span>)}</div>}<dl><div><dt>画面与动作</dt><dd>{shot.visual}</dd></div><div><dt>镜头运动</dt><dd>{shot.camera}</dd></div><div><dt>屏幕字幕</dt><dd>{shot.subtitle}</dd></div><div><dt>旁白</dt><dd>{shot.voiceover}</dd></div><div><dt>转场 / 收束</dt><dd>{shot.transition}</dd></div></dl></div>
      </details></li>)}</ol>
    </section> : null}
  </div>;
}
