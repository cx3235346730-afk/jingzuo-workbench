import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataDir, projectRoot } from "../paths";
import { libtvBin } from "./libtv";

export type VideoDispatchState = {
  phase: "starting" | "executing" | "finished" | "cancelled";
  pid: number; createdAt: number; startedAt?: number; finishedAt?: number;
  exitCode?: number; stdout?: string; stderr?: string;
};
type DispatchTarget = { id: string; attempts?: number };
type DispatchOptions = { directory?: string; bin?: string; cwd?: string };

function jobDirectory(record: DispatchTarget, options: DispatchOptions = {}) {
  const key = createHash("sha256").update(`${record.id}:${record.attempts ?? 1}`).digest("hex");
  return path.join(options.directory ?? path.join(dataDir, "video-generation-jobs"), key);
}

export async function readVideoDispatch(record: DispatchTarget, options: DispatchOptions = {}): Promise<VideoDispatchState | undefined> {
  try { return JSON.parse(await readFile(path.join(jobDirectory(record, options), "state.json"), "utf8")) as VideoDispatchState; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined; throw error; }
}

/** Atomic directory claim prevents two serving ports from submitting the same node. */
export async function startVideoDispatch(record: DispatchTarget, args: string[], options: DispatchOptions = {}) {
  const directory = jobDirectory(record, options);
  await mkdir(path.dirname(directory), { recursive: true });
  try { await mkdir(directory); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return false; throw error; }
  const createdAt = Date.now();
  await writeFile(path.join(directory, "input.json"), JSON.stringify({ bin: options.bin ?? libtvBin, args, cwd: options.cwd ?? projectRoot, createdAt }), "utf8");
  await writeFile(path.join(directory, "state.json"), JSON.stringify({ phase: "starting", pid: process.pid, createdAt }), "utf8");
  try {
    const child = spawn(process.execPath, [path.join(projectRoot, "scripts", "run-video-generation.mjs"), directory], {
      detached: true, stdio: "ignore", windowsHide: true,
    });
    await new Promise<void>((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    child.unref();
    return true;
  } catch (error) {
    await writeFile(path.join(directory, "state.json"), JSON.stringify({ phase: "finished", pid: process.pid, createdAt, exitCode: 1, stderr: error instanceof Error ? error.message : "后台视频任务无法启动。" }), "utf8");
    throw error;
  }
}

export async function cancelVideoDispatch(record: DispatchTarget, options: DispatchOptions = {}) {
  try { await writeFile(path.join(jobDirectory(record, options), "cancel"), "cancel", "utf8"); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
}

/** Release the submission lane on acknowledgement, never wait for rendering. */
export async function waitForVideoDispatchReceipt<T>(options: {
  readReceipt: () => Promise<T | undefined>; readState: () => Promise<VideoDispatchState | undefined>;
  signal: AbortSignal; pause?: () => Promise<void>; maxChecks?: number;
}): Promise<{ receipt?: T; state?: VideoDispatchState }> {
  const pause = options.pause ?? (() => new Promise<void>(resolve => setTimeout(resolve, 1000)));
  for (let check = 0; check < (options.maxChecks ?? 60); check++) {
    options.signal.throwIfAborted();
    const receipt = await options.readReceipt();
    if (receipt) return { receipt };
    const state = await options.readState();
    if (state?.phase === "finished" || state?.phase === "cancelled") return { state };
    await pause();
  }
  // A slow acknowledgement is uncertain; the durable observer continues and
  // polling will reconcile it. Never resubmit or manufacture a terminal failure.
  return {};
}
