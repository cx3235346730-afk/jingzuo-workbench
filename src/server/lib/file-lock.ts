import { randomUUID } from "node:crypto";
import { open, readFile, stat, unlink } from "node:fs/promises";

/** Serialize shared JSON updates across serving processes as well as requests. */
export async function withFileLock<T>(file: string, work: () => Promise<T>): Promise<T> {
  const token = randomUUID();
  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      const handle = await open(file, "wx");
      try { await handle.writeFile(JSON.stringify({ pid: process.pid, token }), "utf8"); }
      finally { await handle.close(); }
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      let abandoned = false;
      try {
        const owner = JSON.parse(await readFile(file, "utf8")) as { pid?: number };
        if (typeof owner.pid === "number" && Number.isInteger(owner.pid) && owner.pid > 0) {
          try { process.kill(owner.pid, 0); }
          catch (failure) { abandoned = (failure as NodeJS.ErrnoException).code === "ESRCH"; }
        }
      } catch {
        // A creator may not have written the owner yet. Only reclaim old debris.
        abandoned = await stat(file).then(info => Date.now() - info.mtimeMs > 30_000).catch(() => false);
      }
      if (abandoned) {
        // Recheck under an exclusive reclaim guard: another waiter may already
        // have replaced the dead owner's file with a live writer's lock.
        const guard = await open(`${file}.reclaim`, "wx").catch(() => undefined);
        if (guard) {
          try {
            const current = await readFile(file, "utf8").then(text => JSON.parse(text) as { pid?: number }).catch(() => undefined);
            let stillAbandoned = false;
            if (current?.pid && Number.isInteger(current.pid) && current.pid > 0) {
              try { process.kill(current.pid, 0); } catch (failure) { stillAbandoned = (failure as NodeJS.ErrnoException).code === "ESRCH"; }
            } else stillAbandoned = await stat(file).then(info => Date.now() - info.mtimeMs > 30_000).catch(() => false);
            if (stillAbandoned) await unlink(file).catch(() => undefined);
          } finally { await guard.close(); await unlink(`${file}.reclaim`).catch(() => undefined); }
          continue;
        }
      }
      if (Date.now() >= deadline) throw new Error("视频记录正被其他请求更新，请稍后重试。");
      await new Promise<void>(resolve => setTimeout(resolve, 25));
    }
  }
  try { return await work(); }
  finally {
    const owner = await readFile(file, "utf8").then(text => JSON.parse(text) as { token?: string }).catch(() => undefined);
    if (owner?.token === token) await unlink(file).catch(() => undefined);
  }
}
