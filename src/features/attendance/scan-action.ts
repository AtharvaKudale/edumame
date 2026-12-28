"use server";

import { z } from "zod";

import { runSafely } from "@/lib/actions/define-action";
import type { ActionState } from "@/lib/actions/state";
import { requireSession } from "@/lib/auth/session";
import { ActionError, unwrap } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { date, id } from "@/lib/validations/fields";

const schema = z.object({ token: id, batchId: id, subjectId: id, heldOn: date });

/** Looks up a scanned card. The message of a success is the enrollment id. Nothing is saved. */
export async function scanCard(values: z.input<typeof schema>): Promise<ActionState> {
  const session = await requireSession();
  return runSafely(async () => {
    if (!can(session.roles, "attendance.record")) {
      throw new ActionError("You do not have permission to do this.");
    }
    const input = schema.safeParse(values);
    if (!input.success) throw new ActionError("This is not an EduMame card");
    const supabase = await createClient();
    return unwrap(
      await supabase.rpc("scan_student_card", {
        p_token: input.data.token,
        p_batch_id: input.data.batchId,
        p_subject_id: input.data.subjectId,
        p_held_on: input.data.heldOn,
      }),
    );
  });
}
