/** Run only the requested jobs; failures remain isolated and results keep input order. */
export async function runImageBatch<T, R>(jobs: T[], run: (job: T) => Promise<R>, concurrency = 3) {
  const results: PromiseSettledResult<R>[] = new Array(jobs.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const index = cursor++;
      try { results[index] = { status: "fulfilled", value: await run(jobs[index]) }; }
      catch (reason) { results[index] = { status: "rejected", reason }; }
    }
  }));
  return results;
}
