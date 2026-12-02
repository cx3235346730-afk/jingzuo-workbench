import type { WorkbenchResult } from "./workbench-creation";

export const WORKBENCH_HISTORY_KEY = "jingzuo-workbench-history";
export const WORKBENCH_LEGACY_RESULTS_KEY = "jingzuo-workbench-results";
export const WORKBENCH_SESSION_BATCHES_KEY = "jingzuo-workbench-session-batches";

/** Only batches explicitly created in this browser session belong below its composer. */
export function getSessionWorkbenchBatches(results: WorkbenchResult[], ids: string[]): WorkbenchResult[] {
  const visible = new Set(ids);
  return results.filter(result => result.kind === "batch" && visible.has(result.id));
}

export type WorkbenchResultView = { revision: number; currentIds: string[] };

export function createWorkbenchResultView(): WorkbenchResultView {
  return { revision: 0, currentIds: [] };
}

/** Editing starts a new draft, but never deletes or cancels previous work. */
export function archiveWorkbenchResultView(view: WorkbenchResultView): WorkbenchResultView {
  return { revision: view.revision + 1, currentIds: [] };
}

/** A response for a draft edited while awaiting AI belongs only in history. */
export function publishWorkbenchResultView(view: WorkbenchResultView, id: string, submittedRevision: number): WorkbenchResultView {
  return view.revision === submittedRevision ? { ...view, currentIds: [id] } : view;
}

export function parseWorkbenchHistory(value: string | null): WorkbenchResult[] {
  try {
    const saved: unknown = JSON.parse(value || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is WorkbenchResult => Boolean(
      item && typeof item === "object" && typeof item.id === "string" && typeof item.prompt === "string"
      && ["chat", "image", "video"].includes(item.mode)
      && ["chat", "image", "script", "video", "batch", "agent"].includes(item.kind),
    ));
  } catch { return []; }
}

export function mergeWorkbenchHistory(saved: WorkbenchResult[], session: WorkbenchResult[]): WorkbenchResult[] {
  const byId = new Map(saved.map(result => [result.id, result]));
  // The old session may contain a newer video status than the persistent copy.
  session.forEach(result => byId.set(result.id, result));
  return [...byId.values()].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export function getWorkbenchResultLabel(result: WorkbenchResult): string {
  return { batch: "批量视频", video: "商品视频", script: "视频脚本", image: "商品图片", agent: "Agent 创意", chat: "创意对话" }[result.kind];
}

export function getWorkbenchResultStatus(result: WorkbenchResult, submitting = false): string {
  if (submitting) return "正在提交";
  const videos = [result.video, ...(result.videos ?? []), ...Object.values(result.scriptVideos ?? {})].filter(video => Boolean(video));
  const pending = videos.filter(video => video?.status === "submitted").length;
  if (pending) return `${pending} 条生成中`;
  if (videos.some(video => video?.status === "failed")) return "有生成失败";
  if (videos.length && videos.every(video => video?.status === "cancelled")) return "已取消";
  return result.kind === "script" && !videos.length ? "脚本已就绪" : "已完成";
}
