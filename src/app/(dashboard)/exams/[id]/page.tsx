import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { getBatchOptions } from "@/features/academics/options";
import {
  addExamBatch,
  addExamQuestions,
  cancelExam,
  extendExam,
  publishExam,
  publishResults,
  removeExamBatch,
  removeExamQuestion,
  reopenResults,
  saveExam,
  startAttempt,
  updateExamQuestion,
} from "@/features/exams/actions";
import { examFields } from "@/features/exams/forms";
import { examState, formatScore, QUESTION_KINDS, type QuestionKind } from "@/features/exams/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, isoToZoned, sumAmounts } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const metadata: Metadata = { title: "Exam" };

type Exam = Database["public"]["Tables"]["exams"]["Row"];
type PartProps = { exam: Exam; session: Session; state: string };

export default async function ExamPage({ params }: PageProps<"/exams/[id]">) {
  const session = await requirePermission("exams.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) notFound();
  const state = examState(exam, new Date().getTime());
  const canManage = can(session.roles, "exams.manage");

  return (
    <>
      <PageHeader
        title={exam.title}
        actions={canManage && <ManagerActions exam={exam} session={session} state={state} />}
      />
      <Section title="Details">
        <div className="space-y-4">
          <DetailList
            items={[
              ["Status", <StatusBadge key="status" status={state} />],
              ["Opens", formatDateTime(exam.opens_at, session.timeZone)],
              ["Closes", formatDateTime(exam.closes_at, session.timeZone)],
              ["Duration", `${exam.duration_minutes} minutes`],
              ["Attempts allowed", String(exam.max_attempts)],
              ["Pass marks", String(exam.pass_marks)],
            ]}
          />
          {exam.instructions && (
            <p className="max-w-prose text-sm whitespace-pre-wrap">{exam.instructions}</p>
          )}
        </div>
      </Section>
      {canManage ? (
        <>
          <Paper exam={exam} session={session} state={state} />
          <Batches exam={exam} session={session} state={state} />
          {exam.status !== "draft" && <Attempts exam={exam} session={session} state={state} />}
        </>
      ) : (
        <OwnAttempts exam={exam} session={session} state={state} />
      )}
    </>
  );
}

function ManagerActions({ exam, session, state }: PartProps) {
  const id = exam.id;
  return (
    <>
      {state === "draft" && (
        <>
          <FormDialog
            trigger="Edit"
            variant="outline"
            title="Edit exam"
            action={saveExam}
            fields={examFields(session.timeZone, { exam })}
          />
          <ActionButton
            action={publishExam}
            values={{ id }}
            label="Publish"
            variant="default"
            size="default"
            confirm={{
              title: "Publish this exam?",
              description: "Students of the chosen batches see it. The questions are then fixed.",
            }}
          />
        </>
      )}
      {["scheduled", "open", "closed"].includes(state) && (
        <FormDialog
          trigger="Extend"
          variant="outline"
          title="Move the closing time"
          action={extendExam}
          fields={[
            { type: "hidden", name: "id", value: id },
            {
              type: "datetime-local",
              name: "closes_at",
              label: "Closes at",
              required: true,
              defaultValue: isoToZoned(exam.closes_at, session.timeZone),
            },
          ]}
        />
      )}
      {["draft", "scheduled", "open", "closed"].includes(state) && (
        <ActionButton
          action={cancelExam}
          values={{ id }}
          label="Cancel exam"
          variant="destructive"
          size="default"
          confirm={{
            title: "Cancel this exam?",
            description: "Running attempts stop. This cannot be undone.",
          }}
        />
      )}
      {state === "closed" && (
        <ActionButton
          action={publishResults}
          values={{ id }}
          label="Publish results"
          variant="default"
          size="default"
          confirm={{
            title: "Publish the results?",
            description: "Students and parents see them at once. The best attempt counts.",
          }}
        />
      )}
      {state === "results_out" && (
        <FormDialog
          trigger="Reopen results"
          variant="outline"
          title="Reopen the results"
          description="Students and parents no longer see them until you publish again."
          action={reopenResults}
          submitLabel="Reopen"
          fields={[
            { type: "hidden", name: "id", value: id },
            { type: "textarea", name: "reason", label: "Reason", required: true },
          ]}
        />
      )}
    </>
  );
}

async function Paper({ exam, state }: PartProps) {
  const isDraft = state === "draft";
  const supabase = await createClient();
  const [rows, bank] = await Promise.all([
    supabase
      .from("exam_questions")
      .select("id, question_id, position, marks, negative_marks, questions(kind, prompt)")
      .eq("exam_id", exam.id)
      .order("position")
      .then(unwrap),
    isDraft
      ? supabase
          .from("questions")
          .select("id, prompt, topic, question_banks!inner(name, subject_id)")
          .eq("question_banks.subject_id", exam.subject_id)
          .is("archived_at", null)
          .order("created_at", { ascending: false })
          .limit(500)
          .then(unwrap)
      : [],
  ]);
  const used = new Set(rows.map(({ question_id }) => question_id));
  const total = sumAmounts(rows.map(({ marks }) => marks));

  return (
    <Section
      title={`Questions: ${rows.length}, ${total} marks`}
      actions={
        isDraft && (
          <FormDialog
            trigger="Add questions"
            size="sm"
            title="Add questions"
            description="Lists the question bank of the subject. Marks can be changed afterwards."
            action={addExamQuestions}
            submitLabel="Add"
            fields={[
              { type: "hidden", name: "exam_id", value: exam.id },
              {
                type: "checkboxes",
                name: "question_ids",
                label: "Questions",
                options: bank
                  .filter((question) => !used.has(question.id))
                  .map((question) => ({
                    value: question.id,
                    label: [question.topic, question.prompt.slice(0, 120)]
                      .filter(Boolean)
                      .join(": "),
                  })),
              },
              {
                type: "amount",
                name: "negative_marks",
                label: "Marks taken off for a wrong answer",
                required: true,
                defaultValue: 0,
              },
            ]}
          />
        )
      }
    >
      <DataTable
        caption="Questions"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No questions yet" />}
        columns={[
          { id: "position", header: "No.", cell: (row) => row.position },
          {
            id: "prompt",
            header: "Question",
            cell: (row) => (
              <span className="line-clamp-2 max-w-xl whitespace-normal">
                {row.questions?.prompt}
              </span>
            ),
          },
          {
            id: "kind",
            header: "Type",
            cell: (row) => QUESTION_KINDS[row.questions?.kind as QuestionKind],
          },
          { id: "marks", header: "Marks", align: "end", cell: (row) => row.marks },
          { id: "negative", header: "If wrong", align: "end", cell: (row) => -row.negative_marks },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              isDraft && (
                <div className="flex justify-end gap-2">
                  <FormDialog
                    trigger="Edit"
                    size="sm"
                    variant="outline"
                    title="Edit marks"
                    action={updateExamQuestion}
                    fields={[
                      { type: "hidden", name: "id", value: row.id },
                      {
                        type: "number",
                        name: "position",
                        label: "Number",
                        required: true,
                        min: 1,
                        defaultValue: row.position,
                      },
                      {
                        type: "amount",
                        name: "marks",
                        label: "Marks",
                        required: true,
                        defaultValue: row.marks,
                      },
                      {
                        type: "amount",
                        name: "negative_marks",
                        label: "Marks taken off",
                        required: true,
                        defaultValue: row.negative_marks,
                      },
                    ]}
                  />
                  <ActionButton
                    action={removeExamQuestion}
                    values={{ id: row.id }}
                    label="Remove"
                  />
                </div>
              ),
          },
        ]}
      />
    </Section>
  );
}

async function Batches({ exam, session, state }: PartProps) {
  const isDraft = state === "draft";
  const supabase = await createClient();
  const [rows, all, taught] = await Promise.all([
    supabase
      .from("exam_batches")
      .select("batch_id, batches(name, courses(name))")
      .eq("exam_id", exam.id)
      .then(unwrap),
    getBatchOptions(),
    supabase.rpc("list_my_classes").then(unwrap),
  ]);
  const chosen = new Set(rows.map(({ batch_id }) => batch_id));
  const own = new Set(
    taught.filter((row) => row.subject_id === exam.subject_id).map((row) => row.batch_id),
  );
  const options = all.filter(
    ({ value }) =>
      !chosen.has(value) && (session.roles.includes("administrator") || own.has(value)),
  );
  return (
    <Section
      title="Batches"
      actions={
        isDraft && (
          <FormDialog
            trigger="Add batch"
            size="sm"
            title="Add a batch"
            action={addExamBatch}
            submitLabel="Add"
            fields={[
              { type: "hidden", name: "exam_id", value: exam.id },
              {
                type: "select",
                name: "batch_id",
                label: "Batch",
                required: true,
                wide: true,
                options,
              },
            ]}
          />
        )
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="No batches yet" />
      ) : (
        <ul className="divide-y text-sm">
          {rows.map((row) => (
            <li key={row.batch_id} className="flex items-center justify-between gap-3 py-2">
              {row.batches?.courses?.name} {row.batches?.name}
              {isDraft && (
                <ActionButton
                  action={removeExamBatch}
                  values={{ exam_id: exam.id, batch_id: row.batch_id }}
                  label="Remove"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

async function Attempts({ exam, session }: PartProps) {
  const supabase = await createClient();
  const [attempts, results] = await Promise.all([
    supabase
      .from("exam_attempts")
      .select(
        "id, attempt_no, status, started_at, submitted_at, enrollments(students(full_name)), exam_answers(exam_evaluations(marks))",
      )
      .eq("exam_id", exam.id)
      .order("started_at")
      .then(unwrap),
    supabase
      .from("exam_results")
      .select("attempt_id, total_marks, max_marks, is_passed")
      .eq("exam_id", exam.id)
      .then(unwrap),
  ]);
  const byAttempt = new Map(results.map((row) => [row.attempt_id, row]));
  const passed = results.filter(({ is_passed }) => is_passed).length;
  const average =
    results.length > 0
      ? sumAmounts(results.map(({ total_marks }) => total_marks)) / results.length
      : null;

  return (
    <Section title={`Attempts: ${attempts.length}`}>
      <div className="space-y-4">
        {average !== null && (
          <p className="text-sm">
            Average {formatScore(Math.round(average * 100) / 100, results[0]!.max_marks)}. {passed}{" "}
            of {results.length} passed.
          </p>
        )}
        <DataTable
          caption="Attempts"
          rows={attempts}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No attempts yet" />}
          columns={[
            {
              id: "student",
              header: "Student",
              cell: (row) => row.enrollments?.students?.full_name,
            },
            { id: "attempt", header: "Attempt", cell: (row) => row.attempt_no },
            {
              id: "submitted",
              header: "Handed in",
              cell: (row) => formatDateTime(row.submitted_at, session.timeZone),
            },
            {
              id: "status",
              header: "Status",
              cell: (row) => (
                <StatusBadge status={row.status === "submitted" ? "needs_marking" : row.status} />
              ),
            },
            {
              id: "marks",
              header: "Marks",
              align: "end",
              cell: (row) =>
                sumAmounts(
                  row.exam_answers.flatMap(({ exam_evaluations }) =>
                    [exam_evaluations].flat().map((evaluation) => evaluation?.marks ?? 0),
                  ),
                ),
            },
            {
              id: "result",
              header: "Result",
              cell: (row) => {
                const result = byAttempt.get(row.id);
                return result ? (result.is_passed ? "Passed" : "Not passed") : "–";
              },
            },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) =>
                row.status !== "in_progress" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/exams/answers/${row.id}` as Route}>
                      {row.status === "submitted" ? "Mark" : "Open"}
                    </Link>
                  </Button>
                ),
            },
          ]}
        />
      </div>
    </Section>
  );
}

async function OwnAttempts({ exam, session, state }: PartProps) {
  if (!can(session.roles, "exams.attempt")) return null;
  const supabase = await createClient();
  const attempts = unwrap(
    await supabase
      .from("exam_attempts")
      .select("id, attempt_no, status, submitted_at, expires_at")
      .eq("exam_id", exam.id)
      .order("attempt_no"),
  );
  const now = new Date().getTime();
  const running = attempts.find(
    (row) => row.status === "in_progress" && Date.parse(row.expires_at) > now,
  );
  const canStart = state === "open" && (running || attempts.length < exam.max_attempts);

  return (
    <Section
      title="My attempts"
      actions={
        canStart && (
          <ActionButton
            action={startAttempt}
            values={{ exam_id: exam.id }}
            label={running ? "Continue" : "Start exam"}
            variant="default"
            size="default"
            {...(running
              ? {}
              : {
                  confirm: {
                    title: "Start the exam?",
                    description: `The clock starts at once and does not stop. You have ${exam.duration_minutes} minutes.`,
                  },
                })}
          />
        )
      }
    >
      <DataTable
        caption="My attempts"
        rows={attempts}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState title={state === "open" ? "You have not started yet" : "No attempts"} />
        }
        columns={[
          { id: "attempt", header: "Attempt", cell: (row) => row.attempt_no },
          {
            id: "submitted",
            header: "Handed in",
            cell: (row) => formatDateTime(row.submitted_at, session.timeZone),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => (
              <StatusBadge status={row.status === "in_progress" ? "in_progress" : "handed_in"} />
            ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              exam.results_published_at && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`/results/${row.id}` as Route}>See marked paper</Link>
                </Button>
              ),
          },
        ]}
      />
    </Section>
  );
}
