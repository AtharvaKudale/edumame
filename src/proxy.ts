import { NextResponse, type NextRequest } from "next/server";

import { isPublicRoute, LOGIN_ROUTE } from "@/lib/auth/routes";
import { buildContentSecurityPolicy } from "@/lib/security/csp";
import { videoHostOrigins } from "@/lib/video-host";
import { updateSession } from "@/lib/supabase/proxy";

/**
 * First gate only: it keeps the session fresh and turns away visitors who are
 * not signed in. Pages, actions and RLS each check authorization again.
 */
export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildContentSecurityPolicy({
    nonce,
    isDevelopment: process.env.NODE_ENV === "development",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
    videoUrl: process.env.LIVEKIT_URL || undefined,
    videoHost: videoHostOrigins(process.env),
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const { response, isAuthenticated } = await updateSession(request, requestHeaders);
  const { pathname, search } = request.nextUrl;

  if (!isAuthenticated && !isPublicRoute(pathname)) {
    const loginUrl = new URL(LOGIN_ROUTE, request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    const redirect = NextResponse.redirect(loginUrl);
    // Keep cookies that the refresh changed, such as clearing a dead session.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
