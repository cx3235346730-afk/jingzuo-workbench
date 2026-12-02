import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function tkSession() {
  const url = process.env.TK_SUPABASE_URL;
  if (!url) return createSupabaseServerClient();
  return createSupabaseServerClient({
    supabaseUrl:url, supabaseAnonKey:process.env.TK_SUPABASE_PUBLISHABLE_KEY ?? null,
  }, "tk-symphony-session");
}

export function allowedMember(id: string) {
  return process.env.TK_TEAM_USER_IDS?.split(",").some(value => value.trim() === id) ?? false;
}
