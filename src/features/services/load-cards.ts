import "server-only";

import type { CardData } from "@/features/services/id-card";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

type Filter = { batchId?: string; studentId?: string };

/** Cards that work today. RLS limits them to what the user may see. */
export async function loadCards(today: string, { batchId, studentId }: Filter = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("student_cards")
    .select(
      `id, token, valid_until, student_id,
       students!inner(full_name, admission_no, student_documents(id, created_at),
         enrollments!inner(batch_id, batches(name, courses(name))))`,
    )
    .is("revoked_at", null)
    .gte("valid_until", today)
    .eq("students.enrollments.status", "active")
    .eq("students.student_documents.kind", "photo")
    .is("students.student_documents.archived_at", null);
  if (batchId) query = query.eq("students.enrollments.batch_id", batchId);
  if (studentId) query = query.eq("student_id", studentId);
  const rows = unwrap(await query.limit(500));
  return rows
    .map(({ token, valid_until, students }): CardData => {
      const photo = students.student_documents.sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      )[0];
      return {
        token,
        validUntil: valid_until,
        name: students.full_name,
        admissionNo: students.admission_no,
        batch: students.enrollments
          .map(({ batches }) => `${batches?.courses?.name ?? ""} ${batches?.name ?? ""}`)
          .join(", "),
        photoId: photo?.id,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
