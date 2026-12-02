"use client";

import { useEffect, useState } from "react";
import type { OfficeScope } from "@/lib/chuhaijiang/office";
import { api } from "./api";
import { BatchPublish } from "./batch-publish";
import { ChannelDaily } from "./channel-daily";
import { RecentVideos } from "./recent-videos";
import "./workbench.css";

type Status = { connected: boolean; sharedScope?: OfficeScope; account?: { channel: string } };

export function OfficeWorkbench({ active = true, embedded = false }: { active?: boolean; embedded?: boolean }) {
  const [mode, setMode] = useState<"videos" | "daily" | "publish">("videos");
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api<Status>(undefined, controller.signal).then(setStatus).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [reload]);
  const connected = !!status?.connected && !!status.sharedScope;
  return <div className="chj-panel">
    {!embedded && <section className="chj-account"><h2>出海匠 · 办公室工作台</h2></section>}
    {!connected ? <section><p role="status">{error || (status ? "办公室共享尚未开启，请联系工作台主机管理员。" : "正在连接办公室共享账号…")}</p>
      {(error || status) && <button type="button" className="chj-link" onClick={() => { setStatus(undefined); setError(""); setReload(n => n+1); }}>重新连接</button>}</section> :
    <><div className="chj-mode" role="group" aria-label="工作模式">
      <button aria-pressed={mode === "videos"} onClick={() => setMode("videos")}>全部账号视频</button>
      {status.sharedScope === "publish" && <button aria-pressed={mode === "publish"} onClick={() => setMode("publish")}>批量发布</button>}
      <button aria-pressed={mode === "daily"} onClick={() => setMode("daily")}>渠道号日报</button>
    </div>
    {mode === "videos" && <RecentVideos connected active={active} />}
    {mode === "daily" && <ChannelDaily connected active={active} checking={false} />}
    {status.sharedScope === "publish" && <BatchPublish connected active={active && mode === "publish"} member={status.account?.channel === "member_connector"} />}
    </>}
  </div>;
}
