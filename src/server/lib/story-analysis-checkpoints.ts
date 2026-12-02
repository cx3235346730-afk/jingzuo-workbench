import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

type AnalysisStage = "evidence" | "plan" | "editorial" | "repair";
type StageResult<T> = { value: T; model: string };
const inFlightStages = new Map<string, Promise<StageResult<unknown>>>();
type AnalysisRun = { run: ReturnType<typeof createStoryAnalysisCheckpoints>["run"]; complete: () => Promise<void> };
const activeRuns = new Map<string, Promise<AnalysisRun | null>>();

/** An interrupted replan remains the active round even when an older complete
 * report exists. Only completing this round permits the next explicit replan.
 */
export function openStoryAnalysisCheckpoints(directory: string, inputKey: string, options: { hasCompletedReport: boolean; forceRefresh: boolean }): Promise<AnalysisRun | null> {
  const identity = createHash("sha256").update(inputKey).digest("hex");
  const filename = path.join(directory, `${identity}.pending.json`);
  const active = activeRuns.get(filename);
  if (active) return active;
  const opening = (async (): Promise<AnalysisRun | null> => {
    const runSchema = z.object({ version: z.literal(1), identity: z.literal(identity), runId: z.uuid() });
    let pending: z.infer<typeof runSchema> | undefined;
    try { pending = runSchema.parse(JSON.parse(await readFile(filename, "utf8"))); }
    catch (error) {
      if (!(error instanceof SyntaxError || error instanceof z.ZodError || (error instanceof Error && "code" in error && error.code === "ENOENT"))) throw error;
    }
    if (!pending && options.hasCompletedReport && !options.forceRefresh) return null;
    if (!pending) {
      pending = { version: 1, identity, runId: randomUUID() };
      await mkdir(directory, { recursive: true });
      const temporary = `${filename}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(pending), { mode: 0o600 });
        await rename(temporary, filename);
      } finally { await rm(temporary, { force: true }); }
    }
    const facts = createStoryAnalysisCheckpoints(directory, inputKey);
    const round = createStoryAnalysisCheckpoints(directory, `${inputKey}:${pending.runId}`);
    let completedStages = 0;
    return {
      async run<T>(stage: AnalysisStage, dependencies: unknown, schema: z.ZodType<T>, operation: () => Promise<StageResult<T>>) {
        try {
          const result = await (stage === "evidence" ? facts : round).run(stage, dependencies, schema, operation);
          completedStages++;
          return result;
        } catch (error) {
          if (completedStages && error instanceof Error && error.name !== "AbortError" && !error.message.includes("进度已保留")) {
            throw new Error(`${error.message} 已完成阶段的进度已保留；保持相同图片、需求和模型重试时可接续。`, { cause: error });
          }
          throw error;
        }
      },
      async complete() {
        try {
          const current = runSchema.parse(JSON.parse(await readFile(filename, "utf8")));
          if (current.runId === pending.runId) {
            await rm(filename, { force: true });
            activeRuns.delete(filename);
          }
        } catch (error) {
          if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
        }
      },
    };
  })();
  activeRuns.set(filename, opening);
  void opening.then(value => { if (!value) activeRuns.delete(filename); }, () => activeRuns.delete(filename));
  return opening;
}

/** Private intermediate work, never a completed or approved report.
 * The caller must still validate the whole plan and its editorial result.
 */
export function createStoryAnalysisCheckpoints(directory: string, inputKey: string) {
  let completedStages = 0;
  return {
    async run<T>(stage: AnalysisStage, dependencies: unknown, schema: z.ZodType<T>, operation: () => Promise<StageResult<T>>): Promise<StageResult<T>> {
      const identity = createHash("sha256").update(JSON.stringify(["story-analysis-stage-v1", inputKey, stage, dependencies])).digest("hex");
      const filename = path.join(directory, `${identity}.json`);
      const resultSchema = z.object({ value: schema, model: z.string().min(1) }).refine(result => Object.hasOwn(result, "value"));
      const active = inFlightStages.get(filename);
      if (active) {
        const result = resultSchema.parse(await active) as StageResult<T>;
        completedStages++;
        return result;
      }
      const work = (async (): Promise<StageResult<T>> => {
        try {
          const checkpoint = z.object({ version: z.literal(1), identity: z.literal(identity), result: resultSchema }).parse(JSON.parse(await readFile(filename, "utf8")));
          return checkpoint.result as StageResult<T>;
        } catch (error) {
          // A missing, corrupt or outdated checkpoint is not a success.
          if (!(error instanceof SyntaxError || error instanceof z.ZodError || (error instanceof Error && "code" in error && error.code === "ENOENT"))) throw error;
        }
        let result: StageResult<T>;
        try {
          result = resultSchema.parse(await operation()) as StageResult<T>;
        } catch (error) {
          if (completedStages && error instanceof Error && error.name !== "AbortError") {
            throw new Error(`${error.message} 已完成阶段的进度已保留；保持相同图片、需求和模型重试时可接续。`, { cause: error });
          }
          throw error;
        }
        await mkdir(directory, { recursive: true });
        const temporary = `${filename}.${randomUUID()}.tmp`;
        try {
          await writeFile(temporary, JSON.stringify({ version: 1, identity, result }), { mode: 0o600 });
          await rename(temporary, filename);
        } finally {
          await rm(temporary, { force: true });
        }
        return result;
      })();
      inFlightStages.set(filename, work);
      try {
        const result = await work;
        completedStages++;
        return result;
      } finally {
        if (inFlightStages.get(filename) === work) inFlightStages.delete(filename);
      }
    },
  };
}
