import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Refreshes the auth session and reports whether the request carries a verified
 * user. Returns the response that holds any refreshed cookies.
 */
export async function updateSession(request: NextRequest, requestHeaders: Headers) {
  const next = () => {
    // Pass on the refreshed cookies too, so this render sees the new session.
    const headers = new Headers(requestHeaders);
    headers.set("cookie", request.cookies.toString());
    return NextResponse.next({ request: { headers } });
  };
  let response = next();

  // Without Supabase nobody can be signed in, so protected routes stay closed.
  if (!isSupabaseConfigured()) return { response, isAuthenticated: false };

  const env = getPublicEnv();
  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = next();
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // getClaims verifies the token. getSession would trust the cookie as it is.
  const { data, error } = await supabase.auth.getClaims();
  return { response, isAuthenticated: !error && Boolean(data?.claims.sub) };
}
