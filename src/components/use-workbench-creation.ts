"use client";

import { useEffect, useRef, useState } from "react";
import { requestWorkbenchCreation, type WorkbenchCreationInput, type WorkbenchResult, type WorkbenchVideo } from "@/lib/workbench-creation";
import type { ChatWireMessage } from "@/server/lib/providers/types";
import { applyWorkbenchVideoUpdates, getPersistableWorkbenchResults, getScriptVideoBlockReason, getWorkbenchPendingVideoIds, hasIndependentScriptFullVideo, requestScriptVideo, requestScriptVideoBatch, updateScriptVideoSettings as applyScriptVideoSettings } from "@/lib/workbench-script-video";
import type { VideoComposerSettings } from "@/lib/video/composer-settings";
import { readWorkbenchScriptReferences, saveWorkbenchScriptReferences } from "@/lib/workbench-script-references";
import { archiveWorkbenchResultView, createWorkbenchResultView, getSessionWorkbenchBatches, mergeWorkbenchHistory, parseWorkbenchHistory, publishWorkbenchResultView, WORKBENCH_HISTORY_KEY, WORKBENCH_LEGACY_RESULTS_KEY, WORKBENCH_SESSION_BATCHES_KEY } from "@/lib/workbench-history";

export function useWorkbenchCreation() {
  const [results, setResults] = useState<WorkbenchResult[]>([]);
  const [sessionBatchIds, setSessionBatchIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const submitting = useRef(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyWarning, setHistoryWarning] = useState("");
  const [resultView, setResultView] = useState(createWorkbenchResultView);
  const resultViewRef = useRef(resultView);
  const segmentLocks = useRef(new Set<string>());
  const [submittingSegments, setSubmittingSegments] = useState<string[]>([]);
  const [segmentErrors, setSegmentErrors] = useState<Record<string, string>>({});
  const pendingIds = getWorkbenchPendingVideoIds(results).join(",");

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        let saved: WorkbenchResult[] = [];
        let session: WorkbenchResult[] = [];
        let sessionBatches: WorkbenchResult[] = [];
        try { saved = parseWorkbenchHistory(localStorage.getItem(WORKBENCH_HISTORY_KEY)); } catch { /* Private browsing may deny storage. */ }
        try { session = parseWorkbenchHistory(sessionStorage.getItem(WORKBENCH_LEGACY_RESULTS_KEY)); } catch { /* Restore either available store. */ }
        try { sessionBatches = parseWorkbenchHistory(sessionStorage.getItem(WORKBENCH_SESSION_BATCHES_KEY)).filter(item => item.kind === "batch"); } catch { /* Session storage is optional. */ }
        const savedResults = mergeWorkbenchHistory(mergeWorkbenchHistory(saved, sessionBatches), session);
        const hydrated = await Promise.all(savedResults.map(async item => item.scriptSource ? { ...item, scriptSource: { ...item.scriptSource, referenceImages: item.scriptSource.referenceImages ?? await readWorkbenchScriptReferences(item.id).catch(() => []) } } : item));
        if (active) {
          setResults(current => mergeWorkbenchHistory(hydrated, current));
          setSessionBatchIds(current => [...new Set([...sessionBatches.map(item => item.id), ...current])]);
        }
      } catch { /* A damaged optional history must not block creation. */ }
      if (active) setHistoryReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!historyReady) return;
    const saved = JSON.stringify(getPersistableWorkbenchResults(results));
    let persistent = false;
    let session = false;
    try {
      localStorage.setItem(WORKBENCH_HISTORY_KEY, saved);
      persistent = true;
    } catch { /* Storage limits do not interrupt an active generation. */ }
    try {
      sessionStorage.setItem(WORKBENCH_LEGACY_RESULTS_KEY, saved);
      session = true;
    } catch { /* Preserve in-memory work even when both stores are full. */ }
    // Promise scheduling keeps optional persistence outside the render cycle.
    void Promise.resolve().then(() => setHistoryWarning(persistent ? "" : session ? "制作记录暂存于当前会话，关闭此浏览器窗口后可能无法恢复。" : "浏览器存储不可用，请及时下载作品；本次记录仅保留在当前页面。"));
  }, [results, historyReady]);

  useEffect(() => {
    if (!historyReady) return;
    try { sessionStorage.setItem(WORKBENCH_SESSION_BATCHES_KEY, JSON.stringify(getSessionWorkbenchBatches(results, sessionBatchIds))); }
    catch { /* Keep the active session in memory if storage is unavailable. */ }
  }, [results, sessionBatchIds, historyReady]);

  const archiveCurrentResults = () => {
    const next = archiveWorkbenchResultView(resultViewRef.current);
    resultViewRef.current = next;
    setResultView(next);
    setError("");
  };

  useEffect(() => {
    if (!pendingIds) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const ids = pendingIds.split(",");
        const videos: WorkbenchVideo[] = [];
        for (let start = 0; start < ids.length; start += 20) {
          const response = await fetch(`/api/libtv/video?ids=${encodeURIComponent(ids.slice(start, start + 20).join(","))}`, { cache: "no-store", signal: controller.signal });
          const data = await response.json() as { records?: WorkbenchVideo[]; error?: string };
          if (!response.ok || !Array.isArray(data.records)) throw new Error(data.error || "暂时无法读取进度，正在重试。");
          videos.push(...data.records);
        }
        if (!controller.signal.aborted) setResults(current => applyWorkbenchVideoUpdates(current, videos));
        setPollError("");
      } catch (failure) {
        if (!controller.signal.aborted) setPollError(failure instanceof Error ? failure.message : "暂时无法读取进度，正在重试。");
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void refresh(), 5000);
      }
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [pendingIds]);

  const submit = async (input: Omit<WorkbenchCreationInput, "history">) => {
    if (submitting.current) return;
    const batchMode = input.mode === "video" && input.videoCreationMode === "batch";
    if (batchMode ? !(input.batchPrompts ?? [input.prompt]).some(prompt => prompt.trim()) : !input.prompt.trim() && !input.referenceImages.length) {
      setError(batchMode ? "请至少填写一条视频提示词。" : "请先填写创作想法或上传参考图片。");
      return;
    }
    submitting.current = true;
    setBusy(true); setError("");
    const submittedRevision = resultViewRef.current.revision;
    const controller = new AbortController();
    const kind = input.mode === "video" ? input.videoCreationMode : input.mode;
    const history: ChatWireMessage[] = results.filter(item => item.kind === kind && item.text).flatMap(item => [
      { role: "user" as const, content: item.prompt }, { role: "assistant" as const, content: item.text! },
    ]);
    try {
      const result = await requestWorkbenchCreation({ ...input, history }, controller.signal);
      if (result.scriptSource?.referenceImages?.length) await saveWorkbenchScriptReferences(result.id, result.scriptSource.referenceImages).catch(() => undefined);
      setResults(current => [...current, result]);
      if (result.kind === "batch") {
        setSessionBatchIds(current => current.includes(result.id) ? current : [...current, result.id]);
      } else {
        const next = publishWorkbenchResultView(resultViewRef.current, result.id, submittedRevision);
        resultViewRef.current = next;
        setResultView(next);
      }
      return result;
    } catch (failure) {
      if (resultViewRef.current.revision === submittedRevision) setError(failure instanceof Error ? failure.message : "创作失败，请重试。");
    } finally {
      submitting.current = false; setBusy(false);
    }
  };

  const generateScriptVideo = async (resultId: string, segmentIndex: number) => {
    const key = `${resultId}:${segmentIndex}`;
    if (segmentLocks.current.has(key)) return;
    const result = results.find(item => item.id === resultId);
    if (!result?.scriptPlan) return;
    const existing = result.scriptVideos?.[segmentIndex];
    if (existing?.status === "submitted" || existing?.status === "completed") return;
    segmentLocks.current.add(key);
    setSubmittingSegments(current => [...current, key]);
    setSegmentErrors(current => ({ ...current, [key]: "" }));
    try {
      const video = await requestScriptVideo(result, segmentIndex);
      setResults(current => current.map(item => item.id === resultId ? { ...item, scriptVideos: { ...item.scriptVideos, [segmentIndex]: video } } : item));
    } catch (failure) {
      setSegmentErrors(current => ({ ...current, [key]: failure instanceof Error ? failure.message : "视频提交失败，请稍后重试。" }));
    } finally {
      segmentLocks.current.delete(key);
      setSubmittingSegments(current => current.filter(item => item !== key));
    }
  };

  const generateAllScriptVideos = async (resultId: string) => {
    const result = results.find(item => item.id === resultId);
    if (!result?.scriptPlan) return;
    const indexes = result.scriptPlan.segments
      .filter(segment => {
        const video = result.scriptVideos?.[segment.index];
        return (!video || video.status === "cancelled") && !getScriptVideoBlockReason(result, segment.index);
      })
      .map(segment => segment.index)
      .filter(index => !segmentLocks.current.has(`${resultId}:${index}`));
    if (!indexes.length) return;

    const keys = indexes.map(index => `${resultId}:${index}`);
    keys.forEach(key => segmentLocks.current.add(key));
    setSubmittingSegments(current => [...new Set([...current, ...keys])]);
    setSegmentErrors(current => Object.fromEntries(Object.entries(current).map(([key, message]) => [key, keys.includes(key) ? "" : message])));
    try {
      const submitted = await requestScriptVideoBatch(result, indexes);
      setResults(current => current.map(item => item.id !== resultId ? item : {
        ...item,
        scriptVideos: {
          ...item.scriptVideos,
          ...Object.fromEntries(submitted.map(({ index, video }) => [index, video])),
        },
      }));
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "批量视频提交失败，请稍后重试。";
      setSegmentErrors(current => ({ ...current, ...Object.fromEntries(keys.map(key => [key, message])) }));
    } finally {
      keys.forEach(key => segmentLocks.current.delete(key));
      setSubmittingSegments(current => current.filter(key => !keys.includes(key)));
    }
  };

  const cancelVideo = async (id: string) => {
    if (updatingId) return;
    setUpdatingId(id); setError("");
    try {
      const response = await fetch(`/api/libtv/video?ids=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await response.json() as { records?: WorkbenchVideo[]; error?: string };
      if (!response.ok) throw new Error(data.error || "取消失败，请重试。");
      const video = data.records?.find(item => item.id === id);
      if (!video) throw new Error(data.error || "未收到取消结果，请稍后再试。");
      setResults(current => applyWorkbenchVideoUpdates(current, [video]));
    } catch (failure) { setError(failure instanceof Error ? failure.message : "取消失败。"); }
    finally { setUpdatingId(null); }
  };

  const retryVideo = async (id: string) => {
    if (updatingId) return;
    setUpdatingId(id); setError("");
    try {
      const response = await fetch("/api/libtv/video", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const data = await response.json() as { record?: WorkbenchVideo; error?: string };
      if (!response.ok || !data.record?.id) throw new Error(data.error || "视频重试失败，请稍后再试。");
      setResults(current => applyWorkbenchVideoUpdates(current, [data.record!]));
    } catch (failure) { setError(failure instanceof Error ? failure.message : "视频重试失败。"); }
    finally { setUpdatingId(null); }
  };

  const dismissResult = (id: string) => {
    setSessionBatchIds(current => current.filter(currentId => currentId !== id));
    const next = { ...resultViewRef.current, currentIds: resultViewRef.current.currentIds.filter(currentId => currentId !== id) };
    resultViewRef.current = next;
    setResultView(next);
  };
  const updateScriptVideoSettings = (resultId: string, index: number, change: Partial<VideoComposerSettings>) => {
    const result = results.find(item => item.id === resultId);
    if (!result) return;
    const shared = index === 0 && !hasIndependentScriptFullVideo(result);
    if (shared ? [...segmentLocks.current].some(key => key.startsWith(`${resultId}:`)) : segmentLocks.current.has(`${resultId}:${index}`)) return;
    setResults(current => current.map(result => result.id === resultId ? applyScriptVideoSettings(result, index, change) : result));
  };
  const currentResults = results.filter(result => resultView.currentIds.includes(result.id));
  const sessionBatches = getSessionWorkbenchBatches(results, sessionBatchIds);
  return { results, currentResults, sessionBatches, draftRevision: resultView.revision, busy, error, pollError, historyWarning, updatingId, submittingSegments, segmentErrors, submit, generateScriptVideo, generateAllScriptVideos, updateScriptVideoSettings, cancelVideo, retryVideo, archiveCurrentResults, dismissResult };
}
