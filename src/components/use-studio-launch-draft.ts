"use client";

import { useEffect, useRef } from "react";
import type { VideoComposerSettings, VideoCreationAction } from "@/lib/video/composer-settings";

export type StudioReferenceImage = { id: string; name: string; dataUrl: string; mimeType: string; sizeBytes: number; originalSizeBytes?: number };
export type StudioLaunchDraft = { id: number; text: string; videoSettings?: VideoComposerSettings; videoAction?: VideoCreationAction; referenceImages?: StudioReferenceImage[] };

/** Apply an explicit workbench handoff once, after the tool restores its own draft. */
export function useStudioLaunchDraft(draft: StudioLaunchDraft | undefined, ready: boolean, apply: (text: string, draft: StudioLaunchDraft) => void) {
  const appliedId = useRef<number | null>(null);
  useEffect(() => {
    if (!ready || !draft || draft.id === appliedId.current) return;
    appliedId.current = draft.id;
    apply(draft.text, draft);
  }, [draft, ready, apply]);
}
