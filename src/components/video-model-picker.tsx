"use client";

/* eslint-disable @next/next/no-img-element */

import { useId, useState, type RefObject } from "react";
import { Check, ChevronDown, Diamond, Video, X } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { videoModelOptions } from "@/lib/video/composer-settings";
import { formatVideoEstimatedTime, libtvModelPresentation } from "@/lib/video/model-presentation";
import { getVideoModelChoices, getVideoModelDurationInfo, getVideoModelInputHint } from "@/lib/video/model-selection";
import styles from "./video-model-picker.module.css";

export function VideoModelPicker({ value, onChange, disabled, onOpen, container, side = "top", hasImages, hasVideos, planning = false, variant = "toolbar" }: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  onOpen: () => void;
  container?: RefObject<HTMLElement | null>;
  side?: "top" | "bottom" | "right";
  hasImages?: boolean;
  hasVideos?: boolean;
  planning?: boolean;
  variant?: "toolbar" | "settings";
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const selected = videoModelOptions.find(option => option.value === value);
  const selectedDuration = getVideoModelDurationInfo(value);
  const choices = getVideoModelChoices({ hasImages, hasVideos, planning });
  const presentation = libtvModelPresentation[value];

  return <div className={styles.root} data-variant={variant}>
    <Popover.Root open={open} onOpenChange={next => { setOpen(next); if (next) onOpen(); }}>
      <Popover.Trigger disabled={disabled} className={styles.trigger} aria-label={`视频模型：${selected?.label ?? value}`} title="选择 LibTV 视频模型">
        <span className={styles.vendorIcon} aria-hidden="true">{presentation?.icon ? <img src={presentation.icon} alt="" referrerPolicy="no-referrer" /> : <Video size={16} />}</span>
        <span className={styles.selectedDetails}><strong>{selected?.label ?? value}</strong>{variant === "settings" && <small>{selected?.description}</small>}</span><ChevronDown size={14} aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner side={side} align="start" sideOffset={10} positionMethod="fixed" collisionPadding={{ top: 100, bottom: 16, left: 16, right: 16 }} className={styles.positioner}>
          <Popover.Popup className={styles.popup} aria-label="选择视频模型">
            <div className={styles.heading}><Popover.Title>选择视频模型</Popover.Title><Popover.Close aria-label="关闭模型选择" className={styles.close}><X size={16} /></Popover.Close></div>
            <div className={styles.list}>
              {choices.map(option => {
                const duration = getVideoModelDurationInfo(option.value);
                const inputHint = option.unavailableReason || getVideoModelInputHint(option.value);
                return <label key={option.value} className={styles.option} data-selected={option.value === value} data-unavailable={option.disabled} title={inputHint || option.description}>
                    <input type="radio" name={`${id}-model`} aria-label={option.label} aria-describedby={`${id}-${option.value}-info ${id}-${option.value}-duration`} disabled={option.disabled} value={option.value} checked={option.value === value} onChange={() => { onChange(option.value); setOpen(false); }} />
                    <span className={styles.vendorIcon} aria-hidden="true">{option.icon ? <img src={option.icon} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Video size={18} />}</span>
                    <span className={styles.modelDetails}><span className={styles.modelName}>{option.label}{option.vip && <Diamond className={styles.vipIcon} size={11} aria-label="LibTV VIP 模型" />}</span><span id={`${id}-${option.value}-info`} className={styles.description}>{option.description}</span><span className={styles.durationContext}>{duration.details}</span>{inputHint && <span className={styles.inputHint}>{inputHint}</span>}</span>
                    <span className={styles.modelMeta}>{option.estimatedTime && <span className={styles.estimatedTime} title="LibTV 提供的参考耗时，不保证实际完成时间">{formatVideoEstimatedTime(option.estimatedTime)}</span>}<span id={`${id}-${option.value}-duration`} className={styles.maxDuration}>{duration.label}</span></span><Check size={16} aria-hidden="true" />
                  </label>;
              })}
            </div>
            <div className={styles.footer}>{videoModelOptions.length} 个模型 · LibTV 顺序{!planning && choices.some(option => option.disabled) ? " · 不适用模型置后" : ""}<span>最高时长指单次生成，不是 TVC 广告总时长。具体清晰度、输入模式及素材限制以 LibTV 当前模型配置为准；预计生成耗时仅供参考。</span></div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
    {variant === "settings" && <span className={styles.selectedDuration} title={selectedDuration.details}>{selectedDuration.label}<small>{selectedDuration.details}</small></span>}
  </div>;
}
