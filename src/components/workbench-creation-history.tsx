"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, History, X } from "lucide-react";
import type { WorkbenchResult } from "@/lib/workbench-creation";
import { getWorkbenchResultLabel, getWorkbenchResultStatus } from "@/lib/workbench-history";
import { getWorkbenchPendingVideoIds } from "@/lib/workbench-script-video";
import { getWorkbenchDownloadableVideos } from "@/lib/video/selection";
import { VideoSelectionArea, VideoSelectionCheckbox, useVideoSelection } from "./video-selection-area";
import styles from "./studio-workbench-home.module.css";

function HistoryRecords({ results, submittingSegments, renderResult }: {
  results: WorkbenchResult[]; submittingSegments: string[]; renderResult: (result: WorkbenchResult) => ReactNode;
}) {
  const [expandedId, onExpand] = useState<string | null>(null);
  const selection = useVideoSelection();
  return <ol className={styles.historyList}>
    {[...results].reverse().map(result => {
      const expanded = expandedId === result.id;
      const submitting = submittingSegments.some(key => key.startsWith(`${result.id}:`));
      const ids = getWorkbenchDownloadableVideos(result).map(video => video.id);
      const allSelected = ids.length > 0 && ids.every(id => selection?.selected.has(id));
      return <li key={result.id} className={styles.historyItem}>
        <div className={styles.historyRow}>
          <VideoSelectionCheckbox ids={ids} label={`选择记录：${getWorkbenchResultLabel(result)} · ${ids.length} 个已完成视频`} />
          <button type="button" className={styles.historyTrigger} data-video-select-toggle data-video-select-ids={selection?.active && ids.length ? JSON.stringify(ids) : undefined} data-video-selected={selection?.active && allSelected} aria-expanded={selection?.active ? undefined : expanded} aria-pressed={selection?.active && ids.length ? allSelected : undefined} aria-controls={`workbench-history-${result.id}`} onClick={() => {
            if (selection?.active && ids.length) selection.toggle(ids);
            else onExpand(expanded ? null : result.id);
          }}>
            <span className={styles.historyCopy}><span className={styles.historyTitle}><strong>{getWorkbenchResultLabel(result)}</strong><time dateTime={result.createdAt ? new Date(result.createdAt).toISOString() : undefined}>{result.createdAt ? new Date(result.createdAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "较早记录"}</time></span><span className={styles.historyPrompt}>{result.prompt || "基于参考素材创作"}</span></span>
            <span className={styles.historyStatus}>{getWorkbenchResultStatus(result, submitting)}</span>{!selection?.active && <ChevronDown size={16} />}
          </button>
          {selection?.active && <button type="button" className={styles.historyExpand} data-video-select-open aria-label={`${expanded ? "收起" : "展开"}创作记录：${getWorkbenchResultLabel(result)}`} aria-expanded={expanded} aria-controls={`workbench-history-${result.id}`} onClick={() => onExpand(expanded ? null : result.id)}><ChevronDown size={16} /></button>}
        </div>
        <div id={`workbench-history-${result.id}`} hidden={!expanded}>{expanded && renderResult(result)}</div>
      </li>;
    })}
  </ol>;
}

export function WorkbenchCreationHistory({ id, open, onClose, results, submittingSegments, warning, renderResult }: {
  id: string;
  open: boolean;
  onClose: () => void;
  results: WorkbenchResult[];
  submittingSegments: string[];
  warning: string;
  renderResult: (result: WorkbenchResult) => ReactNode;
}) {
  const pending = getWorkbenchPendingVideoIds(results).length;
  return <section id={id} hidden={!open} className={styles.creationHistory} aria-label="制作记录">
    {open && <>
    <div className={styles.historyHeading}><div><History size={16} /><h2>制作记录</h2><small>{results.length} 次创作{pending ? ` · ${pending} 条生成中` : ""}</small></div><button type="button" aria-label="收起制作记录" onClick={onClose}><X size={16} /></button></div>
    {results.length ? <VideoSelectionArea videos={results.flatMap(getWorkbenchDownloadableVideos)} label="制作记录视频批量选择" className={styles.historySelection}>
      <p className={styles.historyNote}>修改输入会收起当前结果，不会取消已提交的制作。当前浏览器保留最近 30 条记录，进行中的制作持续保留。</p>
      {warning && <p className={styles.historyNote} role="status">{warning}</p>}
      <HistoryRecords results={results} submittingSegments={submittingSegments} renderResult={renderResult} />
    </VideoSelectionArea> : <p className={styles.historyNote}>暂无制作记录，完成创作后会显示在这里。</p>}
    </>}
  </section>;
}
