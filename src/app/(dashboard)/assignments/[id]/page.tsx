import { PaperclipIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  addAttachment,
  evaluateSubmission,
  removeAttachment,
  returnSubmission,
  saveAssignment,
  submitAssignment,
} from "@/features/assignments/actions";
import { getHandedIn } from "@/features/assignments/family";
import { assignmentFields } from "@/features/assignments/forms";
import { DOCUMENT_TYPES } from "@/features/learning/forms";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const metadata: Metadata = { title: "Assignment" };

type Assignment = Database["public"]["Tables"]["assignments"]["Row"];
type PartProps = { assignment: Assignment; session: Session };

export default async function AssignmentPage({ params }: PageProps<"/assignments/[id]">) {
  const session = await requirePermission("assignments.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from("assignments")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!assignment) notFound();
  const [{ data: batch }, { data: subject }, attachments] = await Promise.all([
    supabase
      .from("batches")
      .select("name, courses(name)")
      .eq("id", assignment.batch_id)
      .maybeSingle(),
    supabase.from("subjects").select("name").eq("id", assignment.subject_id).maybeSingle(),
    supabase
      .from("assignment_attachments")
      .select("id, title")
      .eq("assignment_id", id)
      .order("created_at")
      .then(unwrap),
  ]);
  const canManage = can(session.roles, "assignments.manage");

  return (
    <>
      <PageHeader
        title={assignment.title}
        description={`${subject?.name ?? ""}, ${batch?.courses?.name ?? ""} ${batch?.name ?? ""}`}
        actions={
          canManage && (
            <FormDialog
              trigger="Edit"
              variant="outline"
              title="Edit assignment"
              action={saveAssignment}
              fields={assignmentFields(session.timeZone, { assignment })}
            />
          )
        }
      />
      <Section
        title="Task"
        actions={
          canManage && (
            <FormDialog
              trigger="Attach file"
              size="sm"
              variant="outline"
              title="Attach a file"
              description="Students who can open the assignment can download it."
              action={addAttachment}
              submitLabel="Attach"
              fields={[
                { type: "hidden", name: "assignment_id", value: id },
                {
                  type: "file",
                  name: "file",
                  label: "File",
                  required: true,
                  bucket: "learning",
                  folder: `${session.instituteId}/${id}`,
                  accept: DOCUMENT_TYPES,
                  maxMegabytes: 25,
                  hint: "PDF, image, Word, PowerPoint or Excel, up to 25 MB.",
                },
              ]}
            />
          )
        }
      >
        <div className="space-y-4">
          {assignment.instructions && (
            <p className="max-w-prose text-sm whitespace-pre-wrap">{assignment.instructions}</p>
          )}
          <DetailList
            items={[
              ["Due", formatDateTime(assignment.due_at, session.timeZone)],
              ["Maximum marks", String(assignment.max_marks)],
              ["Late work", assignment.allow_late ? "Accepted, marked as late" : "Not accepted"],
              ...(assignment.published_at
                ? []
                : ([["Status", <StatusBadge key="status" status="draft" />]] as [
                    string,
                    React.ReactNode,
                  ][])),
            ]}
          />
          {attachments.length > 0 && (
            <ul aria-label="Attached files" className="divide-y border-t text-sm">
              {attachments.map((file) => (
                <li key={file.id} className="flex items-center gap-3 py-2">
                  <PaperclipIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <a
                    href={`/files/attachment/${file.id}`}
                    className="min-w-0 flex-1 break-words text-primary hover:underline"
                  >
                    {file.title}
                  </a>
                  {canManage && (
                    <ActionButton
                      action={removeAttachment}
                      values={{ id: file.id }}
                      label="Remove"
                      confirm={{
                        title: "Remove this file?",
                        description: "Students can no longer open it.",
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>
      {can(session.roles, "submissions.create") ? (
        <OwnWork assignment={assignment} session={session} />
      ) : can(session.roles, "submissions.read") ? (
        <Submissions assignment={assignment} session={session} />
      ) : (
        <ChildrenWork assignment={assignment} />
      )}
    </>
  );
}

/** A parent sees whether the work was handed in, not the work or its marks. */
async function ChildrenWork({ assignment }: { assignment: Assignment }) {
  const supabase = await createClient();
  const [children, isHandedIn] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id, students(full_name)")
      .eq("batch_id", assignment.batch_id)
      .eq("status", "active")
      .then(unwrap),
    getHandedIn([assignment.id]),
  ]);

  return (
    <Section title="Work of your children">
      <DataTable
        caption="Work of your children"
        rows={children}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No child in this batch" />}
        columns={[
          { id: "student", header: "Student", cell: (row) => row.students?.full_name },
          {
            id: "status",
            header: "Status",
            cell: (row) => (
              <StatusBadge status={isHandedIn(assignment.id, row.id) ? "handed_in" : "not_done"} />
            ),
          },
        ]}
      />
    </Section>
  );
}

/** Word files have no fixed pages to write on. */
const isPenReadable = (name: string | null) => /\.(pdf|png|jpe?g|webp)$/i.test(name ?? "");

const SUBMISSION_COLUMNS =
  "id, enrollment_id, attempt_no, body, file_name, storage_path, submitted_at, is_late, assignment_evaluations(marks, feedback, published_at), assignment_returns(comment)";

async function OwnWork({ assignment, session }: PartProps) {
  const supabase = await createClient();
  const [versions, { data: enrollment }] = await Promise.all([
    supabase
      .from("assignment_submissions")
      .select(SUBMISSION_COLUMNS)
      .eq("assignment_id", assignment.id)
      .order("attempt_no", { ascending: false })
      .then(unwrap),
    supabase
      .from("enrollments")
      .select("id, students!inner(user_id)")
      .eq("batch_id", assignment.batch_id)
      .eq("status", "active")
      .eq("students.user_id", session.userId)
      .maybeSingle(),
  ]);
  const evaluation = versions.flatMap((row) => row.assignment_evaluations)[0];
  // Returned work may come back after the due date.
  const returned = evaluation ? undefined : versions[0]?.assignment_returns[0];
  const isOpen =
    returned !== undefined ||
    assignment.allow_late ||
    Date.parse(assignment.due_at) > new Date().getTime();

  return (
    <>
      {evaluation && (
        <Section title={`Marks: ${evaluation.marks} of ${assignment.max_marks}`}>
          <p className="text-sm whitespace-pre-wrap">{evaluation.feedback ?? "No feedback"}</p>
        </Section>
      )}
      {returned && (
        <Alert>
          <AlertTitle>Your teacher asks you to correct this work</AlertTitle>
          <AlertDescription className="whitespace-pre-wrap">{returned.comment}</AlertDescription>
        </Alert>
      )}
      {versions.length > 0 && (
        <Section title="Handed in">
          <ol className="divide-y text-sm">
            {versions.map((row) => (
              <li key={row.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <p className="text-xs text-muted-foreground">
                  Version {row.attempt_no}, {formatDateTime(row.submitted_at, session.timeZone)}
                  {row.is_late && ", late"}
                </p>
                {row.body && <p className="whitespace-pre-wrap">{row.body}</p>}
                {row.storage_path && (
                  <a href={`/files/submission/${row.id}`} className="text-primary hover:underline">
                    {row.file_name}
                  </a>
                )}
                {row.storage_path &&
                  isPenReadable(row.file_name) &&
                  row.assignment_evaluations.length > 0 && (
                    <Link
                      href={`/marking/submission/${row.id}` as Route}
                      className="block text-primary hover:underline"
                    >
                      See the marks on your paper
                    </Link>
                  )}
              </li>
            ))}
          </ol>
        </Section>
      )}
      {!evaluation && enrollment && (
        <Section title={versions.length > 0 ? "Hand in a new version" : "Hand in your work"}>
          {isOpen ? (
            <ActionForm
              action={submitAssignment}
              submitLabel="Hand in"
              resetOnSuccess
              fields={[
                { type: "hidden", name: "assignment_id", value: assignment.id },
                { type: "textarea", name: "body", label: "Answer", rows: 6 },
                {
                  type: "file",
                  name: "file",
                  label: "File",
                  bucket: "submissions",
                  folder: `${session.instituteId}/${assignment.id}/${enrollment.id}`,
                  accept: [
                    "application/pdf",
                    "image/png",
                    "image/jpeg",
                    "image/webp",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                  ],
                  maxMegabytes: 10,
                  hint: "PDF, image or Word, up to 10 MB. The newest version counts.",
                },
              ]}
            />
          ) : (
            <p className="text-sm">The due date has passed.</p>
          )}
        </Section>
      )}
    </>
  );
}

async function Submissions({ assignment, session }: PartProps) {
  const supabase = await createClient();
  const [submissions, enrollments] = await Promise.all([
    supabase
      .from("assignment_submissions")
      .select(SUBMISSION_COLUMNS)
      .eq("assignment_id", assignment.id)
      .order("attempt_no", { ascending: false })
      .then(unwrap),
    supabase
      .from("enrollments")
      .select("id, students(full_name)")
      .eq("batch_id", assignment.batch_id)
      .eq("status", "active")
      .then(unwrap),
  ]);
  const rows = enrollments
    .map((enrollment) => ({
      id: enrollment.id,
      name: enrollment.students?.full_name ?? "",
      // Ordered by version, so the first match is the newest.
      work: submissions.find((row) => row.enrollment_id === enrollment.id),
    }))
    .map((row) => ({ ...row, evaluation: row.work?.assignment_evaluations[0] }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const canEvaluate = can(session.roles, "submissions.evaluate");

  return (
    <Section title={`Work: ${rows.filter(({ work }) => work).length} of ${rows.length} handed in`}>
      <DataTable
        caption="Work"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No students in this batch" />}
        columns={[
          { id: "student", header: "Student", cell: (row) => row.name },
          {
            id: "submitted",
            header: "Handed in",
            cell: ({ work }) =>
              work ? (
                <span className="flex items-center gap-2">
                  {formatDateTime(work.submitted_at, session.timeZone)}
                  {work.is_late && <StatusBadge status="late" />}
                  {work.assignment_returns.length > 0 && <StatusBadge status="returned" />}
                </span>
              ) : (
                "–"
              ),
          },
          {
            id: "work",
            header: "Work",
            cell: ({ work }) => (
              <div className="max-w-md space-y-1 whitespace-normal">
                {work?.body && <p className="line-clamp-4 text-xs">{work.body}</p>}
                {work?.storage_path && (
                  <Button asChild size="sm" variant="outline">
                    <a href={`/files/submission/${work.id}`}>{work.file_name}</a>
                  </Button>
                )}
                {canEvaluate && work?.storage_path && isPenReadable(work.file_name) && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/marking/submission/${work.id}` as Route}>Mark with the pen</Link>
                  </Button>
                )}
              </div>
            ),
          },
          {
            id: "marks",
            header: "Marks",
            cell: ({ evaluation }) =>
              evaluation
                ? `${evaluation.marks}${evaluation.published_at ? "" : " (not shown to student)"}`
                : "–",
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: ({ work, name, evaluation }) =>
              canEvaluate &&
              work && (
                <div className="flex flex-wrap justify-end gap-2">
                  {!evaluation && work.assignment_returns.length === 0 && (
                    <FormDialog
                      trigger="Return"
                      size="sm"
                      variant="outline"
                      title={`Return the work of ${name}`}
                      description="The student corrects it and hands in a new version, even after the due date."
                      action={returnSubmission}
                      submitLabel="Return work"
                      fields={[
                        { type: "hidden", name: "submission_id", value: work.id },
                        {
                          type: "textarea",
                          name: "comment",
                          label: "What to correct",
                          required: true,
                        },
                      ]}
                    />
                  )}
                  <FormDialog
                    trigger={evaluation ? "Change marks" : "Mark"}
                    size="sm"
                    variant="outline"
                    title={`Mark the work of ${name}`}
                    description={work.body ?? undefined}
                    action={evaluateSubmission}
                    fields={[
                      { type: "hidden", name: "submission_id", value: work.id },
                      {
                        type: "amount",
                        name: "marks",
                        label: `Marks, up to ${assignment.max_marks}`,
                        required: true,
                        defaultValue: evaluation?.marks,
                      },
                      {
                        type: "textarea",
                        name: "feedback",
                        label: "Feedback",
                        defaultValue: evaluation?.feedback,
                      },
                      {
                        type: "checkbox",
                        name: "is_published",
                        label: "Show marks and feedback to the student",
                        defaultChecked: true,
                      },
                    ]}
                  />
                </div>
              ),
          },
        ]}
      />
    </Section>
  );
}
