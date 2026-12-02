"use client";

import type { RefObject } from "react";
import { Check, ChevronDown, Clapperboard, Smartphone, WandSparkles } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { videoScriptTypes, type VideoScriptType } from "@/lib/video/script-plan";
import styles from "./studio-workbench-home.module.css";

const icons = { tvc: Clapperboard, tk: Smartphone, custom: WandSparkles };

export function VideoScriptTypePicker({ value, onChange, container, disabled }: {
  value: VideoScriptType;
  onChange: (value: VideoScriptType) => void;
  container: RefObject<HTMLElement | null>;
  disabled: boolean;
}) {
  const selected = videoScriptTypes.find(item => item.value === value)!;
  return <Menu.Root modal={false}>
    <Menu.Trigger type="button" disabled={disabled} className={`${styles.creationModeTrigger} ${styles.scriptTypeTrigger}`} aria-label={`脚本类型：${selected.label}`}>
      <span className={styles.scriptTypeLabel}>类型</span><span>{selected.label}</span><ChevronDown size={13} className={styles.creationModeChevron} aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal container={container} className={styles.creationModePortal}>
      <Menu.Positioner side="bottom" align="start" sideOffset={10} collisionPadding={{ top: 106, bottom: 16, left: 16, right: 16 }} positionMethod="fixed" className={styles.creationModePositioner}>
        <Menu.Popup className={`${styles.creationModePopup} ${styles.scriptTypePopup}`} aria-label="选择脚本类型">
          <Menu.Group>
            <Menu.GroupLabel className={styles.creationModeHeading}>脚本类型</Menu.GroupLabel>
            <Menu.RadioGroup value={value} onValueChange={(next: VideoScriptType) => onChange(next)}>
              {videoScriptTypes.map(item => {
                const Icon = icons[item.value];
                return <Menu.RadioItem key={item.value} value={item.value} closeOnClick label={item.label} className={styles.creationModeItem}>
                  <span className={styles.creationModeIcon}><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
                  <span className={styles.creationModeCopy}><strong>{item.label}</strong><small>{item.description}</small></span>
                  <Menu.RadioItemIndicator className={styles.creationModeCheck}><Check size={16} aria-hidden="true" /></Menu.RadioItemIndicator>
                </Menu.RadioItem>;
              })}
            </Menu.RadioGroup>
          </Menu.Group>
          <div className={styles.creationModeFooter}>{value === "tvc" ? "TVC 完整提示词 · 超过 15 秒附拆分版本" : "类型影响创意与镜头 · 默认每段 15 秒"}</div>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}
