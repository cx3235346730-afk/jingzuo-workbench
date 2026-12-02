"use client";

import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Flower2, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { isSymphonyModel } from "@/lib/canvas-symphony";
import type { ModelOption } from "@/lib/canvas-models";
import { isLocalH3, modelBlockReason } from "@/lib/video-model-selection";
import { useModelAccess } from "./video-model-access-provider";
import { getCanvasModelMarks, getCanvasModelMarksPersistenceBlocked, getServerCanvasModelMarks, getServerCanvasModelMarksPersistenceBlocked, parseCanvasModelMarks, prioritizeCanvasModels, refreshCanvasModelMarks, subscribeCanvasModelMarks, toggleCanvasModelMark } from "@/lib/canvas-model-preferences";
import styles from "./canvas-model-picker.module.css";

const providers = ["Symphony", "libtv", "本地"] as const;
type Provider = typeof providers[number];
function providerFor(key: string): Provider {
  return isSymphonyModel(key) ? "Symphony" : isLocalH3(key) ? "本地" : "libtv";
}

export function CanvasModelPicker({ models, value, disabled, onChange, videoAccess = true, label = "生成模型" }: {
  models: ModelOption[];
  value?: string;
  disabled?: boolean;
  videoAccess?: boolean;
  label?: string;
  onChange: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Provider | null>(null);
  const access = useModelAccess();
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [active, setActive] = useState({ key: value, action: "select" });
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const savedMarks = useSyncExternalStore(subscribeCanvasModelMarks, getCanvasModelMarks, getServerCanvasModelMarks);
  const persistenceBlocked = useSyncExternalStore(subscribeCanvasModelMarks, getCanvasModelMarksPersistenceBlocked, getServerCanvasModelMarksPersistenceBlocked);
  const marks = useMemo(() => parseCanvasModelMarks(savedMarks), [savedMarks]);
  const ordered = useMemo(() => prioritizeCanvasModels(models, marks, isLocalH3), [models, marks]);
  const blockReason = (key: string) => videoAccess && !isSymphonyModel(key) ? modelBlockReason(key, access.local, access.cloud) : "";
  const firstEnabled = ordered.find(model => !blockReason(model.modelKey));
  const firstRowEnabled = ordered[0] && !blockReason(ordered[0].modelKey) ? ordered[0] : undefined;
  const current = models.find(model => model.modelKey === value) ?? null;
  const bindTrigger = useCallback((element: HTMLButtonElement | null) => {
    trigger.current = element;
    setContainer(element?.closest<HTMLElement>(".qyh-node-canvas") ?? null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const composer = trigger.current?.closest('[data-compact-composer="true"]');
    const closeWhenSettingsOpen = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && event.target.open && composer?.contains(event.target)) setOpen(false);
    };
    composer?.addEventListener("toggle", closeWhenSettingsOpen, true);
    return () => composer?.removeEventListener("toggle", closeWhenSettingsOpen, true);
  }, [open]);

  const focusModel = (key: string | undefined, action = "select") => {
    const row = [...popup.current?.querySelectorAll<HTMLElement>("[data-model-key]") ?? []].find(element => element.dataset.modelKey === key);
    const button = row?.querySelector<HTMLButtonElement>(`[data-model-action="${action}"]`);
    if (button?.disabled) return undefined;
    button?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
    return button;
  };
  const navigate = (event: KeyboardEvent<HTMLUListElement>) => {
    if (!(event.target instanceof HTMLElement)) return;
    const key = event.target.closest<HTMLElement>("[data-model-key]")?.dataset.modelKey;
    const visible = videoAccess ? ordered.filter(model => providerFor(model.modelKey) === expanded) : ordered;
    const index = visible.findIndex(model => model.modelKey === key);
    if (index < 0) return;
    const action = event.target.closest<HTMLElement>("[data-model-action]")?.dataset.modelAction ?? "select";
    let nextIndex = index;
    let nextAction = action;
    if (event.key === "ArrowDown") nextIndex = Math.min(index + 1, visible.length - 1);
    else if (event.key === "ArrowUp") nextIndex = Math.max(index - 1, 0);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = visible.length - 1;
    else if (event.key === "ArrowRight") nextAction = "mark";
    else if (event.key === "ArrowLeft") nextAction = "select";
    else return;
    event.preventDefault();
    focusModel(visible[nextIndex]?.modelKey, nextAction);
  };

  return <Popover.Root
    open={open && !disabled && models.length > 0}
    onOpenChange={next => {
      if (next) {
        if (videoAccess) { setExpanded(null); access.refresh(); }
        void refreshCanvasModelMarks();
        trigger.current?.closest('[data-compact-composer="true"]')?.querySelectorAll<HTMLDetailsElement>('details[data-composer-popup][open]').forEach(popup => { popup.open = false; });
        setActive({ key: firstEnabled?.modelKey, action: "select" });
      }
      setOpen(next);
    }}
  >
    <Popover.Trigger
      ref={bindTrigger}
      role="combobox"
      aria-label={label}
      aria-haspopup="dialog"
      title={current?.modelName ?? value}
      disabled={disabled || !models.length}
      className={styles.trigger}
    >
      <Flower2 size={16} aria-hidden="true" />
      <span>{current?.modelName ?? value ?? (models.length ? "选择模型" : "正在读取模型…")}</span>
      <ChevronDown size={13} aria-hidden="true" className={styles.chevron} />
    </Popover.Trigger>
    <Popover.Portal container={container}>
      <Popover.Positioner side="top" align="start" sideOffset={10} collisionPadding={12} className={`${styles.positioner} nodrag nopan nowheel`} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onWheel={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
        <Popover.Popup ref={popup} tabIndex={-1} className={styles.popup} initialFocus={() => (videoAccess ? popup.current?.querySelector<HTMLButtonElement>("[data-provider]") : focusModel(firstRowEnabled?.modelKey)) ?? popup.current ?? true} aria-label="选择生成模型">
          <header className={styles.heading}><strong>选择模型</strong><span>{models.length} 个模型</span></header>
          <ul className={styles.list} aria-label="可用模型" onKeyDown={navigate}>
            {(videoAccess ? providers : [null]).map(provider => {
              const options = provider ? ordered.filter(model => providerFor(model.modelKey) === provider) : ordered;
              const rows = (!provider || expanded === provider) && options.map(model => {
              const marked = marks.includes(model.modelKey);
              const selected = model.modelKey === value;
              const reason = blockReason(model.modelKey);
              return <li key={model.modelKey} data-model-key={model.modelKey}>
                <div className={styles.row} data-selected={selected ? "true" : undefined} data-disabled={reason ? "true" : undefined} title={reason || undefined}>
                  <button type="button" disabled={Boolean(reason)} className={styles.option} aria-label={`选择模型 ${model.modelName}`} aria-pressed={selected} data-model-action="select" tabIndex={videoAccess || active.key === model.modelKey && active.action === "select" ? 0 : -1} onFocus={() => setActive({ key: model.modelKey, action: "select" })} onClick={() => { if (!selected) onChange(model.modelKey); setOpen(false); }}>
                    <span className={styles.copy}><span className={styles.name}>{model.modelName}</span>{model.description && <span className={styles.description}>{model.description}</span>}</span>
                    {selected && <span className={styles.indicator}><Check size={14} strokeWidth={2.5} /></span>}
                  </button>
                  <button type="button" disabled={Boolean(reason) || isLocalH3(model.modelKey)} className={styles.mark} aria-label={`${marked ? "取消收藏" : "收藏模型"} ${model.modelName}`} aria-pressed={marked} title={isLocalH3(model.modelKey) ? "本地模型排在列表底部" : marked ? "取消收藏" : "收藏并置顶"} data-model-action="mark" tabIndex={videoAccess || active.key === model.modelKey && active.action === "mark" ? 0 : -1} onFocus={() => setActive({ key: model.modelKey, action: "mark" })} onClick={() => {
                    void toggleCanvasModelMark(model.modelKey);
                    setActive({ key: model.modelKey, action: "mark" });
                    requestAnimationFrame(() => focusModel(model.modelKey, "mark"));
                  }}><Star size={15} fill={marked ? "currentColor" : "none"} aria-hidden="true" /></button>
                  {reason && <span role="tooltip" className={styles.availabilityHint}>{reason}</span>}
                </div>
              </li>;
              });
              if (!provider) return rows;
              return <li key={provider}>
                <button type="button" data-provider={provider} className={styles.category} aria-expanded={expanded === provider} onClick={() => setExpanded(expanded === provider ? null : provider)}>
                  <ChevronDown size={14} /><strong>{provider}模型</strong><span>{options.length}</span>
                </button>
                {expanded === provider && <ul className={styles.options}>{rows}</ul>}
              </li>;
            })}
          </ul>
          {videoAccess && access.cloud?.authorized === false && <p className={styles.persistenceNotice} role="status">{access.cloud.reason} <button type="button" className="underline" onClick={access.refresh}>重新核验账户</button></p>}
          <p className={styles.persistenceNotice} role={persistenceBlocked ? "alert" : undefined}>{persistenceBlocked ? "暂时无法连接共享收藏，未保存的更改不会同步；请稍后重试。" : "收藏由网站统一保存，其他设备也可看到。"}</p>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}
