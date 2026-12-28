import type { Route } from "next";
import Link from "next/link";

import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { getHandedIn } from "@/features/assignments/family";
import { attendancePercentage, formatPercentage } from "@/features/attendance/totals";
import { formatScore } from "@/features/exams/values";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, formatMoney, sumAmounts } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** For students, and for parents with one section for each child. */
export async function FamilyOverview({ session }: { session: Session }) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [students, totals, invoices, results, assignments, exams] = await Promise.all([
    supabase
      .from("students")
      .select("id, full_name, enrollments(id, batch_id, status)")
      .order("full_name")
      .then(unwrap),
    supabase
      .from("attendance_totals")
      .select("enrollment_id, classes, present, late, excused")
      .then(unwrap),
    supabase.from("invoice_balances").select("student_id, balance, overdue").then(unwrap),
    supabase
      .from("exam_results")
      .select("enrollment_id, total_marks, max_marks, exams(title)")
      .order("published_at", { ascending: false })
      .limit(50)
      .then(unwrap),
    supabase
      .from("assignments")
      .select("id, title, due_at, batch_id")
      .gt("due_at", now)
      .order("due_at")
      .limit(100)
      .then(unwrap),
    supabase
      .from("exams")
      .select("id, title, opens_at, closes_at")
      .eq("status", "published")
      .gt("closes_at", now)
      .order("opens_at")
      .limit(5)
      .then(unwrap),
  ]);
  const isHandedIn = await getHandedIn(assignments.map(({ id }) => id));
  if (students.length === 0) {
    return (
      <EmptyState
        title="No student is linked to your account"
        description="Ask the institute to link it."
      />
    );
  }

  return (
    <>
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        {students.map((student) => {
          const own = new Set(student.enrollments.map(({ id }) => id));
          const active = student.enrollments.filter(({ status }) => status === "active");
          const fees = invoices.filter((row) => row.student_id === student.id);
          const latest = results.find((row) => own.has(row.enrollment_id));
          const open = assignments.filter((row) =>
            active.some(({ id, batch_id }) => batch_id === row.batch_id && !isHandedIn(row.id, id)),
          );
          const overdue = sumAmounts(fees.map((row) => row.overdue ?? 0));
          return (
            <Section key={student.id} title={student.full_name}>
              <div className="space-y-4">
                <DetailList
                  items={[
                    [
                      "Attendance",
                      formatPercentage(
                        attendancePercentage(
                          totals.filter((row) => row.enrollment_id && own.has(row.enrollment_id)),
                        ),
                      ),
                    ],
                    [
                      "Fees to pay",
                      formatMoney(
                        sumAmounts(fees.map((row) => row.balance ?? 0)),
                        session.currency,
                      ) +
                        (overdue > 0 ? ` (${formatMoney(overdue, session.currency)} overdue)` : ""),
                    ],
                    [
                      "Latest result",
                      latest
                        ? `${latest.exams?.title}: ${formatScore(latest.total_marks, latest.max_marks)}`
                        : "–",
                    ],
                  ]}
                />
                <div>
                  <h3 className="mb-1 text-sm font-medium">Assignments to hand in</h3>
                  {open.length === 0 ? (
                    <p className="text-sm text-muted-foreground">None</p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {open.slice(0, 5).map((row) => (
                        <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                          <Link
                            href={`/assignments/${row.id}` as Route}
                            className="text-primary hover:underline"
                          >
                            {row.title}
                          </Link>
                          <span className="text-muted-foreground">
                            {formatDateTime(row.due_at, session.timeZone)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Section>
          );
        })}
      </div>
      <Section title="Open and coming exams">
        {exams.length === 0 ? (
          <p className="text-sm text-muted-foreground">None</p>
        ) : (
          <ul className="divide-y text-sm">
            {exams.map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link href={`/exams/${row.id}` as Route} className="text-primary hover:underline">
                  {row.title}
                </Link>
                <span className="text-muted-foreground">
                  {formatDateTime(row.opens_at, session.timeZone)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
