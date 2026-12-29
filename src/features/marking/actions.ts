"use server";

import { z } from "zod";

import { penMarkSchema } from "@/features/marking/values";
import { requireSession } from "@/lib/auth/session";
import { describeDatabaseError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  submissionId: z.uuid().nullable(),
  answerId: z.uuid().nullable(),
  page: z.number().int().min(1).max(100),
  marks: z.array(penMarkSchema).max(1000),
});

/** The database checks that the user marks this paper. */
export async function savePenMarks(
  input: z.input<typeof schema>,
): Promise<{ error: string | null }> {
  await requireSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "There are too many marks on this page." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_pen_marks", {
    p_submission_id: parsed.data.submissionId!,
    p_answer_id: parsed.data.answerId!,
    p_page: parsed.data.page,
    p_marks: parsed.data.marks,
  });
  return { error: error && describeDatabaseError(error) };
}
