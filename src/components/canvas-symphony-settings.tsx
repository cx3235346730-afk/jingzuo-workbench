"use client";

import { useId, useState } from "react";
import { ChevronDown, Clock3, Copy, Info } from "lucide-react";
import { symphonyDurationRange } from "@/lib/canvas-symphony";
import type { CanvasParam } from "@/lib/canvas-models";
import styles from "./canvas-symphony-settings.module.css";

export function CanvasSymphonySettings({ modelKey, params, disabled, onChange }: {
  modelKey: string;
  params: Record<string, CanvasParam>;
  disabled: boolean;
  onChange: (key: string, value: CanvasParam) => void;
}) {
  const id = useId();
  const { min, max } = symphonyDurationRange(modelKey);
  const count = Number(params.count ?? 1);
  const duration = Number(params.duration ?? 5);
  const [draft, setDraft] = useState<string | null>(null);
  return <fieldset className={styles.preferences} disabled={disabled} aria-label="视频偏好">
    <legend>视频偏好</legend>
    <div className={styles.row}>
      <span id={id}><Copy size={14} />批量生成</span>
      <div className={styles.count} role="group" aria-labelledby={id}>
        {[1, 2, 3].map(n => <button key={n} type="button" aria-label={`视频数量 ${n}`} aria-pressed={count === n} onClick={() => onChange("count", n)}>{n} 条</button>)}
      </div>
    </div>
    <div className={styles.row}>
      <label htmlFor={id + "-seconds"}><Clock3 size={14} />时长</label>
      <div className={styles.duration}>
        <input type="range" aria-label="时长滑块" aria-valuetext={duration + " 秒"} min={min} max={max} step={1} disabled={min === max} value={duration} onChange={e => {setDraft(null); onChange("duration", Number(e.target.value));}} />
        <span><input id={id + "-seconds"} type="number" min={min} max={max} step={1} disabled={min === max} value={draft ?? duration} onChange={e => {
          setDraft(e.target.value);
          const n = e.target.valueAsNumber;
          if (Number.isInteger(n) && n >= min && n <= max) onChange("duration", n);
        }} onBlur={() => {
          if (draft?.trim()) onChange("duration", Math.max(min, Math.min(max, Math.round(Number(draft)) || duration)));
          setDraft(null);
        }} onKeyDown={e => {if (e.key === "Enter") {e.preventDefault(); e.currentTarget.blur();}}} />s</span>
      </div>
    </div>
    <div className={styles.advanced}>高级设置 <Info aria-label="当前模式固定设置" size={13} /></div>
    <div className={styles.fixed}><span>分辨率</span><span>720p <ChevronDown size={12} /></span></div>
    <div className={styles.fixed}><span>宽高比</span><span>9:16 <ChevronDown size={12} /></span></div>
    <div className={styles.fixed}><span>生成音频</span><span className={styles.sound}>开 <i aria-hidden="true" /></span></div>
  </fieldset>;
}
