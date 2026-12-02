"use client";

import type { RefObject } from "react";
import { Check, ChevronDown, Clock3 } from "lucide-react";
import { Menu } from "@base-ui/react/menu";
import { videoScriptDurationPresets } from "@/lib/video/script-plan";
import styles from "./studio-workbench-home.module.css";

export function VideoScriptDurationPicker({ value, onChange, container, disabled }: {
  value: number;
  onChange: (seconds: number) => void;
  container: RefObject<HTMLElement | null>;
  disabled: boolean;
}) {
  return <Menu.Root modal={false}>
    <Menu.Trigger type="button" disabled={disabled} className={`${styles.creationModeTrigger} ${styles.scriptDurationTrigger}`} aria-label={`脚本时长：${value}s`} title="设置生成脚本的总时长">
      <Clock3 size={16} aria-hidden="true" /><span className={styles.scriptTypeLabel}>时长</span><span>{value}s</span><ChevronDown size={13} className={styles.creationModeChevron} aria-hidden="true" />
    </Menu.Trigger>
    <Menu.Portal container={container} className={styles.creationModePortal}>
      <Menu.Positioner side="bottom" align="start" sideOffset={10} collisionPadding={{ top: 106, bottom: 16, left: 16, right: 16 }} positionMethod="fixed" className={styles.creationModePositioner}>
        <Menu.Popup className={`${styles.creationModePopup} ${styles.scriptDurationPopup}`} aria-label="选择脚本时长">
          <Menu.Group>
            <Menu.GroupLabel className={styles.creationModeHeading}>脚本总时长</Menu.GroupLabel>
            <Menu.RadioGroup value={value} onValueChange={(seconds: number) => onChange(seconds)}>
              {videoScriptDurationPresets.map(seconds => <Menu.RadioItem key={seconds} value={seconds} closeOnClick label={`${seconds}s`} className={`${styles.creationModeItem} ${styles.scriptDurationItem}`}>
                <span className={styles.creationModeCopy}><strong>{seconds}s</strong></span>
                <Menu.RadioItemIndicator className={styles.creationModeCheck}><Check size={16} aria-hidden="true" /></Menu.RadioItemIndicator>
              </Menu.RadioItem>)}
            </Menu.RadioGroup>
          </Menu.Group>
          <div className={styles.creationModeFooter}>设置脚本总时长 · 视频生成参数在脚本结果中设置</div>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}
