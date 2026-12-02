import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { creativeRecordsBackupFile, creativeRecordsFile, dataDir, projectRoot } from "../paths";
import { normalizeImageReview, type ImageDeliveryReview } from "@/lib/studio/image-review";
import { withFileLock } from "../file-lock";

export type CreativeRecord = {
  id: number | string;
  title: string;
  category: string;
  source: string;
  prompt: string;
  status?: "completed" | "submitted";
  createdAt?: number;
  mode?: string;
  model?: string;
  duration?: string;
  ratio?: string;
  quality?: string;
  imageReview?: ImageDeliveryReview;
};

export function normalizeRecord(value: unknown): CreativeRecord | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<CreativeRecord>;
  if ((typeof record.id !== "string" && typeof record.id !== "number") || typeof record.source !== "string" || !record.source) return null;

  return {
    id: record.id,
    title: typeof record.title === "string" && record.title.trim() ? record.title.trim() : "AI 创作",
    category: typeof record.category === "string" && record.category.trim() ? record.category.trim() : "主图",
    source: record.source,
    prompt: typeof record.prompt === "string" ? record.prompt : "",
    status: record.status === "submitted" ? "submitted" : "completed",
    createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
    ...(typeof record.mode === "string" ? { mode: record.mode } : {}),
    ...(typeof record.model === "string" ? { model: record.model } : {}),
    ...(typeof record.duration === "string" ? { duration: record.duration } : {}),
    ...(typeof record.ratio === "string" ? { ratio: record.ratio } : {}),
    ...(typeof record.quality === "string" ? { quality: record.quality } : {}),
    ...(normalizeImageReview(record.imageReview) ? { imageReview: normalizeImageReview(record.imageReview) } : {}),
  };
}

export async function readRecords(): Promise<CreativeRecord[]> {
  try {
    const parsed = JSON.parse(await readFile(creativeRecordsFile, "utf8")) as unknown;
    if (Array.isArray(parsed)) return parsed.map(normalizeRecord).filter((record): record is CreativeRecord => Boolean(record));
  } catch {
    try {
      const backup = JSON.parse(await readFile(creativeRecordsBackupFile, "utf8")) as unknown;
      if (Array.isArray(backup)) return backup.map(normalizeRecord).filter((record): record is CreativeRecord => Boolean(record));
    } catch {
      return [];
    }
  }
  return [];
}

async function writeRecords(records: CreativeRecord[]) {
  await mkdir(dataDir, { recursive: true });
  const temporaryFile = path.join(projectRoot, "data", `qyh-creative-records-${process.pid}-${Date.now()}.tmp`);
  try {
    await writeFile(temporaryFile, JSON.stringify(records, null, 2), "utf8");
    await copyFile(creativeRecordsFile, creativeRecordsBackupFile).catch(() => undefined);
    await rename(temporaryFile, creativeRecordsFile);
  } finally {
    await rm(temporaryFile, { force: true }).catch(() => undefined);
  }
}

let recordsWriteQueue: Promise<void> = Promise.resolve();

/** Prepends incoming records (deduping by id) so the newest generation always
 *  surfaces first. Writes are serialised to avoid losing records on concurrent
 *  saves from multiple browsers. */
export async function prependRecords(incoming: CreativeRecord[]): Promise<number> {
  const pendingWrite = recordsWriteQueue.then(async () => {
    await mkdir(dataDir, { recursive: true });
    await withFileLock(`${creativeRecordsFile}.lock`, async () => {
      const current = await readRecords();
      const incomingIds = new Set(incoming.map((record) => String(record.id)));
      await writeRecords([...incoming, ...current.filter((record) => !incomingIds.has(String(record.id)))]);
    });
  });
  recordsWriteQueue = pendingWrite.catch(() => undefined);
  await pendingWrite;
  return incoming.length;
}
