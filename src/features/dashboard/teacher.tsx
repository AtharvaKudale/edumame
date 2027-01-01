import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { AttentionPanel, attention } from "@/features/dashboard/attention";
import { Shortcuts } from "@/features/dashboard/shortcuts";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export async function TeacherOverview({ session }: { session: Session }) {
  const supabase = await createClient();
  const [classes, unmarked, attempts, leaves] = await Promise.all([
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
    supabase
      .from("leave_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending")
      .gte("ends_on", session.today),
  ]);

  const takeHref = (row: (typeof classes)[number]) =>
    `/attendance/take?batch=${row.batch_id}&subject=${row.subject_id}&date=${session.today}&entry=${row.entry_id}` as Route;
  const items = [
    ...classes
      .filter((row) => row.session_status !== "submitted")
      .map((row) => ({
        key: row.entry_id,
        title: `Take attendance: ${row.batch_name}, ${row.subject_name}`,
        note: `Today, ${formatTime(row.starts_at)} to ${formatTime(row.ends_at)}`,
        action: "Take",
        href: takeHref(row),
      })),
    ...attention(unmarked, "assignment to mark", "assignments to mark", {
      action: "Mark",
      href: "/assignments" as Route,
    }),
    ...attention(attempts.count, "exam paper to mark", "exam papers to mark", {
      action: "Mark",
      href: "/exams" as Route,
    }),
    ...attention(leaves.count, "student asks for leave", "students ask for leave", {
      action: "Decide",
      href: "/leave?status=pending" as Route,
    }),
  ];

  return (
    <>
      <AttentionPanel items={items} />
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
                  <Link href={takeHref(row)} className="text-primary hover:underline">
                    Take attendance
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Shortcuts roles={session.roles} />
    </>
  );
}
