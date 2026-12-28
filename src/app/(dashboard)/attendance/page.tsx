import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { FamilyAttendance } from "@/features/attendance/family-attendance";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatTime } from "@/lib/format";
import { isIsoDate, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage({ searchParams }: PageProps<"/attendance">) {
  const session = await requirePermission("attendance.read");
  if (!can(session.roles, "attendance.record")) {
    return (
      <>
        <PageHeader
          title="Attendance"
          description="Late counts as attended. Excused classes are left out."
        />
        <FamilyAttendance />
      </>
    );
  }

  const { get } = readListParams(await searchParams);
  const requested = get("date");
  const date = isIsoDate(requested) && requested <= session.today ? requested : session.today;
  const supabase = await createClient();
  const [classes, extra, batches, holidays] = await Promise.all([
    supabase
      .rpc("list_attendance_classes", { p_institute_id: session.instituteId, p_on: date })
      .then(unwrap),
    supabase
      .from("attendance_sessions")
      .select("id, status, batch_id, subject_id, subjects(name), batches(name, courses(name))")
      .eq("held_on", date)
      .is("timetable_entry_id", null)
      .then(unwrap),
    supabase
      .from("batches")
      .select("id, name, courses(name, course_subjects(subjects(id, name)))")
      .eq("status", "active")
      .order("name")
      .then(unwrap),
    supabase
      .from("academic_events")
      .select("title")
      .eq("kind", "holiday")
      .lte("starts_on", date)
      .gte("ends_on", date)
      .then(unwrap),
  ]);
  const taught = session.roles.includes("administrator")
    ? null
    : new Set(
        unwrap(
          await supabase
            .from("teacher_assignments")
            .select("batch_id, subject_id")
            .or(`ends_on.is.null,ends_on.gte.${session.today}`),
        ).map((row) => `${row.batch_id}|${row.subject_id}`),
      );
  const pairs = batches.flatMap((batch) =>
    (batch.courses?.course_subjects ?? []).flatMap(({ subjects }) => {
      const value = `${batch.id}|${subjects?.id}`;
      return subjects && (!taught || taught.has(value))
        ? [{ value, label: `${batch.courses?.name} ${batch.name}: ${subjects.name}` }]
        : [];
    }),
  );

  const rows = [
    ...classes.map((row) => ({
      key: row.entry_id,
      time: `${formatTime(row.starts_at)} to ${formatTime(row.ends_at)}`,
      batch: row.batch_name,
      subject: row.subject_name,
      status: row.session_status,
      href: `/attendance/take?batch=${row.batch_id}&subject=${row.subject_id}&date=${date}&entry=${row.entry_id}`,
    })),
    ...extra.map((row) => ({
      key: row.id,
      time: "Extra class",
      batch: `${row.batches?.courses?.name ?? ""} ${row.batches?.name ?? ""}`,
      subject: row.subjects?.name ?? "",
      status: row.status as string | null,
      href: `/attendance/take?batch=${row.batch_id}&subject=${row.subject_id}&date=${date}`,
    })),
  ];

  return (
    <>
      <PageHeader title="Attendance" description={`Classes on ${formatDate(date)}`} />
      <ListToolbar
        action="/attendance"
        filters={[{ type: "date", name: "date", label: "Date", value: date }]}
      />
      {holidays.length > 0 ? (
        <EmptyState
          title={`Holiday: ${holidays[0]!.title}`}
          description="No attendance is taken on this date."
        />
      ) : (
        <>
          <DataTable
            caption="Classes"
            rows={rows}
            getRowKey={(row) => row.key}
            emptyState={
              <EmptyState
                title="No classes on the timetable"
                description="Use the form below for a class that is not on the timetable."
              />
            }
            columns={[
              { id: "time", header: "Time", cell: (row) => row.time },
              { id: "batch", header: "Batch", cell: (row) => row.batch },
              { id: "subject", header: "Subject", cell: (row) => row.subject },
              {
                id: "status",
                header: "Status",
                cell: (row) => <StatusBadge status={row.status ?? "not_taken"} />,
              },
              {
                id: "actions",
                header: "Actions",
                align: "end",
                cell: (row) => (
                  <Button asChild size="sm" variant={row.status ? "outline" : "default"}>
                    <Link href={row.href as Route}>{row.status ? "Open" : "Take attendance"}</Link>
                  </Button>
                ),
              },
            ]}
          />
          <Section title="Class outside the timetable">
            <ListToolbar
              action={"/attendance/take" as Route}
              hidden={{ date }}
              filters={[
                { type: "select", name: "class", label: "Batch and subject", options: pairs },
              ]}
            />
          </Section>
        </>
      )}
    </>
  );
}
