import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintHeader } from "@/components/shared/print-header";
import { OPTION_LETTERS } from "@/features/exams/omr/layout";
import { QuestionImage } from "@/features/exams/question-image";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { sumAmounts } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Question paper" };

export default async function QuestionPaperPage({
  params,
  searchParams,
}: PageProps<"/print/question-paper/[id]">) {
  const session = await requirePermission("exams.manage");
  const { id } = await params;
  const isKey = (await searchParams).key === "1";
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: exam }, sections, questions] = await Promise.all([
    supabase
      .from("exams")
      .select("title, instructions, duration_minutes, subjects(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("exam_sections")
      .select("id, title, position, minutes")
      .eq("exam_id", id)
      .order("position")
      .then(unwrap),
    supabase
      .from("exam_questions")
      .select(
        `id, position, marks, negative_marks, section_id, questions(id, kind, prompt, image_path,
         question_options(id, body, position), question_answer_keys(correct_option_ids, model_answer))`,
      )
      .eq("exam_id", id)
      .order("position")
      .order("id")
      .then(unwrap),
  ]);
  // The questions are open to the people who set the exam only.
  if (!exam || questions.length === 0) notFound();
  const place = (sectionId: string | null) => sections.findIndex((item) => item.id === sectionId);
  const rows = questions.sort((a, b) => place(a.section_id) - place(b.section_id));

  return (
    <article className="space-y-6">
      <PrintHeader session={session} title={isKey ? "Answer key" : exam.title}>
        <p className="text-sm">
          {[isKey && exam.title, exam.subjects?.name].filter(Boolean).join(", ")}
        </p>
        <p className="text-sm">
          Time: {exam.duration_minutes} minutes. Marks: {sumAmounts(rows.map(({ marks }) => marks))}
        </p>
      </PrintHeader>
      {!isKey && exam.instructions && (
        <p className="text-sm whitespace-pre-wrap">{exam.instructions}</p>
      )}
      <ol className="space-y-4 text-sm">
        {rows.map((row, index) => {
          const question = row.questions!;
          const section = sections.find((item) => item.id === row.section_id);
          const key = [question.question_answer_keys].flat()[0];
          const options = [...question.question_options].sort((a, b) => a.position - b.position);
          const correct = options.flatMap((option, at) =>
            key?.correct_option_ids.includes(option.id)
              ? [question.kind === "true_false" ? option.body : OPTION_LETTERS[at]!]
              : [],
          );
          return (
            <li key={row.id} className="break-inside-avoid space-y-2">
              {section && section.id !== rows[index - 1]?.section_id && (
                <h2 className="pt-2 text-base font-semibold">
                  {section.title}
                  {section.minutes !== null && ` (${section.minutes} minutes)`}
                </h2>
              )}
              {isKey ? (
                <p className="whitespace-pre-wrap">
                  <strong>{index + 1}.</strong>{" "}
                  {correct.join(", ") || key?.model_answer || "Marked by the teacher"}
                </p>
              ) : (
                <>
                  <div className="flex gap-3">
                    <strong>{index + 1}.</strong>
                    <p className="grow whitespace-pre-wrap">{question.prompt}</p>
                    <span className="shrink-0">
                      [{row.marks}
                      {row.negative_marks > 0 && `, wrong −${row.negative_marks}`}]
                    </span>
                  </div>
                  {question.image_path && (
                    <QuestionImage questionId={question.id} number={index + 1} />
                  )}
                  {options.length > 0 && (
                    <ul className="grid grid-cols-2 gap-x-6 gap-y-1 pl-6">
                      {options.map((option, at) => (
                        <li key={option.id}>
                          ({question.kind === "true_false" ? "TF"[at] : OPTION_LETTERS[at]}){" "}
                          {option.body}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
    </article>
  );
}
