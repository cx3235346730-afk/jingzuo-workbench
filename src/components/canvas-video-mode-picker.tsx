"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { modeLabels } from "@/lib/canvas-models";
import pickerStyles from "./canvas-model-picker.module.css";
import styles from "./canvas-video-mode-picker.module.css";

const AUTO_MODE = "__auto__";

export function CanvasVideoModePicker({ modes, value, autoMode, disabled, onChange }: {
  modes: string[];
  value?: string;
  autoMode?: string;
  disabled?: boolean;
  onChange: (value?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const bindTrigger = useCallback((element: HTMLButtonElement | null) => {
    trigger.current = element;
    setContainer(element?.closest<HTMLElement>(".qyh-node-canvas") ?? null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const composer = trigger.current?.closest('[data-compact-composer="true"]');
    const closeWhenOtherPopupOpens = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && event.target.open && composer?.contains(event.target)) setOpen(false);
    };
    composer?.addEventListener("toggle", closeWhenOtherPopupOpens, true);
    return () => composer?.removeEventListener("toggle", closeWhenOtherPopupOpens, true);
  }, [open]);

  const inferred = autoMode && modes.includes(autoMode) ? autoMode : modes[0];
  const autoLabel = `自动 · ${modeLabels[inferred] ?? inferred}`;
  const selected = value && modes.includes(value) ? value : AUTO_MODE;
  const options = [{ value: AUTO_MODE, label: autoLabel }, ...modes.map(mode => ({ value: mode, label: modeLabels[mode] ?? mode }))];
  const selectedLabel = options.find(option => option.value === selected)?.label ?? autoLabel;

  return <Select.Root
    value={selected}
    open={open && !disabled}
    disabled={disabled}
    modal={false}
    onOpenChange={next => {
      if (next) trigger.current?.closest('[data-compact-composer="true"]')?.querySelectorAll<HTMLDetailsElement>('details[data-composer-popup][open]').forEach(popup => { popup.open = false; });
      setOpen(next);
    }}
    onValueChange={next => { if (next !== null) onChange(next === AUTO_MODE ? undefined : next); }}
  >
    <Select.Trigger ref={bindTrigger} aria-label="视频生成模式" title={`视频生成模式：${selectedLabel}`} className={styles.trigger}>
      <span>{selectedLabel}</span>
      <ChevronDown size={12} aria-hidden="true" className={styles.chevron} />
    </Select.Trigger>
    <Select.Portal container={container}>
      <Select.Positioner side="top" align="start" sideOffset={10} collisionPadding={12} alignItemWithTrigger={false} className={`${pickerStyles.positioner} ${styles.positioner} nodrag nopan nowheel`} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onWheel={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
        <Select.Popup className={pickerStyles.popup}>
          <div className={pickerStyles.heading} aria-hidden="true"><strong>生成模式</strong></div>
          <Select.List className={pickerStyles.list} aria-label="选择视频生成模式">
            {options.map(option => <Select.Item key={option.value} value={option.value} label={option.label} className={styles.option}>
              <Select.ItemText>{option.label}</Select.ItemText>
              <Select.ItemIndicator className={pickerStyles.indicator}><Check size={14} strokeWidth={2.5} aria-hidden="true" /></Select.ItemIndicator>
            </Select.Item>)}
          </Select.List>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  </Select.Root>;
}
