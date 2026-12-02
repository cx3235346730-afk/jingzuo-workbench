"use client";

import { useId, useState, type ReactNode } from "react";
import { CircleHelp } from "lucide-react";
import type { CanvasField, CanvasParam } from "@/lib/canvas-models";
import { getCanvasVideoDurationDomain, getCanvasVideoFieldKind, getCanvasVideoFieldOptions, normalizeCanvasVideoDuration } from "@/lib/canvas-video-settings";
import styles from "./canvas-video-node-settings.module.css";

const sameValue = (left: CanvasParam | undefined, right: CanvasParam | undefined) => JSON.stringify(left) === JSON.stringify(right);
const order = { ratio: 0, quality: 1, duration: 2, audio: 3, count: 4, other: 5 };

function RatioIcon({ label }: { label: string }) {
  const ratio = label.match(/(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)/);
  const aspect = ratio ? Number(ratio[1]) / Number(ratio[2]) : 1;
  const width = Math.min(20, 16 * aspect);
  const height = width / aspect;
  return <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true"><rect x={(26 - width) / 2} y={(22 - height) / 2} width={width} height={height} rx="1.2" fill="none" stroke="currentColor" /></svg>;
}

function VideoDuration({ field, value, onChange }: { field: CanvasField; value: CanvasParam | undefined; onChange: (value: CanvasParam) => void }) {
  const id = useId();
  const domain = getCanvasVideoDurationDomain(field)!;
  const current = normalizeCanvasVideoDuration(field, Number(value ?? field.default ?? domain.min));
  const [draft, setDraft] = useState({ value: current, text: String(current) });
  const text = sameValue(draft.value, current) ? draft.text : String(current);
  const update = (next: CanvasParam) => { setDraft({ value: next, text: String(next) }); onChange(next); };
  const commit = () => update(normalizeCanvasVideoDuration(field, text.trim() ? Number(text) : Number(current)));
  const discrete = domain.options.length > 0;
  const index = Math.max(0, domain.options.findIndex(option => sameValue(option.value, current)));
  return <div className={styles.duration}>
    <input type="range" aria-label={`${field.label}滑块`} aria-valuetext={`${current} 秒`} aria-describedby={`${id}-limit`} min={discrete ? 0 : domain.min} max={discrete ? domain.options.length - 1 : domain.max} step={domain.step} value={discrete ? index : Number(current)} disabled={domain.min === domain.max} onChange={event => update(discrete ? domain.options[Number(event.target.value)].value : normalizeCanvasVideoDuration(field, Number(event.target.value)))} />
    <input id={id} type="number" aria-label={field.label} aria-describedby={`${id}-limit`} inputMode="decimal" min={domain.min} max={domain.max} step={discrete ? "any" : domain.step} value={text} disabled={domain.min === domain.max} onChange={event => {
      const nextText = event.target.value;
      setDraft({ value: current, text: nextText });
      const next = Number(nextText);
      if (nextText.trim() && Number.isFinite(next) && Number(normalizeCanvasVideoDuration(field, next)) === next) onChange(normalizeCanvasVideoDuration(field, next));
    }} onBlur={commit} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }} />
    <span aria-hidden="true">s</span><small id={`${id}-limit`}>{discrete ? `支持 ${domain.options.map(option => option.seconds).join("、")} 秒` : `${domain.min}–${domain.max} 秒`}</small>
  </div>;
}

export function CanvasVideoNodeSettings({ fields, params, disabled, showAdvanced = false, onChange, renderFallback }: {
  fields: CanvasField[];
  params: Record<string, CanvasParam>;
  disabled: boolean;
  showAdvanced?: boolean;
  onChange: (key: string, value: CanvasParam) => void;
  renderFallback: (field: CanvasField) => ReactNode;
}) {
  const primary = fields.filter(field => !(showAdvanced && field.advanced) && getCanvasVideoFieldKind(field) !== "other").sort((a, b) => order[getCanvasVideoFieldKind(a)] - order[getCanvasVideoFieldKind(b)]);
  const advanced = showAdvanced ? fields.filter(field => field.advanced || getCanvasVideoFieldKind(field) === "other") : [];
  return <div className={styles.settings} data-video-node-settings="true">
    {primary.map(field => {
      const kind = getCanvasVideoFieldKind(field);
      const options = getCanvasVideoFieldOptions(field);
      const value = params[field.key] ?? field.default;
      return <fieldset key={field.key} className={styles.field} disabled={disabled}>
        <legend>{field.label}{field.tips && <span className={styles.help} title={field.tips} aria-label={field.tips}><CircleHelp size={12} /></span>}</legend>
        {kind === "duration" && getCanvasVideoDurationDomain(field) ? <VideoDuration key={`${field.key}-${JSON.stringify(field)}`} field={field} value={value} onChange={next => onChange(field.key, next)} /> : options.length ? <div className={kind === "ratio" ? styles.ratios : kind === "count" ? styles.counts : styles.choices}>
          {options.map((option, index) => <button key={index} type="button" aria-label={`${field.label} ${option.label}`} aria-pressed={sameValue(value, option.value)} onClick={() => onChange(field.key, option.value)}>
            {kind === "ratio" && <RatioIcon label={option.label} />}<span>{kind === "count" && /^\d+$/.test(option.label) ? `${option.label}个` : option.label}</span>
          </button>)}
        </div> : renderFallback(field)}
      </fieldset>;
    })}
    {advanced.length > 0 && <details><summary>高级设置</summary><fieldset disabled={disabled}>{advanced.map(renderFallback)}</fieldset></details>}
  </div>;
}
