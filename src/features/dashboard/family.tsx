import type { Route } from "next";
import Link from "next/link";

import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { getHandedIn } from "@/features/assignments/family";
import { attendancePercentage, formatPercentage } from "@/features/attendance/totals";
import { AttentionPanel, type AttentionItem } from "@/features/dashboard/attention";
import { Shortcuts } from "@/features/dashboard/shortcuts";
import { formatScore } from "@/features/exams/values";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, formatMoney, sumAmounts } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** For students, and for parents with one section for each child. */
export async function FamilyOverview({ session }: { session: Session }) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const isStudent = session.roles.includes("student");
  const [students, totals, invoices, results, assignments, exams, attempts] = await Promise.all([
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
      .select("id, title, opens_at, closes_at, is_on_paper")
      .eq("status", "published")
      .gt("closes_at", now)
      .order("opens_at")
      .limit(5)
      .then(unwrap),
    isStudent ? supabase.from("exam_attempts").select("exam_id, status").then(unwrap) : [],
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

  const open = students.map((student) => ({
    student,
    work: assignments.filter((row) =>
      student.enrollments.some(
        ({ id, batch_id, status }) =>
          status === "active" && batch_id === row.batch_id && !isHandedIn(row.id, id),
      ),
    ),
    fees: invoices.filter((row) => row.student_id === student.id),
  }));
  const soon = new Date(Date.parse(now) + 2 * 86_400_000).toISOString();
  const nameOf = (name: string) => (isStudent ? "" : `${name}: `);
  const items: AttentionItem[] = [
    ...(isStudent ? exams : [])
      .filter(
        (row) =>
          !row.is_on_paper &&
          Date.parse(row.opens_at) <= Date.parse(now) &&
          !attempts.some(
            (attempt) => attempt.exam_id === row.id && attempt.status !== "in_progress",
          ),
      )
      .map((row) => ({
        key: row.id,
        title: `Exam: ${row.title}`,
        note: `Open until ${formatDateTime(row.closes_at, session.timeZone)}`,
        action: attempts.some((attempt) => attempt.exam_id === row.id) ? "Continue" : "Open",
        href: `/exams/${row.id}` as Route,
      })),
    ...open.flatMap(({ student, work, fees }) => {
      const overdue = sumAmounts(fees.map((row) => row.overdue ?? 0));
      return [
        ...work.slice(0, 5).map((row) => ({
          key: `${student.id} ${row.id}`,
          title: nameOf(student.full_name) + row.title,
          note: `${Date.parse(row.due_at) < Date.parse(soon) ? "Due soon" : "Due"}: ${formatDateTime(row.due_at, session.timeZone)}`,
          action: isStudent ? "Hand in" : "See",
          href: `/assignments/${row.id}` as Route,
        })),
        ...(overdue > 0
          ? [
              {
                key: `${student.id} fees`,
                title: `${nameOf(student.full_name)}${formatMoney(overdue, session.currency)} to pay`,
                note: "The date for paying has passed.",
                action: "See fees",
                href: "/fees" as Route,
                isLate: true,
              },
            ]
          : []),
      ];
    }),
  ];

  return (
    <>
      <AttentionPanel items={items} />
      <Shortcuts roles={session.roles} />
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        {open.map(({ student, fees }) => {
          const own = new Set(student.enrollments.map(({ id }) => id));
          const latest = results.find((row) => own.has(row.enrollment_id));
          return (
            <Section key={student.id} title={student.full_name}>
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
                    formatMoney(sumAmounts(fees.map((row) => row.balance ?? 0)), session.currency),
                  ],
                  [
                    "Latest result",
                    latest
                      ? `${latest.exams?.title}: ${formatScore(latest.total_marks, latest.max_marks)}`
                      : "No results yet",
                  ],
                ]}
              />
            </Section>
          );
        })}
        <Section title="Open and coming exams">
          {exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exams are planned.</p>
          ) : (
            <ul className="divide-y text-sm">
              {exams.map((row) => (
                <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link
                    href={`/exams/${row.id}` as Route}
                    className="font-medium text-primary hover:underline"
                  >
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
      </div>
    </>
  );
}
