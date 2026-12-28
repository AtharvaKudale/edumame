"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { parseOptions } from "@/features/exams/parse-options";
import { defineAction } from "@/lib/actions/define-action";
import { requirePermission } from "@/lib/auth/session";
import { ActionError, describeDatabaseError, unwrap, unwrapChanged } from "@/lib/errors";
import { zonedToIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { amount, id, integer, localDateTime, optionalText, text } from "@/lib/validations/fields";

export const createBank = defineAction(
  { permission: "questions.manage", schema: z.object({ subject_id: id, name: text(120) }) },
  async ({ input, session, supabase }) => {
    const created = unwrapChanged(
      await supabase
        .from("question_banks")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    redirect(`/question-banks/${created.id}` as Route);
  },
);

export const saveQuestion = defineAction(
  {
    permission: "questions.manage",
    schema: z.object({
      id: id.optional(),
      bank_id: id,
      kind: z.enum(["single", "multiple", "true_false", "short", "long"]),
      prompt: text(5000),
      topic: optionalText(120),
      marks: amount,
      options: z.string().max(12_000).optional(),
      is_true: z.enum(["true", "false"]).optional(),
      model_answer: optionalText(5000),
      explanation: optionalText(5000),
    }),
  },
  async ({ input, supabase }) => {
    const options =
      input.kind === "true_false"
        ? [{ body: "True", is_correct: input.is_true === "true" }]
        : parseOptions(input.options ?? "");
    unwrap(
      await supabase.rpc("save_question", {
        p_bank_id: input.bank_id,
        p_question_id: (input.id ?? null)!,
        p_kind: input.kind,
        p_prompt: input.prompt,
        p_topic: input.topic!,
        p_marks: input.marks,
        p_options: options,
        p_model_answer: input.model_answer!,
        p_explanation: input.explanation!,
      }),
    );
    return "Question saved";
  },
);

export const archiveQuestion = defineAction(
  { permission: "questions.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("archive_question", { p_question_id: input.id }));
    return "Question archived";
  },
);

export const saveExam = defineAction(
  {
    permission: "exams.manage",
    schema: z
      .object({
        id: id.optional(),
        subject_id: id.optional(),
        title: text(),
        instructions: optionalText(10_000),
        opens_at: localDateTime,
        closes_at: localDateTime,
        duration_minutes: integer(1, 600),
        max_attempts: integer(1, 10),
        pass_marks: amount,
      })
      .refine((value) => value.closes_at > value.opens_at, {
        path: ["closes_at"],
        message: "The exam must close after it opens",
      }),
  },
  async ({ input: { id, subject_id, ...rest }, session, supabase }) => {
    const values = {
      ...rest,
      opens_at: zonedToIso(rest.opens_at, session.timeZone),
      closes_at: zonedToIso(rest.closes_at, session.timeZone),
    };
    if (id) {
      unwrapChanged(await supabase.from("exams").update(values).eq("id", id).select("id"));
      return "Exam saved";
    }
    if (!subject_id) throw new ActionError("Choose a subject");
    const created = unwrapChanged(
      await supabase
        .from("exams")
        .insert({ ...values, subject_id, institute_id: session.instituteId })
        .select("id"),
    );
    redirect(`/exams/${created.id}` as Route);
  },
);

export const addExamBatch = defineAction(
  { permission: "exams.manage", schema: z.object({ exam_id: id, batch_id: id }) },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("exam_batches")
        .insert({ ...input, institute_id: session.instituteId })
        .select("batch_id"),
    );
    return "Batch added";
  },
);

export const removeExamBatch = defineAction(
  { permission: "exams.manage", schema: z.object({ exam_id: id, batch_id: id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("exam_batches").delete().match(input).select("batch_id"));
    return "Batch removed";
  },
);

export const addExamQuestions = defineAction(
  {
    permission: "exams.manage",
    schema: z.object({
      exam_id: id,
      question_ids: z.array(id).min(1, "Choose at least one question"),
      negative_marks: amount,
    }),
  },
  async ({ input, session, supabase }) => {
    const questions = unwrap(
      await supabase.from("questions").select("id, default_marks").in("id", input.question_ids),
    );
    unwrap(
      await supabase
        .from("exam_questions")
        .insert(
          questions.map((question) => ({
            institute_id: session.instituteId,
            exam_id: input.exam_id,
            question_id: question.id,
            marks: question.default_marks,
            negative_marks: input.negative_marks,
            // A trigger numbers the questions.
            position: null as unknown as number,
          })),
        )
        .select("id"),
    );
    return "Questions added";
  },
);

export const updateExamQuestion = defineAction(
  {
    permission: "exams.manage",
    schema: z.object({ id, position: integer(1, 1000), marks: amount, negative_marks: amount }),
  },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("exam_questions").update(values).eq("id", id).select("id"));
    return "Question saved";
  },
);

export const removeExamQuestion = defineAction(
  { permission: "exams.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("exam_questions").delete().eq("id", input.id).select("id"));
    return "Question removed from the exam";
  },
);

export const publishExam = defineAction(
  { permission: "exams.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("publish_exam", { p_exam_id: input.id }));
    return "Exam published";
  },
);

export const extendExam = defineAction(
  { permission: "exams.manage", schema: z.object({ id, closes_at: localDateTime }) },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase.rpc("extend_exam", {
        p_exam_id: input.id,
        p_closes_at: zonedToIso(input.closes_at, session.timeZone),
      }),
    );
    return "Closing time changed";
  },
);

export const cancelExam = defineAction(
  { permission: "exams.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("cancel_exam", { p_exam_id: input.id }));
    return "Exam cancelled";
  },
);

export const startAttempt = defineAction(
  { permission: "exams.attempt", schema: z.object({ exam_id: id }) },
  async ({ input, supabase }) => {
    const attempt = unwrap(await supabase.rpc("start_exam_attempt", { p_exam_id: input.exam_id }));
    redirect(`/exams/attempt/${attempt}` as Route);
  },
);

const answerSchema = z.object({
  attemptId: id,
  examQuestionId: id,
  selected: z.array(id).max(10),
  text: z.string().max(20_000).nullable(),
});

/** Called while the student writes, so it answers with data and does not refresh the page. */
export async function saveAnswer(
  answer: z.input<typeof answerSchema>,
): Promise<{ error: string | null; isClosed: boolean }> {
  await requirePermission("exams.attempt");
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success) return { error: "The answer is too long.", isClosed: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_exam_answer", {
    p_attempt_id: parsed.data.attemptId,
    p_exam_question_id: parsed.data.examQuestionId,
    p_selected_option_ids: parsed.data.selected,
    p_answer_text: parsed.data.text!,
  });
  return {
    error: error && describeDatabaseError(error),
    isClosed: error?.message === "window_closed",
  };
}

export const submitAttempt = defineAction(
  { permission: "exams.attempt", schema: z.object({ attempt_id: id, exam_id: id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("submit_exam_attempt", { p_attempt_id: input.attempt_id }));
    redirect(`/exams/${input.exam_id}` as Route);
  },
);

export const evaluateAnswer = defineAction(
  {
    permission: "exams.evaluate",
    schema: z.object({
      id,
      marks: z
        .string({ error: "Enter the marks" })
        .regex(/^-?\d{1,4}(\.\d{1,2})?$/, "Enter marks such as 4 or 2.5")
        .transform(Number),
      feedback: optionalText(5000),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("evaluate_answer", {
        p_answer_id: input.id,
        p_marks: input.marks,
        p_feedback: input.feedback!,
      }),
    );
    return "Marks saved";
  },
);

export const publishResults = defineAction(
  { permission: "results.publish", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    const count = unwrap(await supabase.rpc("publish_results", { p_exam_id: input.id }));
    return `Results published for ${count} ${count === 1 ? "student" : "students"}`;
  },
);

export const reopenResults = defineAction(
  { permission: "results.publish", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("reopen_results", { p_exam_id: input.id, p_reason: input.reason }));
    return "Results reopened";
  },
);
