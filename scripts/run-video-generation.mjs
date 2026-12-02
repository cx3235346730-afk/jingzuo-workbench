// Independent CLI observer: generation keeps running when Next restarts.
import { execFile } from "node:child_process";
import { readFile, writeFile, rename, access } from "node:fs/promises";
import path from "node:path";

const directory = process.argv[2];
const input = JSON.parse(await readFile(path.join(directory, "input.json"), "utf8"));
const stateFile = path.join(directory, "state.json");
const state = { phase: "executing", pid: process.pid, createdAt: input.createdAt, startedAt: Date.now() };
async function save(value) {
  const temporary = `${stateFile}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(value), "utf8");
  await rename(temporary, stateFile);
}
await save(state);
const controller = new AbortController();
const checkCancellation = async () => {
  try { await access(path.join(directory, "cancel")); controller.abort(); } catch { /* No cancellation requested. */ }
};
await checkCancellation();
const timer = setInterval(() => void checkCancellation(), 250);
try {
  const output = await new Promise((resolve, reject) => {
    execFile(input.bin, input.args, {
      cwd: input.cwd, encoding: "utf8", windowsHide: true, signal: controller.signal,
      maxBuffer: 20 * 1024 * 1024, timeout: 30 * 60 * 1000,
    }, (error, stdout, stderr) => {
      if (error) reject(Object.assign(error, { stdout, stderr }));
      else resolve({ stdout, stderr });
    });
  });
  await save({ ...state, phase: "finished", finishedAt: Date.now(), exitCode: 0, ...output });
} catch (error) {
  await save({ ...state, phase: controller.signal.aborted ? "cancelled" : "finished", finishedAt: Date.now(), exitCode: 1,
    stdout: error.stdout || "", stderr: error.stderr || error.message || "CLI 执行失败。" });
} finally { clearInterval(timer); }
