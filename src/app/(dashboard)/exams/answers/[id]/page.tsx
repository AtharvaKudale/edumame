import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { evaluateAnswer } from "@/features/exams/actions";
import { OptionList } from "@/features/exams/option-list";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mark answers" };

export default async function AnswersPage({ params }: PageProps<"/exams/answers/[id]">) {
  await requirePermission("exams.evaluate");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: attempt } = await supabase
    .from("exam_attempts")
    .select(
      "id, attempt_no, status, exams(id, title, results_published_at), enrollments(students(full_name))",
    )
    .eq("id", id)
    .neq("status", "in_progress")
    .maybeSingle();
  if (!attempt?.exams) notFound();
  const answers = unwrap(
    await supabase
      .from("exam_answers")
      .select(
        `id, selected_option_ids, answer_text, exam_evaluations(marks, feedback, is_auto),
         exam_questions(position, marks, questions(prompt, question_options(id, body, position),
           question_answer_keys(correct_option_ids, model_answer)))`,
      )
      .eq("attempt_id", id),
  ).sort((a, b) => (a.exam_questions?.position ?? 0) - (b.exam_questions?.position ?? 0));
  const isLocked = attempt.exams.results_published_at !== null;

  return (
    <>
      <PageHeader
        title={attempt.enrollments?.students?.full_name ?? "Student"}
        description={`${attempt.exams.title}, attempt ${attempt.attempt_no}`}
      />
      <Link
        href={`/exams/${attempt.exams.id}` as Route}
        className="text-sm text-primary hover:underline"
      >
        Back to the exam
      </Link>
      {answers.map((answer) => {
        const question = answer.exam_questions?.questions;
        const key = [question?.question_answer_keys].flat()[0];
        const evaluation = [answer.exam_evaluations].flat()[0];
        return (
          <Section
            key={answer.id}
            title={`Question ${answer.exam_questions?.position}: ${
              evaluation ? evaluation.marks : "not marked"
            } of ${answer.exam_questions?.marks}`}
          >
            <div className="space-y-4 text-sm">
              <p className="font-medium whitespace-pre-wrap">{question?.prompt}</p>
              <OptionList
                options={[...(question?.question_options ?? [])]
                  .sort((a, b) => a.position - b.position)
                  .map((option) => ({
                    body: option.body,
                    is_selected: answer.selected_option_ids.includes(option.id),
                    is_correct: key?.correct_option_ids.includes(option.id) ?? false,
                  }))}
              />
              {question?.question_options.length === 0 && (
                <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">
                  {answer.answer_text || "No answer"}
                </p>
              )}
              {key?.model_answer && (
                <p className="whitespace-pre-wrap text-muted-foreground">
                  Model answer: {key.model_answer}
                </p>
              )}
              {isLocked ? (
                evaluation?.feedback && <p>Feedback: {evaluation.feedback}</p>
              ) : (
                <ActionForm
                  action={evaluateAnswer}
                  submitLabel="Save marks"
                  fields={[
                    { type: "hidden", name: "id", value: answer.id },
                    {
                      type: "text",
                      name: "marks",
                      label: evaluation?.is_auto ? "Marks (set automatically)" : "Marks",
                      required: true,
                      defaultValue: evaluation?.marks,
                    },
                    {
                      type: "text",
                      name: "feedback",
                      label: "Feedback",
                      defaultValue: evaluation?.feedback,
                    },
                  ]}
                />
              )}
            </div>
          </Section>
        );
      })}
    </>
  );
}
