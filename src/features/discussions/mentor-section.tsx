import { FormDialog } from "@/components/forms/form-dialog";
import { Section } from "@/components/shared/details";
import { StatusBadge } from "@/components/shared/status-badge";
import { addMentorNote, setMentor } from "@/features/discussions/actions";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

/** The mentor of a student with the notes that the reader may see. */
export async function MentorSection({
  session,
  studentId,
}: {
  session: Session;
  studentId: string;
}) {
  const supabase = await createClient();
  const canAssign = can(session.roles, "mentoring.assign");
  const [{ data: mentor }, notes, teachers] = await Promise.all([
    supabase
      .from("student_mentors")
      .select("staff_id, mentor_name, starts_on")
      .eq("student_id", studentId)
      .is("ended_at", null)
      .maybeSingle(),
    supabase
      .from("mentor_notes")
      .select("id, met_on, body, is_shared, author_name")
      .eq("student_id", studentId)
      .order("met_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50)
      .then(unwrap),
    canAssign
      ? supabase.rpc("list_teachers", { p_institute_id: session.instituteId }).then(unwrap)
      : [],
  ]);
  // A teacher who is not the mentor has nothing to see here.
  if (!canAssign && !mentor && notes.length === 0) return null;
  const canWrite = !!mentor && can(session.roles, "mentoring.write");

  return (
    <Section
      title="Mentor"
      actions={
        <>
          {canWrite && (
            <FormDialog
              trigger="Add note"
              size="sm"
              title="Add a note"
              action={addMentorNote}
              fields={[
                { type: "hidden", name: "student_id", value: studentId },
                {
                  type: "date",
                  name: "met_on",
                  label: "Day of the meeting",
                  required: true,
                  wide: true,
                  defaultValue: session.today,
                },
                { type: "textarea", name: "body", label: "Note", required: true, rows: 5 },
                {
                  type: "checkbox",
                  name: "is_shared",
                  label: "Share with the student and the parents",
                },
              ]}
            />
          )}
          {canAssign && (
            <FormDialog
              trigger={mentor ? "Change mentor" : "Choose mentor"}
              size="sm"
              variant="outline"
              title="Mentor"
              description="A mentor sees this student and writes notes. Leave it empty to have no mentor."
              action={setMentor}
              fields={[
                { type: "hidden", name: "student_id", value: studentId },
                {
                  type: "select",
                  name: "staff_id",
                  label: "Teacher",
                  wide: true,
                  defaultValue: mentor?.staff_id,
                  options: teachers.map((row) => ({ value: row.staff_id, label: row.full_name })),
                },
              ]}
            />
          )}
        </>
      }
    >
      <p className="text-sm">
        {mentor
          ? `${mentor.mentor_name}, since ${formatDate(mentor.starts_on)}`
          : "No mentor is chosen yet"}
      </p>
      {notes.length > 0 && (
        <ul className="mt-3 divide-y text-sm">
          {notes.map((note) => (
            <li key={note.id} className="space-y-1 py-3">
              <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                {formatDate(note.met_on)}, {note.author_name}
                {!note.is_shared && <StatusBadge status="private" />}
              </p>
              <p className="max-w-prose break-words whitespace-pre-line">{note.body}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
