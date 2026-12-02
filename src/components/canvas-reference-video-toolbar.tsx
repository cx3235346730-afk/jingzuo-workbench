"use client";

import { Popover } from "@base-ui/react/popover";
import { NodeToolbar, Position } from "@xyflow/react";
import { Captions, ChevronDown, Copy, Download, Expand, Film, ScanEye, SkipBack, SkipForward, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import styles from "./canvas-node-effects.module.css";

type Props = {
  nodeId: string;
  below: boolean;
  duration: number;
  extracting: boolean;
  note: string;
  onExtract: (seconds: number) => void;
  onNote: (value: string) => void;
  onAnalyze: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDownload: () => void;
  onPreview: () => void;
};

export function ReferenceVideoToolbar({ nodeId, below, duration, extracting, note, onExtract, onNote, onAnalyze, onDuplicate, onDelete, onDownload, onPreview }: Props) {
  const [seconds, setSeconds] = useState("0");
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const attachToolbar = useCallback((element: HTMLDivElement | null) => {
    setContainer(element?.closest<HTMLElement>(".qyh-node-canvas") ?? null);
  }, []);
  const validTime = seconds.trim() !== "" && Number.isFinite(Number(seconds)) && Number(seconds) >= 0 && Number(seconds) <= duration;
  const side = below ? "top" : "bottom";
  return <NodeToolbar nodeId={nodeId} isVisible position={below ? Position.Bottom : Position.Top} offset={12}>
    <div className={`${styles.referenceToolbar} nodrag nopan nowheel`} role="toolbar" aria-label="参考视频工具"
      ref={attachToolbar} onPointerDown={e => e.stopPropagation()}>
      <button type="button" onClick={onAnalyze} title="创建文本节点分析视频"><Film /><span>视频分析</span></button>
      <span className={styles.referenceDivider} />
      <button type="button" title="提取首帧" aria-label="提取首帧" disabled={!duration || extracting} onClick={() => onExtract(0)}><SkipBack /><span>首帧</span></button>
      <button type="button" title="提取尾帧" aria-label="提取尾帧" disabled={!duration || extracting} onClick={() => onExtract(Math.max(0, duration - .04))}><SkipForward /><span>尾帧</span></button>
      <Popover.Root>
        <Popover.Trigger title="按时间提取画面"><ScanEye /><span>提取画面</span><ChevronDown /></Popover.Trigger>
        <Popover.Portal container={container}><Popover.Positioner className={styles.referencePositioner} side={side} sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={styles.referencePopup} aria-label="按时间提取画面">
            <label>时间（秒）<input type="number" min={0} max={duration} step="0.1" value={seconds} onChange={e => setSeconds(e.target.value)} /></label>
            <button type="button" disabled={!validTime || !duration || extracting} onClick={() => onExtract(Number(seconds))}>{extracting ? "提取中" : "提取帧"}</button>
          </Popover.Popup>
        </Popover.Positioner></Popover.Portal>
      </Popover.Root>
      <Popover.Root>
        <Popover.Trigger title="更多素材操作"><span>更多</span><ChevronDown /></Popover.Trigger>
        <Popover.Portal container={container}><Popover.Positioner className={styles.referencePositioner} side={side} sideOffset={6} collisionPadding={8}>
          <Popover.Popup className={styles.referencePopup} aria-label="更多素材操作">
            <label><span><Captions size={14} />素材备注</span><textarea value={note} onChange={e => onNote(e.target.value)} /></label>
            <button type="button" onClick={onDuplicate}><Copy size={14} />复制节点</button>
            <button type="button" onClick={onDelete}><Trash2 size={14} />删除节点</button>
          </Popover.Popup>
        </Popover.Positioner></Popover.Portal>
      </Popover.Root>
      <span className={styles.referenceDivider} />
      <button type="button" aria-label="下载参考视频" title="下载参考视频" onClick={onDownload}><Download /></button>
      <button type="button" aria-label="放大参考视频" title="放大参考视频" onClick={onPreview}><Expand /></button>
    </div>
  </NodeToolbar>;
}
