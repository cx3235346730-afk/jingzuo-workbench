import { copyFile, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";
import { cleanVideoOutputTitle } from "@/lib/video/batch";
import { dataDir, videoRecordsBackupFile, videoRecordsFile } from "../paths";
import { withFileLock } from "../file-lock";

export type VideoRecord = {
  id: string;
  draftId?: string;
  requestFingerprint?: string;
  title: string;
  category: "视频";
  source: string;
  videoUrl?: string;
  posterUrl?: string;
  error?: string;
  prompt: string;
  createdAt: number;
  attempts?: number;
  lastSubmittedAt?: number;
  generationState?: "queued" | "submitting" | "running";
  generationStartedAt?: number;
  taskId?: string;
  progressPercent?: number;
  status: "completed" | "submitted" | "failed" | "cancelled";
  mode: string;
  model: string;
  duration: string;
  ratio: string;
  quality: string;
  libtvSettings: { model: string; ratio: string; resolution: string; duration: number; count: number };
  libtvNodeName: string;
  libtvNodeKey?: string;
  libtvProjectUuid: string;
  libtvProjectName?: string;
  libtvProjectUrl: string;
};

const temporaryVerificationRecordIds = new Set([
  "libtv-video-1786630128636",
  "libtv-video-1786630784106",
  "libtv-video-1786630812335",
  "libtv-video-1786630821610",
  "libtv-video-1786630844165",
]);

function removeTemporaryVerificationRecords(records: VideoRecord[]) {
  return records
    .filter((record) => !temporaryVerificationRecordIds.has(record.id))
    .map((record) => {
      const title = cleanVideoOutputTitle(record.title);
      return title === record.title ? record : { ...record, title };
    });
}

const retryableRecordFileErrorCodes = new Set(["EACCES", "EBUSY", "EPERM"]);

export function isRetryableVideoRecordFileError(error: unknown) {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return typeof code === "string" && retryableRecordFileErrorCodes.has(code);
}

/** Video reference data URLs can be several megabytes and are not needed once
 *  the reference has been uploaded to LibTV. Keeping them in every status write
 *  made Windows file replacement slow enough for antivirus/indexer locks to
 *  surface as intermittent EPERM failures. */
export function compactVideoRecordsForStorage(records: VideoRecord[]) {
  return records.map((record) => record.source.startsWith("data:")
    ? { ...record, source: record.videoUrl ?? "" }
    : record);
}

type ReplaceFileOperations = {
  attempts?: number;
  copy?: typeof copyFile;
  pause?: (milliseconds: number) => Promise<void>;
  rename?: typeof rename;
};

/** Windows can briefly lock the destination while virus scanners or file
 *  indexers inspect it. Retry the atomic rename, then fall back to overwriting
 *  from the already-synced temporary file while the backup remains available. */
export async function replaceVideoRecordsFile(
  temporaryFile: string,
  destinationFile: string,
  operations: ReplaceFileOperations = {},
) {
  const attempts = Math.max(1, operations.attempts ?? 7);
  const renameFile = operations.rename ?? rename;
  const copyTemporaryFile = operations.copy ?? copyFile;
  const pause = operations.pause ?? ((milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await renameFile(temporaryFile, destinationFile);
      return;
    } catch (error) {
      if (!isRetryableVideoRecordFileError(error)) throw error;
      lastError = error;
      if (attempt < attempts - 1) await pause(Math.min(25 * (2 ** attempt), 400));
    }
  }

  try {
    await copyTemporaryFile(temporaryFile, destinationFile);
  } catch (fallbackError) {
    throw new AggregateError([lastError, fallbackError], "视频任务记录文件暂时被 Windows 占用，保存失败。");
  }
}

export async function readVideoRecords(): Promise<VideoRecord[]> {
  try {
    const content = await readFile(videoRecordsFile, "utf8");
    const parsed = JSON.parse(content) as unknown;
    return Array.isArray(parsed) ? removeTemporaryVerificationRecords(parsed as VideoRecord[]) : [];
  } catch {
    try {
      const backupContent = await readFile(videoRecordsBackupFile, "utf8");
      const backup = JSON.parse(backupContent) as unknown;
      return Array.isArray(backup) ? removeTemporaryVerificationRecords(backup as VideoRecord[]) : [];
    } catch {
      return [];
    }
  }
}

async function writeVideoRecordsAtomically(records: VideoRecord[]) {
  await mkdir(dataDir, { recursive: true });
  const temporaryFile = path.join(dataDir, `qyh-video-records-${process.pid}-${Date.now()}.tmp`);
  let temporaryHandle: Awaited<ReturnType<typeof open>> | null = null;

  try {
    temporaryHandle = await open(temporaryFile, "wx");
    await temporaryHandle.writeFile(JSON.stringify(compactVideoRecordsForStorage(records), null, 2), "utf8");
    await temporaryHandle.sync().catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "EPERM" && error.code !== "EINVAL" && error.code !== "ENOTSUP") throw error;
    });
    await temporaryHandle.close();
    temporaryHandle = null;

    await copyFile(videoRecordsFile, videoRecordsBackupFile).catch(() => undefined);
    await replaceVideoRecordsFile(temporaryFile, videoRecordsFile);

    const committedFile = await open(videoRecordsFile, "r");
    try {
      await committedFile.sync().catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "EPERM" && error.code !== "EINVAL" && error.code !== "ENOTSUP") throw error;
      });
    } finally {
      await committedFile.close();
    }
  } finally {
    if (temporaryHandle) await temporaryHandle.close().catch(() => undefined);
    await rm(temporaryFile, { force: true }).catch(() => undefined);
  }
}

let videoRecordsWriteQueue: Promise<void> = Promise.resolve();

export async function updateVideoRecords(updater: (records: VideoRecord[]) => VideoRecord[]) {
  const pendingWrite = videoRecordsWriteQueue.then(async () => {
    await mkdir(dataDir, { recursive: true });
    await withFileLock(`${videoRecordsFile}.lock`, async () => {
      const records = await readVideoRecords();
      const nextRecords = updater(records);
      const hasChanges = nextRecords.length !== records.length
        || nextRecords.some((record, index) => record !== records[index]);
      if (!hasChanges) return;
      await writeVideoRecordsAtomically(nextRecords);
    });
  });
  videoRecordsWriteQueue = pendingWrite.catch(() => undefined);
  await pendingWrite;
}

export async function writeVideoRecord(record: VideoRecord) {
  await updateVideoRecords((records) => [record, ...records.filter((item) => item.id !== record.id)]);
}
