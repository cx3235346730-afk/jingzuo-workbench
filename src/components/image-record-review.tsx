import type { CreativeRecord } from "@/server/lib/creative/records";
import { imageReviewLabels } from "@/lib/studio/image-review";
import styles from "./studio-record-cards.module.css";

export function ImageRecordReview({ record }: { record: Pick<CreativeRecord, "imageReview" | "model" | "quality"> }) {
  return <section className={styles.imageReview} aria-label="图片生成与验收信息">
    <dl>
      <div><dt>生成模型</dt><dd>{record.model || "这条记录未保存模型名称"}</dd></div>
      {record.quality && <div><dt>{/^\d+\s*[×x]\s*\d+$/.test(record.quality) ? "实际尺寸" : "记录的输出设置"}</dt><dd>{record.quality}</dd></div>}
    </dl>
    <strong className={styles.reviewBadge} data-status={record.imageReview?.status || "pending"}>{record.imageReview ? imageReviewLabels[record.imageReview.status] : "未记录验收结果"}</strong>
    <p>{record.imageReview?.summary || "这张图片没有已保存的审稿结论，请核对产品细节、文案与构图后使用。"}</p>
    {record.imageReview?.resolutionNotice && <p className={styles.resolutionNotice}>{record.imageReview.resolutionNotice}</p>}
    {record.imageReview?.status === "passed" && <small>AI 审稿通过仍需人工复核，不代表平台已审核或产品效果承诺。</small>}
  </section>;
}
