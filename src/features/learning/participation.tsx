import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** Who finished a lesson, and how their practice went. For the teachers of the subject and administrators. */
export async function LessonParticipation({
  lessonId,
  timeZone,
}: {
  lessonId: string;
  timeZone: string;
}) {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("lesson_participation", { p_lesson_id: lessonId }));
  const done = rows.filter((row) => row.completed_at).length;
  return (
    <Section title={`Students: ${done} of ${rows.length} done`}>
      <DataTable
        caption="Students of this lesson"
        rows={rows}
        getRowKey={(row) => row.enrollment_id}
        emptyState={<EmptyState title="No students can open this lesson yet" />}
        columns={[
          { id: "student", header: "Student", cell: (row) => row.student_name },
          { id: "batch", header: "Batch", cell: (row) => row.batch_name },
          {
            id: "done",
            header: "Lesson",
            cell: (row) =>
              row.completed_at ? (
                `Done ${formatDateTime(row.completed_at, timeZone)}`
              ) : (
                <StatusBadge status="not_done" />
              ),
          },
          {
            id: "practice",
            header: "Best practice result",
            align: "end",
            cell: (row) =>
              row.quiz_attempts > 0
                ? `${Math.round(row.quiz_best)}% (tries: ${row.quiz_attempts})`
                : "–",
          },
        ]}
      />
    </Section>
  );
}
