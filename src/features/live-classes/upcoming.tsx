import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** The next live classes that this person may see. */
export async function UpcomingLiveClasses({ timeZone }: { timeZone: string }) {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("live_classes")
      .select("id, title, starts_at")
      .eq("status", "scheduled")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at")
      .limit(3),
  );
  if (rows.length === 0) return null;
  return (
    <Section title="Live classes">
      <ul className="divide-y text-sm">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
            <Link
              href={`/live-classes/${row.id}` as Route}
              className="text-primary hover:underline"
            >
              {row.title}
            </Link>
            <span className="text-muted-foreground">{formatDateTime(row.starts_at, timeZone)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
