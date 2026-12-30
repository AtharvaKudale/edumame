import "server-only";

import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js";

import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/**
 * The Supabase client of the person behind a request of the app, which sends an access token and no
 * cookies. Null when the token is missing or not valid. RLS applies.
 */
export async function clientFromToken(request: Request): Promise<SupabaseClient<Database> | null> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const env = getPublicEnv();
  const supabase = createPlainClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    },
  );
  const { data } = await supabase.auth.getClaims(token).catch(() => ({ data: null }));
  return data?.claims.sub ? supabase : null;
}

/** For addresses that only read: the app with its token, or the website with its cookies. */
export async function clientFromRequest(
  request: Request,
): Promise<SupabaseClient<Database> | null> {
  if (request.headers.has("authorization")) return clientFromToken(request);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ? supabase : null;
}
