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
  const [classes, submissions, attempts] = await Promise.all([
    supabase
      .rpc("list_attendance_classes", {
        p_institute_id: session.instituteId,
        p_on: session.today,
      })
      .then(unwrap),
    supabase
      .from("assignment_submissions")
      .select(
        "id, assignment_id, enrollment_id, attempt_no, assignment_evaluations(submission_id), assignment_returns(submission_id)",
      )
      .order("attempt_no", { ascending: false })
      .limit(1000)
      .then(unwrap),
    supabase
      .from("exam_attempts")
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted"),
  ]);
  // Only the newest version of each student's work needs marks.
  const seen = new Set<string>();
  const unmarked = submissions.filter((row) => {
    const key = `${row.assignment_id}|${row.enrollment_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    // Returned work waits for the student.
    return row.assignment_evaluations.length === 0 && row.assignment_returns.length === 0;
  }).length;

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
