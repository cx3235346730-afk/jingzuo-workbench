export type AsyncVideoGenerationJob = () => Promise<void>;

export function resolveVideoGenerationConcurrency(value: string | undefined) {
  const configured = Number.parseInt(value ?? "2", 10);
  return Number.isFinite(configured) ? Math.max(1, Math.min(3, configured)) : 2;
}

export function createVideoGenerationQueue(maxConcurrency: number) {
  const concurrency = Math.max(1, Math.floor(maxConcurrency));
  const pendingJobs: AsyncVideoGenerationJob[] = [];
  let activeCount = 0;

  function pump() {
    while (activeCount < concurrency && pendingJobs.length) {
      const job = pendingJobs.shift();
      if (!job) return;
      activeCount += 1;
      void job()
        .catch(() => undefined)
        .finally(() => {
          activeCount -= 1;
          pump();
        });
    }
  }

  return {
    enqueue(job: AsyncVideoGenerationJob) {
      pendingJobs.push(job);
      pump();
    },
    getStats() {
      return { activeCount, pendingCount: pendingJobs.length, concurrency };
    },
  };
}
