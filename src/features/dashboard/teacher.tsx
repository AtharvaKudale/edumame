import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export async function TeacherOverview({ session }: { session: Session }) {
  const supabase = await createClient();
  const [classes, unmarked, attempts] = await Promise.all([
    supabase
      .rpc("list_attendance_classes", {
        p_institute_id: session.instituteId,
        p_on: session.today,
      })
      .then(unwrap),
    supabase.rpc("count_unmarked_work", { p_institute_id: session.instituteId }).then(unwrap),
    supabase
      .from("exam_attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted"),
  ]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Attendance to take today"
          value={classes.filter((row) => row.session_status !== "submitted").length}
          href="/attendance"
        />
        <StatCard label="Assignments to mark" value={unmarked} href="/assignments" />
        <StatCard label="Exam papers to mark" value={attempts.count ?? 0} href="/exams" />
      </div>
      <Section title="Classes today">
        {classes.length === 0 ? (
          <EmptyState title="No classes today" />
        ) : (
          <ul className="divide-y text-sm">
            {classes.map((row) => (
              <li key={row.entry_id} className="flex items-center justify-between gap-3 py-2">
                <span>
                  <span className="tabular-nums">
                    {formatTime(row.starts_at)}–{formatTime(row.ends_at)}
                  </span>{" "}
                  {row.batch_name}: {row.subject_name}
                </span>
                {row.session_status === "submitted" ? (
                  <StatusBadge status="submitted" />
                ) : (
                  <Link href={"/attendance" as Route} className="text-primary hover:underline">
                    Take attendance
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
