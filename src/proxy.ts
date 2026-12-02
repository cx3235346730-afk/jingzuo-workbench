import type { NextRequest } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSupabaseSession(request);
}

export const config = {
  matcher: ["/", "/workspace/:path*", "/projects/:path*", "/mcp-status/:path*", "/settings/:path*", "/login"],
};

