import "server-only";

import type { ReplayMessage } from "@/features/videos/chat-replay";
import { unwrap } from "@/lib/errors";
import type { createClient } from "@/lib/supabase/server";

type Recorded = {
  live_class_id: string | null;
  recorded_at: string | null;
  duration_seconds: number | null;
};

/** What was written in the class, with the second of the recording at which it appeared. */
export async function getChat(
  supabase: Awaited<ReturnType<typeof createClient>>,
  { live_class_id, recorded_at, duration_seconds }: Recorded,
): Promise<ReplayMessage[]> {
  if (!live_class_id || !recorded_at) return [];
  const start = Date.parse(recorded_at);
  const rows = unwrap(
    await supabase
      .from("live_class_messages")
      .select("id, author_name, body, created_at")
      .eq("live_class_id", live_class_id)
      .lte("created_at", new Date(start + (duration_seconds ?? 0) * 1000).toISOString())
      .order("created_at")
      .limit(1000),
  );
  return rows.map((row) => ({
    id: row.id,
    // What was written before the recording is there from its beginning.
    at: Math.max(0, Math.floor((Date.parse(row.created_at) - start) / 1000)),
    name: row.author_name,
    body: row.body,
  }));
}
