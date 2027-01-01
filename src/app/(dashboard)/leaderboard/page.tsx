import type { Metadata, Route } from "next";
import { AwardIcon } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { getBatchOptions } from "@/features/academics/options";
import { formatPercentage } from "@/features/attendance/totals";
import { BADGES, type BadgeKind } from "@/features/progress/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDay, formatMonth } from "@/lib/format";
import { oneOf, readListParams } from "@/lib/list-params";
import { recentMonths } from "@/lib/months";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Leaderboard and badges" };

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  const session = await requirePermission("leaderboards.read");
  const { get } = readListParams(await searchParams);
  const months = recentMonths(session.today);
  const month = oneOf(get("month"), months) ?? months[0]!;
  const batches = await getBatchOptions();
  const batch = batches.find(({ value }) => value === get("batch")) ?? batches[0];
  const supabase = await createClient();
  const [rows, badges] = await Promise.all([
    batch
      ? supabase.rpc("leaderboard", { p_batch_id: batch.value, p_month: month }).then(
          // A teacher may see a batch in the list without teaching it now.
          ({ data }) => data ?? [],
        )
      : [],
    supabase
      .from("student_badges")
      .select("id, kind, detail, earned_at, students(full_name)")
      .order("earned_at", { ascending: false })
      .limit(50)
      .then(unwrap),
  ]);

  return (
    <>
      <PageHeader
        title="Leaderboard and badges"
        description="Points of a month, out of 100: exams 60, attendance 20 and work handed in on time 20."
      />
      <ListToolbar
        action={"/leaderboard" as Route}
        filters={[
          {
            type: "select",
            name: "batch",
            label: "Batch",
            value: batch?.value,
            options: batches,
          },
          {
            type: "select",
            name: "month",
            label: "Month",
            value: month,
            options: months.map((value) => ({ value, label: formatMonth(value) })),
          },
        ]}
      />
      <Section title={`${batch?.label ?? "Batch"}, ${formatMonth(month)}`}>
        <DataTable
          caption="Leaderboard"
          rows={rows}
          getRowKey={(row) => row.student_id}
          emptyState={
            <EmptyState
              title="No points for this month"
              description="Points come from published results, attendance and assignments."
            />
          }
          columns={[
            { id: "place", header: "Place", cell: (row) => row.place },
            {
              id: "student",
              header: "Student",
              cell: (row) =>
                row.is_own ? <strong>{row.student_name} (you)</strong> : row.student_name,
            },
            {
              id: "exams",
              header: "Exams",
              align: "end",
              cell: (row) => formatPercentage(row.exams),
            },
            {
              id: "attendance",
              header: "Attendance",
              align: "end",
              cell: (row) => formatPercentage(row.attendance),
            },
            {
              id: "on_time",
              header: "On time",
              align: "end",
              cell: (row) => formatPercentage(row.on_time),
            },
            { id: "points", header: "Points", align: "end", cell: (row) => row.points },
          ]}
        />
      </Section>
      <Section title="Badges">
        {badges.length === 0 ? (
          <EmptyState
            title="No badges yet"
            description="A place among the first three, full marks, 95% attendance in a month, or a month of work on time earns one."
          />
        ) : (
          <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge) => (
              <li key={badge.id} className="flex gap-3 rounded-md border p-3">
                <AwardIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-amber-600" />
                <span>
                  <strong className="block">{BADGES[badge.kind as BadgeKind]}</strong>
                  {badge.students?.full_name}: {badge.detail}
                  <span className="block text-xs text-muted-foreground">
                    {formatDay(badge.earned_at, session.timeZone)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
