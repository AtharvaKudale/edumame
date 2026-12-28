"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { parseOptions } from "@/features/exams/parse-options";
import { IMPORT_LIMIT } from "@/features/exams/values";
import { defineAction } from "@/lib/actions/define-action";
import { requirePermission } from "@/lib/auth/session";
import { ActionError, describeDatabaseError, unwrap, unwrapChanged } from "@/lib/errors";
import { zonedToIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  amount,
  checkbox,
  id,
  integer,
  localDateTime,
  optionalId,
  optionalText,
  text,
} from "@/lib/validations/fields";

const difficulty = z.enum(["easy", "medium", "hard"]);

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
      difficulty,
      image_path: z.string().max(300).optional(),
      remove_image: checkbox,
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
        p_difficulty: input.difficulty,
        // Null keeps the present picture.
        p_image_path: input.image_path ?? (input.remove_image ? "" : null!),
      }),
    );
    return "Question saved";
  },
);

const importedQuestions = z
  .array(
    z.object({
      kind: z.enum(["single", "multiple", "true_false", "short", "long"]),
      prompt: text(5000),
      topic: z.string().max(120, "A topic has at most 120 characters").nullable(),
      marks: z.number().positive().max(9999),
      difficulty,
      options: z.array(z.object({ body: text(1000), is_correct: z.boolean() })).max(10),
      model_answer: z.string().max(5000).nullable(),
      explanation: z.string().max(5000).nullable(),
    }),
  )
  .min(1)
  .max(IMPORT_LIMIT);

export const importQuestions = defineAction(
  {
    permission: "questions.manage",
    schema: z.object({ bank_id: id, questions: z.string().max(900_000, "The file is too long") }),
  },
  async ({ input, supabase }) => {
    let list: unknown;
    try {
      list = JSON.parse(input.questions);
    } catch {
      throw new ActionError("The list of questions is damaged. Choose the file again.");
    }
    const parsed = importedQuestions.safeParse(list);
    if (!parsed.success) {
      const issue = parsed.error.issues[0]!;
      throw new ActionError(`Question ${Number(issue.path[0] ?? 0) + 1}: ${issue.message}`);
    }
    unwrap(
      await supabase.rpc("import_questions", {
        p_bank_id: input.bank_id,
        p_questions: parsed.data,
      }),
    );
    redirect(`/question-banks/${input.bank_id}` as Route);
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
        is_on_paper: checkbox,
        shuffle_questions: checkbox,
        shuffle_options: checkbox,
      })
      .refine((value) => value.closes_at > value.opens_at, {
        path: ["closes_at"],
        message: "The exam must close after it opens",
      })
      .refine(
        (value) => !(value.is_on_paper && (value.shuffle_questions || value.shuffle_options)),
        {
          path: ["is_on_paper"],
          message: "A paper exam has the same order for everybody",
        },
      ),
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
      section_id: optionalId,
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
            section_id: input.section_id,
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
    schema: z.object({
      id,
      position: integer(1, 1000),
      marks: amount,
      negative_marks: amount,
      section_id: optionalId,
    }),
  },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("exam_questions").update(values).eq("id", id).select("id"));
    return "Question saved";
  },
);

export const pickQuestions = defineAction(
  {
    permission: "exams.manage",
    schema: z.object({
      exam_id: id,
      count: integer(1, 200),
      bank_id: optionalId,
      topic: optionalText(120),
      difficulty: difficulty.optional(),
      kind: z.enum(["single", "multiple", "true_false", "short", "long"]).optional(),
      negative_marks: amount,
      section_id: optionalId,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("pick_questions", {
        p_exam_id: input.exam_id,
        p_count: input.count,
        p_negative_marks: input.negative_marks,
        p_bank_id: input.bank_id ?? undefined,
        p_topic: input.topic ?? undefined,
        p_difficulty: input.difficulty,
        p_kind: input.kind,
        p_section_id: input.section_id ?? undefined,
      }),
    );
    return "Questions added";
  },
);

const section = {
  title: text(100),
  position: integer(1, 100),
  minutes: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Enter whole minutes")
    .optional()
    .transform((value) => (value ? Number(value) : null)),
};

export const addExamSection = defineAction(
  { permission: "exams.manage", schema: z.object({ exam_id: id, ...section }) },
  async ({ input, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("exam_sections")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return "Section added";
  },
);

export const updateExamSection = defineAction(
  { permission: "exams.manage", schema: z.object({ id, ...section }) },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("exam_sections").update(values).eq("id", id).select("id"));
    return "Section saved";
  },
);

export const removeExamSection = defineAction(
  { permission: "exams.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("exam_sections").delete().eq("id", input.id).select("id"));
    return "Section removed";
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

const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;

const answerFileSchema = z.object({
  attemptId: id,
  examQuestionId: id,
  file: z.object({ path: z.string().max(300), type: z.enum(FILE_TYPES) }).nullable(),
});

/** Adds the photo of a handwritten answer, or takes it away. */
export async function saveAnswerFile(
  answer: z.input<typeof answerFileSchema>,
): Promise<{ error: string | null }> {
  await requirePermission("exams.attempt");
  const parsed = answerFileSchema.safeParse(answer);
  if (!parsed.success) return { error: "Use a photo or a PDF." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("attach_exam_file", {
    p_attempt_id: parsed.data.attemptId,
    p_exam_question_id: parsed.data.examQuestionId,
    p_path: (parsed.data.file?.path ?? null)!,
    p_type: (parsed.data.file?.type ?? null)!,
  });
  return { error: error && describeDatabaseError(error) };
}

export const attachPaperScan = defineAction(
  {
    permission: "exams.evaluate",
    schema: z.object({
      id,
      scan_path: z.string({ error: "Choose a file" }).max(300),
      scan_type: z.enum(FILE_TYPES),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("attach_paper_scan", {
        p_answer_id: input.id,
        p_path: input.scan_path,
        p_type: input.scan_type,
      }),
    );
    return "Scan added";
  },
);

const sheetSchema = z.object({
  examId: id,
  enrollmentId: id,
  answers: z.record(z.uuid(), z.array(z.number().int().min(1).max(10)).max(10)),
  replace: z.boolean(),
});

/** Saves one answer sheet after the teacher checked it. */
export async function saveAnswerSheet(
  sheet: z.input<typeof sheetSchema>,
): Promise<{ error: string | null; isDuplicate: boolean }> {
  await requirePermission("exams.evaluate");
  const parsed = sheetSchema.safeParse(sheet);
  if (!parsed.success) return { error: "The sheet cannot be saved.", isDuplicate: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_answer_sheet", {
    p_exam_id: parsed.data.examId,
    p_enrollment_id: parsed.data.enrollmentId,
    p_answers: parsed.data.answers,
    p_replace: parsed.data.replace,
  });
  return {
    error: error && describeDatabaseError(error),
    isDuplicate: error?.message === "duplicate",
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
