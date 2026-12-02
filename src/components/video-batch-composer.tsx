"use client";

import { useId, useRef, useState, type RefObject } from "react";
import { Expand, Video, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import styles from "./video-batch-composer.module.css";

export function VideoBatchComposer({ prompts, onPromptChange, container, inputRef, disabled }: {
  prompts: string[];
  onPromptChange: (index: number, prompt: string) => void;
  container: RefObject<HTMLElement | null>;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  disabled: boolean;
}) {
  const id = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const filledCount = prompts.filter(prompt => prompt.trim()).length;
  const activePrompt = activeIndex === null ? "" : prompts[activeIndex] ?? "";
  return <div className={styles.composer}>
    <div className={styles.heading}>
      <p className={styles.hint}>空白模块自动跳过；提交成功后清空已用提示词</p>
      <span className={styles.progress} role="status">已填写 {filledCount} / {prompts.length} 条</span>
    </div>
    <Dialog.Root open={activeIndex !== null} triggerId={activeIndex === null ? null : `${id}-video-${activeIndex}`} onOpenChange={open => { if (!open) setActiveIndex(null); }}>
      <div className={styles.cards} role="group" aria-label={`${prompts.length} 个视频提示词模块`}>
        {prompts.map((prompt, index) => <div key={index} className={styles.card} data-filled={Boolean(prompt.trim())} data-disabled={disabled}>
          <div className={styles.cardHeading}>
            <label className={styles.cardLabel} htmlFor={`${id}-inline-${index}`}><Video size={15} aria-hidden="true" />视频 {String(index + 1).padStart(2, "0")}</label>
            <Dialog.Trigger id={`${id}-video-${index}`} type="button" className={styles.expand} disabled={disabled} aria-label={`展开编辑视频 ${index + 1} 提示词`} title="展开编辑提示词" onClick={() => setActiveIndex(index)}><Expand size={14} aria-hidden="true" /></Dialog.Trigger>
          </div>
          <textarea ref={index === 0 ? inputRef : undefined} id={`${id}-inline-${index}`} className={styles.cardInput} aria-label={`视频 ${index + 1} 提示词`} placeholder="直接输入产品、场景、动作与镜头要求…" value={prompt} disabled={disabled} onChange={event => onPromptChange(index, event.target.value)} />
        </div>)}
      </div>
      <Dialog.Portal container={container} className={styles.editorPortal}>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.editorPopup} initialFocus={editor}>
          <div className={styles.editorHeading}>
            <Dialog.Title className={styles.editorTitle}>视频 {String((activeIndex ?? 0) + 1).padStart(2, "0")} · 提示词</Dialog.Title>
            <Dialog.Close type="button" className={styles.close} aria-label="关闭提示词编辑器"><X size={20} aria-hidden="true" /></Dialog.Close>
          </div>
          <Dialog.Description className={styles.description}>查看或输入这条视频的产品、场景、动作与镜头要求。修改自动保留，共用批次的参考素材和视频设置。</Dialog.Description>
          <label className={styles.editorLabel} htmlFor={`${id}-prompt`}>视频提示词</label>
          <textarea ref={editor} id={`${id}-prompt`} className={styles.editorInput} aria-label={`展开编辑视频 ${(activeIndex ?? 0) + 1} 提示词`} placeholder="例如：产品在柔和侧光下缓缓旋转，镜头推进展示材质细节，随后切换到真实使用场景…" value={activePrompt} disabled={disabled} onChange={event => { if (activeIndex !== null) onPromptChange(activeIndex, event.target.value); }} />
          <div className={styles.editorFooter}><Dialog.Close type="button" className={styles.done}>完成</Dialog.Close></div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
