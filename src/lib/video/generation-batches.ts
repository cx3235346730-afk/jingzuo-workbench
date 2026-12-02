export type VideoGenerationBatch<T> = {
  id: string;
  draftPageIndex: number | null;
  createdAt: number;
  videos: T[];
};

/** Keeps generation batches in submission order while making repeated API
 * responses for the same client batch idempotent. */
export function appendVideoGenerationBatch<T>(
  batches: VideoGenerationBatch<T>[],
  batch: VideoGenerationBatch<T>,
) {
  return [...batches.filter((item) => item.id !== batch.id), batch]
    .sort((left, right) => left.createdAt - right.createdAt);
}

/** Re-analysis collapses every existing result group without changing their
 * order. The next generated batch is appended separately and remains open. */
export function collapseVideoGenerationBatches<T>(
  collapsedBatchIds: string[],
  batches: VideoGenerationBatch<T>[],
) {
  return [...new Set([...collapsedBatchIds, ...batches.map((batch) => batch.id)])];
}

export function getVideoDraftBatchPageIndex(draftId: string | undefined, pageSize = 10) {
  const match = draftId?.match(/^video-draft-(\d+)$/);
  if (!match) return null;
  const versionNumber = Number.parseInt(match[1], 10);
  if (!Number.isFinite(versionNumber) || versionNumber < 1) return null;
  return Math.floor((versionNumber - 1) / Math.max(1, pageSize));
}
