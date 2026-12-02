import { getCurrentUser } from "@/lib/supabase/server";
import { VisualFlowError } from "@/lib/visualflow/api-error";
import { getRequestIdentity } from "@/lib/visualflow/rate-limit";

type MarketUser = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
};

export type MarketActor = {
  id: string;
  user: MarketUser | null;
  isAdmin: boolean;
};

function adminEmails() {
  return new Set(
    (process.env.MARKET_ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function userIsAdmin(user: MarketUser) {
  const role = String(user.app_metadata?.role ?? user.user_metadata?.role ?? "").toLowerCase();
  return role === "admin" || Boolean(user.email && adminEmails().has(user.email.toLowerCase()));
}

export async function getMarketActor(request: Request): Promise<MarketActor> {
  const auth = await getCurrentUser();
  if (auth.configured) {
    if (!auth.user) throw new VisualFlowError("UNAUTHORIZED", "请先登录后再查询市场数据", 401, false);
    return { id: auth.user.id, user: auth.user, isAdmin: userIsAdmin(auth.user) };
  }
  return {
    id: `local:${getRequestIdentity(request)}`,
    user: null,
    isAdmin: ["127.0.0.1", "localhost", "::1"].includes(new URL(request.url).hostname),
  };
}

export async function requireMarketAdmin(request: Request) {
  const actor = await getMarketActor(request);
  if (!actor.isAdmin) {
    throw new VisualFlowError("FORBIDDEN", "只有管理员可以执行连接测试", 403, false);
  }
  return actor;
}
