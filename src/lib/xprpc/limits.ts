import { VisualFlowError } from "@/lib/visualflow/api-error";

type Counter = { count: number; resetAt: number };
const userCounters = new Map<string, Counter>();
let globalCounter: Counter | null = null;

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function assertXprpcCallBudget(actorId: string, calls = 1) {
  const now = Date.now();
  const userLimit = positiveInteger(process.env.MARKET_USER_CALLS_PER_MINUTE, 30);
  const globalLimit = positiveInteger(process.env.MARKET_TOTAL_CALLS_PER_DAY, 5000);

  const user = userCounters.get(actorId);
  if (!user || user.resetAt <= now) {
    userCounters.set(actorId, { count: calls, resetAt: now + 60_000 });
  } else {
    if (user.count + calls > userLimit) {
      throw new VisualFlowError("RATE_LIMITED", "市场数据查询过于频繁，请稍后再试", 429, true);
    }
    user.count += calls;
  }

  if (!globalCounter || globalCounter.resetAt <= now) {
    globalCounter = { count: calls, resetAt: now + 86_400_000 };
  } else {
    if (globalCounter.count + calls > globalLimit) {
      throw new VisualFlowError(
        "UPSTREAM_QUOTA_EXHAUSTED",
        "今日市场数据调用预算已用完，请管理员查看套餐用量",
        429,
        false,
      );
    }
    globalCounter.count += calls;
  }
}

export function resetXprpcLimitsForTests() {
  userCounters.clear();
  globalCounter = null;
}
