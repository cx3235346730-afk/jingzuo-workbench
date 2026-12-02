import { readFile } from "node:fs/promises";
import { videoDownloadRecoveryFile } from "../paths";

export type RecoveredVideoDownload = {
  title: string;
  videoUrl: string;
  projectUuid: string;
  projectName: string;
  projectCreatedAt: number;
  nodeKey: string;
  status: "completed";
};

function normalizeTitle(value: string) {
  return value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

function normalizeRecoveredVideoDownload(value: unknown): RecoveredVideoDownload | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<RecoveredVideoDownload>;
  if (
    typeof record.title !== "string"
    || !record.title.trim()
    || typeof record.videoUrl !== "string"
    || !/^https?:\/\//i.test(record.videoUrl)
    || typeof record.projectUuid !== "string"
    || typeof record.projectName !== "string"
    || typeof record.projectCreatedAt !== "number"
    || typeof record.nodeKey !== "string"
  ) return null;

  return {
    title: record.title.trim(),
    videoUrl: record.videoUrl,
    projectUuid: record.projectUuid,
    projectName: record.projectName,
    projectCreatedAt: record.projectCreatedAt,
    nodeKey: record.nodeKey,
    status: "completed",
  };
}

export async function readRecoveredVideoDownloads(): Promise<RecoveredVideoDownload[]> {
  try {
    const parsed = JSON.parse(await readFile(videoDownloadRecoveryFile, "utf8")) as unknown;
    return Array.isArray(parsed)
      ? parsed.map(normalizeRecoveredVideoDownload).filter((record): record is RecoveredVideoDownload => Boolean(record))
      : [];
  } catch {
    return [];
  }
}

/** Resolve only against server-owned LibTV history. The old page still sends
 * the original title even after its short-lived task id has been evicted. */
export function selectRecoveredVideoDownload(
  records: RecoveredVideoDownload[],
  requestedId: string,
  requestedTitle: string,
) {
  const normalizedRequestedTitle = normalizeTitle(requestedTitle.trim().replace(/\.mp4$/i, ""));
  if (!normalizedRequestedTitle) return undefined;

  const candidates = records.filter((record) => normalizeTitle(record.title) === normalizedRequestedTitle);
  if (candidates.length <= 1) return candidates[0];

  const requestedTimestamp = Number.parseInt(requestedId.match(/^libtv-video-(\d+)$/)?.[1] ?? "", 10);
  if (!Number.isFinite(requestedTimestamp)) return undefined;

  return candidates
    .filter((record) => record.projectCreatedAt <= requestedTimestamp)
    .sort((left, right) => right.projectCreatedAt - left.projectCreatedAt)[0];
}
