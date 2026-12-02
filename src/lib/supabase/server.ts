import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getVisualFlowConfig } from "@/lib/visualflow/config";
import { VisualFlowError } from "@/lib/visualflow/api-error";

export async function createSupabaseServerClient(config: {supabaseUrl: string | null; supabaseAnonKey: string | null} = getVisualFlowConfig(), cookieName?: string) {
  if (!config.supabaseUrl || !config.supabaseAnonKey) return null;
  const cookieStore = await cookies();

  return createServerClient(config.supabaseUrl, config.supabaseAnonKey, {
    ...(cookieName && {cookieOptions:{name:cookieName,httpOnly:true,sameSite:"lax" as const}}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot always write cookies; src/proxy.ts refreshes them.
        }
      },
    },
  });
}

export function createSupabaseAdminClient(config: {supabaseUrl: string | null; supabaseServiceRoleKey: string | null} = getVisualFlowConfig()) {
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) return null;
  return createSupabaseClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getCurrentUser() {
  const client = await createSupabaseServerClient();
  if (!client) return { configured: false as const, user: null };
  const { data, error } = await client.auth.getUser();
  return { configured: true as const, user: error ? null : data.user };
}

export async function requireUser() {
  const result = await getCurrentUser();
  if (!result.configured) {
    throw new VisualFlowError("SUPABASE_NOT_CONFIGURED", "Supabase 尚未配置，暂时无法保存分析项目", 503, false);
  }
  if (!result.user) throw new VisualFlowError("UNAUTHORIZED", "请先登录后再继续", 401, false);
  return result.user;
}

export async function requireSupabase() {
  const client = await createSupabaseServerClient();
  if (!client) throw new VisualFlowError("SUPABASE_NOT_CONFIGURED", "Supabase 尚未配置", 503, false);
  return client;
}

