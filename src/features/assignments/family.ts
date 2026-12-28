import "server-only";

import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Tells whether an enrollment of the signed-in student, or of a parent's child, has handed in work. */
export async function getHandedIn(assignmentIds: string[]) {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("list_handed_in", { p_assignment_ids: assignmentIds }));
  const keys = new Set(rows.map((row) => `${row.assignment_id} ${row.enrollment_id}`));
  return (assignmentId: string, enrollmentId: string) =>
    keys.has(`${assignmentId} ${enrollmentId}`);
}
