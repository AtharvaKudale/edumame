import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Submitted attendance of one day. RLS limits it to the branch of the manager. */
export async function BranchAttendance({ date }: { date: string }) {
  const supabase = await createClient();
  const sessions = unwrap(
    await supabase
      .from("attendance_sessions")
      .select("id, subjects(name), batches(name, courses(name)), attendance_records(status)")
      .eq("held_on", date)
      .order("created_at"),
  );
  const rows = sessions.map((row) => {
    const count = (status: string) =>
      row.attendance_records.filter((record) => record.status === status).length;
    return {
      id: row.id,
      batch: `${row.batches?.courses?.name ?? ""} ${row.batches?.name ?? ""}`,
      subject: row.subjects?.name ?? "–",
      present: count("present"),
      late: count("late"),
      absent: count("absent"),
      excused: count("excused"),
    };
  });
  return (
    <DataTable
      caption="Attendance of the branch"
      rows={rows}
      getRowKey={(row) => row.id}
      emptyState={<EmptyState title="No attendance was submitted on this date" />}
      columns={[
        { id: "batch", header: "Batch", cell: (row) => row.batch },
        { id: "subject", header: "Subject", cell: (row) => row.subject },
        { id: "present", header: "Present", align: "end", cell: (row) => row.present },
        { id: "late", header: "Late", align: "end", cell: (row) => row.late },
        { id: "absent", header: "Absent", align: "end", cell: (row) => row.absent },
        { id: "excused", header: "Excused", align: "end", cell: (row) => row.excused },
      ]}
    />
  );
}
