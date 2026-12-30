"use server";

import { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import { describeDatabaseError } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { id } from "@/lib/validations/fields";

const schema = z.object({
  lessonId: id,
  /** Question id to the places of the chosen options, from 1. */
  answers: z.record(z.uuid(), z.array(z.number().int().min(1).max(8)).max(8)),
});

export type CheckedAnswer = { isCorrect: boolean; correct: number[]; explanation: string | null };
type QuizCheck = { error: string } | { checked: Record<string, CheckedAnswer> };

/** Checks a try and returns the right answers. The page keeps the try on screen, so nothing is refreshed. */
export async function checkLessonQuiz(input: z.input<typeof schema>): Promise<QuizCheck> {
  const session = await requireSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success || !can(session.roles, "submissions.create")) {
    return { error: "Your answers could not be checked." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_lesson_quiz", {
    p_lesson_id: parsed.data.lessonId,
    p_answers: parsed.data.answers,
  });
  if (error) return { error: describeDatabaseError(error) };
  return {
    checked: Object.fromEntries(
      data.map((row) => [
        row.question_id,
        { isCorrect: row.is_correct, correct: row.correct, explanation: row.explanation },
      ]),
    ),
  };
}
