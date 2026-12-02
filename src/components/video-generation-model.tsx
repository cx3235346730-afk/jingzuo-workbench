import { getVideoModelOption } from "@/lib/video/model-catalog";
import styles from "./video-generation-model.module.css";

export function getVideoGenerationModelLabel(model?: string) {
  const storedModel = model?.trim();
  return storedModel ? getVideoModelOption(storedModel)?.label ?? storedModel : "未记录";
}

export function VideoGenerationModel({ model }: { model?: string }) {
  return <p className={styles.model}><span>生成模型</span><strong>{getVideoGenerationModelLabel(model)}</strong></p>;
}
