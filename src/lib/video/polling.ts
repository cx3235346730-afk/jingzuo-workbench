export type VideoGenerationStatus = "completed" | "submitted" | "failed" | "cancelled";

export type VideoPollingUpdate = {
  id: number | string;
  draftId?: string;
  title?: string;
  status: VideoGenerationStatus;
  source?: string;
  videoUrl?: string;
  error?: string;
  generationState?: "queued" | "submitting" | "running";
  progressPercent?: number;
};

type VideoPollingTarget = {
  id: number | string;
  draftId?: string;
  title?: string;
  status?: VideoGenerationStatus;
  source?: string;
  videoUrl?: string;
  error?: string;
  generationState?: VideoPollingUpdate["generationState"];
  progressPercent?: number;
};

/** Keeps polling payloads small. In particular, it never returns a record's
 *  source field because submitted records can contain multi-megabyte data URLs. */
export function toVideoPollingUpdate(record: VideoPollingTarget & { status: VideoGenerationStatus }): VideoPollingUpdate {
  return {
    id: record.id,
    ...(record.draftId ? { draftId: record.draftId } : {}),
    ...(record.title ? { title: record.title } : {}),
    status: record.status,
    ...(record.videoUrl ? { source: record.videoUrl } : {}),
    ...(record.videoUrl ? { videoUrl: record.videoUrl } : {}),
    ...(record.error ? { error: record.error } : {}),
    ...(record.generationState ? { generationState: record.generationState } : {}),
    ...(record.progressPercent !== undefined ? { progressPercent: record.progressPercent } : {}),
  };
}

/** Reuses the existing array and record objects while the polled state has not
 *  changed, preventing a status check from repainting the entire workspace. */
export function reconcileVideoPollingUpdates<T extends VideoPollingTarget>(
  current: T[],
  updates: VideoPollingUpdate[],
): T[] {
  if (!current.length || !updates.length) return current;

  const updatesById = new Map(updates.map((update) => [String(update.id), update]));
  let changed = false;
  const next = current.map((record) => {
    const update = updatesById.get(String(record.id));
    if (!update) return record;

    const patch: Partial<VideoPollingTarget> = { status: update.status };
    if (update.draftId !== undefined) patch.draftId = update.draftId;
    if (update.title !== undefined) patch.title = update.title;
    if (update.source !== undefined) patch.source = update.source;
    else if (update.videoUrl !== undefined) patch.source = update.videoUrl;
    if (update.videoUrl !== undefined) patch.videoUrl = update.videoUrl;
    if (update.error !== undefined) patch.error = update.error;
    if (update.generationState !== undefined || update.status !== "submitted") patch.generationState = update.generationState;
    if (update.progressPercent !== undefined) patch.progressPercent = update.progressPercent;

    const recordChanged = Object.entries(patch).some(([key, value]) => (
      record[key as keyof VideoPollingTarget] !== value
    ));
    if (!recordChanged) return record;

    changed = true;
    return { ...record, ...patch } as T;
  });

  return changed ? next : current;
}
