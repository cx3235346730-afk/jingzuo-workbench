import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir, workspaceAssetsDir, workspaceBackupFile, workspaceFile } from "../paths";

export const WORKSPACE_SCHEMA_VERSION = 1;
const MAX_WORKSPACE_BYTES = 64 * 1024 * 1024;

export type WorkspaceState = {
  sessions?: unknown[];
  personas?: unknown[];
  personasReady?: boolean;
  customPersonas?: unknown[];
  customPersonasReady?: boolean;
  schemaVersion?: number;
  updatedAt?: number;
};

export function getMaxWorkspaceBytes() {
  return MAX_WORKSPACE_BYTES;
}

function withDefaults(value: Partial<WorkspaceState>): WorkspaceState {
  return {
    sessions: Array.isArray(value.sessions) ? value.sessions : [],
    personas: Array.isArray(value.personas) ? value.personas : [],
    personasReady: value.personasReady === true,
    customPersonas: Array.isArray(value.customPersonas) ? value.customPersonas : [],
    customPersonasReady: value.customPersonasReady === true,
    schemaVersion: typeof value.schemaVersion === "number" ? value.schemaVersion : WORKSPACE_SCHEMA_VERSION,
    updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : 0,
  };
}

export async function readWorkspace(): Promise<WorkspaceState> {
  try {
    return withDefaults(JSON.parse(await readFile(workspaceFile, "utf8")) as Partial<WorkspaceState>);
  } catch {
    try {
      return withDefaults(JSON.parse(await readFile(workspaceBackupFile, "utf8")) as Partial<WorkspaceState>);
    } catch {
      return { sessions: [], personas: [], customPersonas: [], schemaVersion: WORKSPACE_SCHEMA_VERSION, updatedAt: 0 };
    }
  }
}

export function normalizeWorkspace(body: WorkspaceState): WorkspaceState {
  return {
    sessions: Array.isArray(body.sessions) ? body.sessions.slice(0, 240) : [],
    personas: Array.isArray(body.personas) ? body.personas.slice(0, 120) : [],
    personasReady: body.personasReady === true,
    customPersonas: Array.isArray(body.customPersonas) ? body.customPersonas.slice(0, 120) : [],
    customPersonasReady: body.customPersonasReady === true,
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    updatedAt: Date.now(),
  };
}

/**
 * Older clients (and concurrent browsers) may PUT a session list that omits the
 * `pinnedAt` field for sessions pinned elsewhere. This re-applies the currently
 * persisted pinned state for every session id that the incoming payload left
 * unset, so a stale client never accidentally un-pins something pinned on
 * another device. (Requirement: 旧客户端同步不能误取消置顶.)
 */
export function mergeSessionPinnedState(incoming: WorkspaceState, current: WorkspaceState): WorkspaceState {
  const currentPinnedState = new Map<string, number | null>();

  for (const value of current.sessions ?? []) {
    if (!value || typeof value !== "object") continue;
    const session = value as Record<string, unknown>;
    if (typeof session.id !== "string" || !Object.prototype.hasOwnProperty.call(session, "pinnedAt")) continue;
    currentPinnedState.set(session.id, typeof session.pinnedAt === "number" ? session.pinnedAt : null);
  }

  return {
    ...incoming,
    sessions: (incoming.sessions ?? []).map((value) => {
      if (!value || typeof value !== "object") return value;
      const session = value as Record<string, unknown>;
      if (typeof session.id !== "string" || Object.prototype.hasOwnProperty.call(session, "pinnedAt")) return value;
      if (!currentPinnedState.has(session.id)) return value;
      return { ...session, pinnedAt: currentPinnedState.get(session.id) ?? null };
    }),
  };
}

function extensionForMimeType(mimeType: string) {
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("webp")) return "webp";
  if (mimeType.includes("gif")) return "gif";
  if (mimeType.includes("avif")) return "avif";
  return "jpg";
}

async function persistWorkspaceAsset(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) return dataUrl;

  const buffer = Buffer.from(match[2]!, "base64");
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 28);
  const extension = extensionForMimeType(match[1]!);
  const filename = `${hash}.${extension}`;

  await mkdir(workspaceAssetsDir, { recursive: true });
  await writeFile(path.join(workspaceAssetsDir, filename), buffer, { flag: "wx" }).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "EEXIST") throw error;
  });

  return `/workspace-assets/${filename}`;
}

/** Recursively replaces any `data:image/...;base64,...` string with a persisted
 *  `/workspace-assets/...` URL so the JSON never grows into a giant base64 blob. */
export async function externalizeWorkspaceAssets(value: unknown): Promise<unknown> {
  if (typeof value === "string") {
    return value.startsWith("data:image/") ? persistWorkspaceAsset(value) : value;
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map(externalizeWorkspaceAssets));
  }
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await externalizeWorkspaceAssets(item)] as const));
    return Object.fromEntries(entries);
  }
  return value;
}

export async function writeWorkspaceAtomically(workspace: WorkspaceState) {
  await mkdir(dataDir, { recursive: true });
  const temporaryFile = path.join(dataDir, `qyh-workspace-${process.pid}-${Date.now()}.tmp`);
  try {
    await writeFile(temporaryFile, JSON.stringify(workspace, null, 2), "utf8");
    await copyFile(workspaceFile, workspaceBackupFile).catch(() => undefined);
    await rename(temporaryFile, workspaceFile);
  } finally {
    await rm(temporaryFile, { force: true }).catch(() => undefined);
  }
}

/** Serialised write queue: concurrent PUTs are merged in arrival order so a
 *  later, smaller payload never overwrites fields written by an earlier one. */
let workspaceWriteQueue: Promise<void> = Promise.resolve();

export async function saveWorkspace(prepared: WorkspaceState): Promise<WorkspaceState> {
  let result = prepared;
  const pendingWrite = workspaceWriteQueue.then(async () => {
    result = mergeSessionPinnedState(prepared, await readWorkspace());
    result.updatedAt = Date.now();
    await writeWorkspaceAtomically(result);
  });
  workspaceWriteQueue = pendingWrite.catch(() => undefined);
  await pendingWrite;
  return result;
}
