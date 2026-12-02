"use client";

import { useId, useState, type RefObject } from "react";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { Slider } from "@base-ui/react/slider";
import { normalizeVideoDuration, videoDraftSettingOptions, videoDurationRange, type VideoComposerSettings } from "@/lib/video/composer-settings";
import { adaptVideoModelSelection, getVideoModelOption } from "@/lib/video/model-catalog";
import { VideoModelPicker } from "./video-model-picker";
import styles from "./video-output-settings.module.css";

export function VideoDurationControl({ settings, onChange, durationRange: explicitDurationRange, disabled = false, durationLabel = "视频时长" }: {
  settings: VideoComposerSettings;
  onChange: (settings: Partial<VideoComposerSettings>) => void;
  durationRange?: { min: number; max: number };
  disabled?: boolean;
  durationLabel?: string;
}) {
  const id = useId();
  const model = getVideoModelOption(settings.model);
  const durationRange = explicitDurationRange ?? (model && !model.duration.fromMedia ? model.duration : videoDurationRange);
  const values = explicitDurationRange ? [] : model?.duration.values ?? [];
  const source = `${settings.model}:${settings.duration}`;
  const [draft, setDraft] = useState<{ source: string; text: string } | null>(null);
  const duration = parseInt(settings.duration, 10);
  const durationInput = draft?.source === source ? draft.text : String(duration);
  const supported = (seconds: number) => Number.isInteger(seconds) && seconds >= durationRange.min && seconds <= durationRange.max && (!values.length || values.includes(seconds));
  const nearestDuration = (seconds: number) => values.length ? values.reduce((nearest, value) => Math.abs(value - seconds) < Math.abs(nearest - seconds) ? value : nearest) : seconds;
  // Discrete models slide between supported options, so keyboard arrows can
  // advance from e.g. 6s to 10s without snapping back to an invalid 7s step.
  const sliderMin = values.length ? 0 : durationRange.min;
  const sliderMax = values.length ? values.length - 1 : durationRange.max;
  const sliderValue = values.length ? values.indexOf(nearestDuration(duration)) : Math.min(durationRange.max, Math.max(durationRange.min, duration));
  const sliderSeconds = (value: number) => values.length ? values[Math.round(value)]! : value;
  const commitDuration = () => {
    if (disabled) return;
    const fallback = normalizeVideoDuration(String(duration), `${model?.duration.default ?? durationRange.min}s`, durationRange);
    const next = `${nearestDuration(parseInt(normalizeVideoDuration(durationInput, fallback, durationRange), 10))}s`;
    setDraft(null);
    if (next !== settings.duration) onChange({ duration: next });
  };

  if (!explicitDurationRange && model?.duration.fromMedia) return <div className={styles.section}><div className={styles.durationHeading}><span>{durationLabel}</span><span>时长随参考素材</span></div></div>;

  return <div className={styles.section}>
    <div className={styles.durationHeading}><label htmlFor={`${id}-duration`}>{durationLabel}</label><span id={`${id}-duration-range`}>{values.length ? values.join(" / ") : durationRange.min === durationRange.max ? durationRange.max : `${durationRange.min}–${durationRange.max}`} 秒</span></div>
    <div className={styles.durationRow}>
      {durationRange.min === durationRange.max ? <span className={styles.fixedDuration}>该模型仅支持 {durationRange.max} 秒</span> : <Slider.Root disabled={disabled} min={sliderMin} max={sliderMax} step={1} largeStep={values.length ? 1 : 5} value={sliderValue} onValueChange={value => {
        const selected = `${sliderSeconds(value)}s`;
        setDraft(null);
        if (selected !== settings.duration) onChange({ duration: selected });
      }} className={styles.slider}>
        <Slider.Control className={styles.sliderControl}>
          <Slider.Track className={styles.sliderTrack}><Slider.Indicator className={styles.sliderFill} /></Slider.Track>
          <Slider.Thumb className={styles.sliderThumb} getAriaLabel={() => `${durationLabel}滑块`} getAriaValueText={(_, value) => `${sliderSeconds(value)} 秒`} />
        </Slider.Control>
      </Slider.Root>}
      <input id={`${id}-duration`} disabled={disabled} aria-label={`${durationLabel}秒数`} aria-describedby={`${id}-duration-range`} aria-invalid={!supported(Number(durationInput))} className={styles.durationInput} type="number" inputMode="numeric" min={durationRange.min} max={durationRange.max} step={1} value={durationInput} onChange={event => {
        const text = event.target.value;
        const value = Number(text);
        const next = `${value}s`;
        const valid = Boolean(text.trim()) && supported(value);
        setDraft({ source: valid ? `${settings.model}:${next}` : source, text });
        if (valid && next !== settings.duration) onChange({ duration: next });
      }} onBlur={commitDuration} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); event.currentTarget.blur(); } }} />
      <span className={styles.seconds}>s</span>
    </div>
  </div>;
}

export function VideoOutputSettings({ settings, onChange, container, pointerFocus, durationRange: explicitDurationRange, includeModel = true, disabled = false, durationLabel = "视频时长", hasImages, hasVideos, triggerLabel, triggerClassName }: {
  settings: VideoComposerSettings;
  onChange: (settings: Partial<VideoComposerSettings>) => void;
  container: RefObject<HTMLElement | null>;
  pointerFocus: boolean;
  durationRange?: { min: number; max: number };
  includeModel?: boolean;
  disabled?: boolean;
  durationLabel?: string;
  hasImages?: boolean;
  hasVideos?: boolean;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const id = useId();
  const model = getVideoModelOption(settings.model);
  const qualityOptions = model?.qualities ?? videoDraftSettingOptions.quality;
  const ratio = videoDraftSettingOptions.ratio.find(option => option.value === settings.ratio)?.label ?? settings.ratio;
  const quality = qualityOptions.find(option => option.value === settings.quality)?.label ?? settings.quality;
  const summary = `${ratio} · ${quality} · ${settings.duration}`;
  return <Popover.Root>
    <Popover.Trigger type="button" disabled={disabled} className={[styles.trigger, triggerClassName].filter(Boolean).join(" ")} data-pointer-focus={pointerFocus} aria-label={`视频设置：${summary}`} title={includeModel ? `设置视频模型、比例、清晰度与时长（${summary}）` : "设置比例、清晰度与时长"}>
      <SlidersHorizontal size={16} aria-hidden="true" />
      <span>{triggerLabel ?? summary}</span>
      <ChevronDown size={12} className={styles.chevron} aria-hidden="true" />
    </Popover.Trigger>
    <Popover.Portal container={container} className={styles.portal}>
      <Popover.Positioner side="top" align="start" sideOffset={10} positionMethod="fixed" collisionPadding={{ top: 106, bottom: 16, left: 16, right: 16 }} className={styles.positioner}>
        <Popover.Popup className={styles.popup} aria-label="视频设置" initialFocus={interaction => interaction === "keyboard"}>
          <div className={styles.heading}><Popover.Title>视频设置</Popover.Title><Popover.Close className={styles.close} aria-label="关闭视频设置"><X size={16} aria-hidden="true" /></Popover.Close></div>
          {includeModel && <fieldset className={`${styles.section} ${styles.modelSection}`} disabled={disabled}>
            <legend>视频模型</legend>
            <VideoModelPicker value={settings.model} hasImages={hasImages} hasVideos={hasVideos} planning={Boolean(explicitDurationRange)} variant="settings" onChange={next => {
              const adapted = adaptVideoModelSelection(next, settings, Boolean(explicitDurationRange));
              onChange(adapted);
            }} disabled={disabled} onOpen={() => {}} container={container} side="right" />
          </fieldset>}
          <fieldset className={styles.section} disabled={disabled}>
            <legend>比例</legend>
            <div className={styles.ratios}>
              {videoDraftSettingOptions.ratio.map(option => <label key={option.value} className={styles.ratioOption} data-selected={settings.ratio === option.value}>
                <input type="radio" name={`${id}-ratio`} aria-label={`视频比例 ${option.label}`} value={option.value} checked={settings.ratio === option.value} onChange={() => onChange({ ratio: option.value })} />
                <span className={styles.ratioFrame} data-ratio={option.value} aria-hidden="true" />
                <span>{option.label}</span>
              </label>)}
            </div>
          </fieldset>
          <fieldset className={styles.section} disabled={disabled}>
            <legend>清晰度</legend>
            <div className={styles.qualities}>
              {qualityOptions.map(option => <label key={option.value} className={styles.qualityOption} data-selected={settings.quality === option.value}>
                <input type="radio" name={`${id}-quality`} aria-label={`视频清晰度 ${option.label}`} value={option.value} checked={settings.quality === option.value} onChange={() => onChange({ quality: option.value })} />
                <span>{option.label}</span>
              </label>)}
            </div>
          </fieldset>
          <VideoDurationControl settings={settings} onChange={onChange} disabled={disabled} durationRange={explicitDurationRange} durationLabel={durationLabel} />
          {!explicitDurationRange && model && <p className={styles.durationNote}>{model.duration.fromMedia ? "此模型输出时长跟随参考素材，需在 LibTV 确认素材限制。" : model.duration.values.length ? `此模型支持 ${model.duration.values.join(" / ")} 秒。` : `此模型支持 ${model.duration.min}–${model.duration.max} 秒。`} 比例仍需符合模型的输入模式。</p>}
          {explicitDurationRange && <p className={styles.durationNote}>总时长用于脚本规划，切换视频模型不会改变广告总时长。后续生成的每段视频需符合所选模型的时长及素材要求，不影响 GPT 创意分析模型。</p>}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}
