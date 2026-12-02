export class ScriptSubmissionConflict extends Error {}

/** Coalesces concurrent submissions; durable records provide replay protection. */
export function createScriptSubmissionGuard<T>() {
  const active = new Map<string, { fingerprint: string; pending: Promise<T> }>();
  return (id: string, fingerprint: string, submit: () => Promise<T>): Promise<T> => {
    const existing = active.get(id);
    if (existing) return existing.fingerprint === fingerprint ? existing.pending : Promise.reject(new ScriptSubmissionConflict("相同片段编号正在提交不同内容。"));
    const pending = Promise.resolve().then(submit);
    active.set(id, { fingerprint, pending });
    void pending.finally(() => { if (active.get(id)?.pending === pending) active.delete(id); }).catch(() => undefined);
    return pending;
  };
}
