import { setTimeout as delay } from "node:timers/promises";

type RecoveryOptions = {
  signal?: AbortSignal;
  pause?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
};

const pause = (milliseconds: number, signal?: AbortSignal) => delay(milliseconds, undefined, { signal });

export function isLibtvTransportFailure(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const failure = error as { name?: string; code?: string | number; message?: string; stdout?: string; stderr?: string; transient?: boolean };
  if (failure.name === "AbortError" || failure.code === "ABORT_ERR") return false;
  if (failure.transient) return true;
  return /fetch failed|request fail|network error|socket hang up|\b(?:ECONNRESET|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EPIPE|ERR_NETWORK)\b/i.test(
    [failure.code, failure.message, failure.stderr, failure.stdout].join("\n"),
  );
}

function isReadOnlyCommand(args: string[]) {
  if (args.includes("--run")) return false;
  if (args[0] === "account") return args.length === 2 && args[1] === "info";
  if (args[0] === "model") return true;
  if (args[0] === "workspace") return ["list", "ls"].includes(args[1]);
  if (args[0] === "project") return ["list", "ls"].includes(args[1]) || /^[a-f0-9-]{32,36}$/i.test(args[1] ?? "");
  // These exact forms query nodes; other node flags may change the canvas.
  if (args[0] === "node") return args.length === 4 && !["create", "delete"].includes(args[1]) && args[2] === "-p" && Boolean(args[3]);
  return false;
}

/** Retry transport failures only for reads. Canvas writes and paid runs are never replayed here. */
export async function readLibtvWithRecovery<T>(args: string[], execute: () => Promise<T>, options: RecoveryOptions = {}): Promise<T> {
  const attempts = isReadOnlyCommand(args) ? 3 : 1;
  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted();
    try { return await execute(); }
    catch (error) {
      if (attempt + 1 >= attempts || !isLibtvTransportFailure(error)) throw error;
      await (options.pause ?? pause)(350 * (attempt + 1), options.signal);
    }
  }
}

/** An upload can succeed remotely before its acknowledgement is lost. Reconcile before another write. */
export async function uploadLibtvWithRecovery(options: RecoveryOptions & {
  upload: () => Promise<unknown>;
  referenceExists: () => Promise<boolean>;
}) {
  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted();
    try { await options.upload(); return; }
    catch (error) {
      if (!isLibtvTransportFailure(error)) throw error;
      await (options.pause ?? pause)(350 * (attempt + 1), options.signal);
      options.signal?.throwIfAborted();
      // If this query fails, stop: the outcome is uncertain and another upload could duplicate the node.
      if (await options.referenceExists()) return;
      if (attempt >= 2) throw error;
    }
  }
}

export function hasLibtvReference(value: unknown, name: string, type: "image" | "video" | "audio") {
  const project = value && typeof value === "object" ? value as { nodes?: unknown } : undefined;
  if (!Array.isArray(project?.nodes)) throw new Error("无法确认参考素材上传状态，请稍后重试。");
  return project.nodes.some(node => {
    if (!node || typeof node !== "object") return false;
    const reference = node as { name?: string; type?: string };
    return reference.name === name && reference.type === type;
  });
}
