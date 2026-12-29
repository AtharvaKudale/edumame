import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { formatSeconds } from "@/features/learning/video";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** The videos that this person started and did not finish, latest first. */
export async function ContinueWatching() {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("video_positions")
      .select(
        "resource_id, position_seconds, duration_seconds, learning_resources!inner(title, lessons!inner(id, title))",
      )
      .eq("is_finished", false)
      .gt("position_seconds", 0)
      .order("updated_at", { ascending: false })
      .limit(4),
  );
  if (rows.length === 0) return null;
  return (
    <Section title="Continue watching">
      <ul className="divide-y text-sm">
        {rows.map((row) => (
          <li key={row.resource_id} className="flex flex-wrap justify-between gap-2 py-2">
            <Link
              href={`/learning/lessons/${row.learning_resources.lessons.id}` as Route}
              className="text-primary hover:underline"
            >
              {row.learning_resources.lessons.title}: {row.learning_resources.title}
            </Link>
            <span className="text-muted-foreground tabular-nums">
              {formatSeconds(row.position_seconds)}
              {row.duration_seconds && ` of ${formatSeconds(row.duration_seconds)}`}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
