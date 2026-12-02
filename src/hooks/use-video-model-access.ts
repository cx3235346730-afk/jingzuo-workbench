import { useCallback, useEffect, useRef, useState } from "react";
import { checkVideoCloudAccess, type CloudCatalog } from "@/lib/video-model-selection";
import type { H3ServiceStatus } from "@/types/local-h3";

export function useVideoModelAccess() {
  const [local, setLocal] = useState<H3ServiceStatus | null>(null);
  const [cloud, setCloud] = useState<CloudCatalog | null>(null);
  const revision = useRef({ value: 0 });
  const pendingCloud = useRef<Promise<CloudCatalog> | null>(null);
  const refresh = useCallback(() => {
    const current = ++revision.current.value;
    fetch("/api/local-h3", { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error();
      return await response.json() as H3ServiceStatus;
    }).then(status => { if (revision.current.value === current) setLocal(status); })
      .catch(() => { if (revision.current.value === current) setLocal({ ready: false, available: false, referenceReady: false, referenceMessage: "本地 H3 未连接", missingModels: [], running: 0, queued: 0, message: "本地 H3 未连接" }); });
    setCloud(previous => previous?.authorized ? previous : null);
    pendingCloud.current ??= checkVideoCloudAccess().finally(() => { pendingCloud.current = null; });
    void pendingCloud.current.then(status => { if (revision.current.value === current) setCloud(status); });
  }, []);
  useEffect(() => {
    const pending = revision.current;
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => { pending.value++; window.removeEventListener("focus", refresh); window.removeEventListener("online", refresh); };
  }, [refresh]);
  return { local, cloud, refresh };
}
