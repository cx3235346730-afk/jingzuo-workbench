import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeForLog } from "@/lib/visualflow/security";
import type { MarketActor } from "@/lib/market/auth";

export type MarketQueryEntry = {
  id: string;
  userId: string;
  queryType: string;
  siteId: string;
  subject: string;
  tools: string[];
  callCount: number;
  status: "completed" | "failed";
  startedAt: string;
  completedAt: string;
  requestIds: string[];
  cacheHits: number;
  query: Record<string, unknown>;
  resultSummary: Record<string, unknown>;
};

const historyFile = path.join(process.cwd(), "data", "market-history.json");
const temporaryHistoryFile = `${historyFile}.tmp`;
let localWriteQueue: Promise<void> = Promise.resolve();

async function readLocalHistory() {
  try {
    const parsed = JSON.parse(await readFile(historyFile, "utf8")) as unknown;
    return Array.isArray(parsed) ? parsed as MarketQueryEntry[] : [];
  } catch {
    return [];
  }
}

async function writeLocalHistory(entries: MarketQueryEntry[]) {
  await mkdir(path.dirname(historyFile), { recursive: true });
  await writeFile(temporaryHistoryFile, `${JSON.stringify(entries.slice(0, 500), null, 2)}\n`, "utf8");
  await rename(temporaryHistoryFile, historyFile);
}

async function appendLocalHistory(entry: MarketQueryEntry) {
  localWriteQueue = localWriteQueue.catch(() => undefined).then(async () => {
    const current = await readLocalHistory();
    await writeLocalHistory([entry, ...current.filter((item) => item.id !== entry.id)]);
  });
  await localWriteQueue;
}

export async function saveMarketQuery(
  actor: MarketActor,
  input: Omit<MarketQueryEntry, "id" | "userId">,
) {
  const entry: MarketQueryEntry = {
    ...input,
    id: randomUUID(),
    userId: actor.id,
    query: sanitizeForLog(input.query) as Record<string, unknown>,
    resultSummary: sanitizeForLog(input.resultSummary) as Record<string, unknown>,
  };

  const supabase = actor.user ? await createSupabaseServerClient() : null;
  if (supabase && actor.user) {
    const { error } = await supabase.from("market_queries").insert({
      id: entry.id,
      user_id: actor.user.id,
      query_type: entry.queryType,
      site_id: entry.siteId,
      subject: entry.subject,
      tools: entry.tools,
      call_count: entry.callCount,
      status: entry.status,
      started_at: entry.startedAt,
      completed_at: entry.completedAt,
      request_ids: entry.requestIds,
      cache_hits: entry.cacheHits,
      query_data: entry.query,
      result_summary: entry.resultSummary,
    });
    if (!error) return entry;
  }

  await appendLocalHistory(entry);
  return entry;
}

export async function listMarketQueries(actor: MarketActor, page: number, pageSize: number) {
  const from = (page - 1) * pageSize;
  const supabase = actor.user ? await createSupabaseServerClient() : null;
  if (supabase && actor.user) {
    const { data, error, count } = await supabase
      .from("market_queries")
      .select("*", { count: "exact" })
      .eq("user_id", actor.user.id)
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (!error) {
      return {
        items: (data ?? []).map((row) => ({
          id: row.id,
          queryType: row.query_type,
          siteId: row.site_id,
          subject: row.subject,
          tools: row.tools,
          callCount: row.call_count,
          status: row.status,
          startedAt: row.started_at,
          completedAt: row.completed_at,
          requestIds: row.request_ids,
          cacheHits: row.cache_hits,
          query: row.query_data,
          resultSummary: row.result_summary,
        })),
        total: count ?? 0,
      };
    }
  }

  const all = (await readLocalHistory()).filter((entry) => entry.userId === actor.id);
  return { items: all.slice(from, from + pageSize), total: all.length };
}
