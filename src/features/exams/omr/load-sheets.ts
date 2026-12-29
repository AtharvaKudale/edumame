import type { SheetQuestion } from "@/features/exams/omr/layout";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export type Sheets = {
  title: string;
  is_open: boolean;
  questions: SheetQuestion[];
  students: {
    enrollment_id: string;
    name: string;
    admission_no: string;
    batch_id: string;
    batch: string;
    attempt_id: string | null;
    read: number;
  }[];
};

/** What get_answer_sheets returns, or null when the user does not mark this exam. */
export async function loadSheets(examId: string): Promise<Sheets | null> {
  if (!isUuid(examId)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_answer_sheets", { p_exam_id: examId });
  return data as unknown as Sheets | null;
}
