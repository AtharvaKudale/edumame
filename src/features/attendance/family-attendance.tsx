import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { attendancePercentage, formatPercentage } from "@/features/attendance/totals";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** Attendance of the signed-in student or of linked children. RLS decides which. */
export async function FamilyAttendance({ studentId }: { studentId?: string }) {
  const supabase = await createClient();
  let query = supabase
    .from("enrollments")
    .select("id, status, students!inner(full_name), batches(name, courses(name))")
    .order("enrolled_on", { ascending: false });
  if (studentId) query = query.eq("student_id", studentId);
  const enrollments = unwrap(await query);
  if (enrollments.length === 0) return <EmptyState title="No enrollments" />;
  const ids = enrollments.map(({ id }) => id);

  const [totals, recent, subjects] = await Promise.all([
    supabase.from("attendance_totals").select("*").in("enrollment_id", ids).then(unwrap),
    supabase
      .from("attendance_records")
      .select("id, enrollment_id, status, remarks, attendance_sessions!inner(held_on, subject_id)")
      .in("enrollment_id", ids)
      .neq("status", "present")
      .order("created_at", { ascending: false })
      .limit(50)
      .then(unwrap),
    supabase.from("subjects").select("id, name").then(unwrap),
  ]);
  const subjectNames = new Map(subjects.map(({ id, name }) => [id, name]));

  return enrollments.map((enrollment) => {
    const rows = totals.filter((row) => row.enrollment_id === enrollment.id);
    const exceptions = recent.filter((row) => row.enrollment_id === enrollment.id);
    return (
      <Section
        key={enrollment.id}
        title={`${enrollment.students.full_name}, ${enrollment.batches?.courses?.name ?? ""} ${enrollment.batches?.name ?? ""}: ${formatPercentage(attendancePercentage(rows))}`}
      >
        <div className="space-y-6">
          <DataTable
            caption="Attendance by subject"
            rows={rows}
            getRowKey={(row) => row.subject_id ?? ""}
            emptyState={<EmptyState title="No attendance yet" />}
            columns={[
              {
                id: "subject",
                header: "Subject",
                cell: (row) => subjectNames.get(row.subject_id ?? "") ?? "–",
              },
              { id: "classes", header: "Classes", align: "end", cell: (row) => row.classes },
              { id: "present", header: "Present", align: "end", cell: (row) => row.present },
              { id: "late", header: "Late", align: "end", cell: (row) => row.late },
              { id: "absent", header: "Absent", align: "end", cell: (row) => row.absent },
              { id: "excused", header: "Excused", align: "end", cell: (row) => row.excused },
              {
                id: "percentage",
                header: "Attendance",
                align: "end",
                cell: (row) => formatPercentage(attendancePercentage([row])),
              },
            ]}
          />
          {exceptions.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-medium">Recent absences and late arrivals</h3>
              <ul className="divide-y text-sm">
                {exceptions.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-2">
                    <span>{formatDate(row.attendance_sessions.held_on)}</span>
                    <span>{subjectNames.get(row.attendance_sessions.subject_id)}</span>
                    <StatusBadge status={row.status} />
                    {row.remarks && <span className="text-muted-foreground">{row.remarks}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Section>
    );
  });
}
