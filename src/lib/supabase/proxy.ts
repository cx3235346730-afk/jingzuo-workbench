import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { browserDeskEnabled, tkBrowserCookie, validBrowserToken } from "@/lib/tk-browser-session";

const protectedPrefixes = ["/workspace", "/projects", "/mcp-status", "/settings"];

export async function updateSupabaseSession(request: NextRequest) {
  const privateDesk = request.nextUrl.pathname === "/workspace/tk-videos" && Boolean(process.env.TK_SUPABASE_URL);
  const canvasEntry = request.nextUrl.pathname === "/";
  if (canvasEntry && !browserDeskEnabled()) return NextResponse.next({ request });
  if ((privateDesk || canvasEntry) && browserDeskEnabled()) {
    const response = NextResponse.next({request});
    if (!validBrowserToken(request.cookies.get(tkBrowserCookie)?.value)) {
      response.cookies.set(tkBrowserCookie, randomBytes(32).toString("hex"), {
        path:"/", httpOnly:true, sameSite:"strict", secure:request.nextUrl.protocol === "https:", maxAge:34560000,
      });
    }
    response.headers.set("Cache-Control","private, no-store");
    return response;
  }
  const url = privateDesk ? process.env.TK_SUPABASE_URL : process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = privateDesk ? process.env.TK_SUPABASE_PUBLISHABLE_KEY : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    ...(privateDesk && {cookieOptions:{name:"tk-symphony-session",httpOnly:true,sameSite:"lax" as const}}),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (privateDesk) return response;
  const authenticated = Boolean(data?.claims?.sub);
  const pathname = request.nextUrl.pathname;
  const protectedRoute = protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (protectedRoute && !authenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/login" && authenticated) return NextResponse.redirect(new URL("/workspace", request.url));
  return response;
}

