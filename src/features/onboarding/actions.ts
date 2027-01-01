"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { STAFF_ROLES } from "@/config/roles";
import { joinSchema } from "@/features/onboarding/schema";
import { sendInvitation } from "@/features/users/invite";
import { defineAction, readForm, runSafely, toFieldErrors } from "@/lib/actions/define-action";
import type { ActionState } from "@/lib/actions/state";
import { isSupabaseConfigured } from "@/lib/env";
import { ActionError, unwrap, unwrapChanged } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { checkbox, id, optionalId, optionalPhone, text } from "@/lib/validations/fields";

/** For visitors, so without a session. The database limits how many requests can wait. */
export async function submitJoinRequest(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = joinSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  return runSafely(async () => {
    if (!isSupabaseConfigured()) throw new ActionError("This page is not set up yet.");
    const { slug, consent: _consent, ...request } = parsed.data;
    const supabase = await createClient();
    const token = unwrap(
      await supabase.rpc("submit_join_request", { p_slug: slug, p_request: request }),
    );
    redirect(`/join/request/${token}` as Route);
  });
}

type Invitation = Parameters<typeof sendInvitation>[0];

/** The record is saved by now, so a failed email must not look like a failed approval. */
async function tryInvite(who: string, invitation: Invitation): Promise<string> {
  try {
    await sendInvitation(invitation);
    return `The ${who} can sign in.`;
  } catch (error) {
    if (!(error instanceof ActionError)) throw error;
    return `The ${who} is not invited yet: ${error.message} You can invite them from the student record.`;
  }
}

export const admitRequest = defineAction(
  {
    permission: "applications.approve",
    schema: z.object({ id, batch_id: id, existing_student_id: optionalId, confirm_new: checkbox }),
  },
  async ({ input, session, supabase }) => {
    const studentId = unwrap(
      await supabase.rpc("admit_join_request", {
        p_request_id: input.id,
        p_batch_id: input.batch_id,
        p_existing_student_id: input.existing_student_id ?? undefined,
        p_confirm_new: input.confirm_new,
      }),
    );
    const [request, student] = await Promise.all([
      supabase
        .from("join_requests")
        .select("guardian_email")
        .eq("id", input.id)
        .single()
        .then(unwrap),
      supabase
        .from("students")
        .select("email, user_id, student_guardians(guardians(id, email, user_id))")
        .eq("id", studentId)
        .single()
        .then(unwrap),
    ]);
    const institute_id = session.instituteId;
    const notes = ["Student admitted."];
    if (student.email && !student.user_id) {
      notes.push(
        await tryInvite("student", { institute_id, kind: "student", target_id: studentId }),
      );
    }
    // Only the guardian of this request. Others of an existing student were not asked for.
    const guardian = student.student_guardians.find(
      ({ guardians }) =>
        guardians?.email && guardians.email.toLowerCase() === request.guardian_email,
    )?.guardians;
    if (guardian && !guardian.user_id) {
      notes.push(
        await tryInvite("guardian", { institute_id, kind: "guardian", target_id: guardian.id }),
      );
    }
    if (request.guardian_email && !guardian) {
      // The admission found this guardian by name and phone, and keeps what was on record.
      notes.push(
        "The guardian is on record without the email address of the request. Check it in the student record, and invite them there.",
      );
    }
    return notes.join(" ");
  },
);

export const forwardRequest = defineAction(
  {
    permission: "applications.manage",
    schema: z.object({ id, course_id: id, academic_year_id: id }),
  },
  async ({ input, supabase }) => {
    const applicationId = unwrap(
      await supabase.rpc("forward_join_request", {
        p_request_id: input.id,
        p_course_id: input.course_id,
        p_academic_year_id: input.academic_year_id,
      }),
    );
    revalidatePath("/", "layout");
    redirect(`/applications/${applicationId}` as Route);
  },
);

export const approveParent = defineAction(
  { permission: "guardians.manage", schema: z.object({ id, student_id: id }) },
  async ({ input, session, supabase }) => {
    const guardianId = unwrap(
      await supabase.rpc("approve_parent_request", {
        p_request_id: input.id,
        p_student_id: input.student_id,
      }),
    );
    const guardian = unwrap(
      await supabase.from("guardians").select("user_id").eq("id", guardianId).single(),
    );
    if (guardian.user_id) return "Parent linked. They can sign in with the account they have.";
    const note = await tryInvite("parent", {
      institute_id: session.instituteId,
      kind: "guardian",
      target_id: guardianId,
    });
    return `Parent linked. ${note}`;
  },
);

export const approveStaff = defineAction(
  {
    permission: "users.manage",
    schema: z.object({
      id,
      role_keys: z
        .array(z.string())
        .min(1, "Choose at least one role")
        .refine((keys) => keys.every((key) => STAFF_ROLES.some((role) => role === key)), {
          message: "Choose roles of staff",
        }),
    }),
  },
  async ({ input, session, supabase }) => {
    const request = unwrapChanged(
      await supabase
        .from("join_requests")
        .select("full_name, email")
        .eq("id", input.id)
        .eq("kind", "staff")
        .eq("status", "pending"),
    );
    const message = await sendInvitation({
      institute_id: session.instituteId,
      kind: "member",
      full_name: request.full_name,
      email: request.email ?? undefined,
      role_keys: input.role_keys,
    });
    unwrap(await supabase.rpc("approve_staff_request", { p_request_id: input.id }));
    return message;
  },
);

export const rejectRequest = defineAction(
  { permission: "join_requests.manage", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("reject_join_request", {
        p_request_id: input.id,
        p_reason: input.reason,
      }),
    );
    return "Request rejected";
  },
);

export const finishWelcome = defineAction(
  {
    permission: null,
    schema: z.object({ full_name: text(200).optional(), phone: optionalPhone }),
  },
  async ({ input: { full_name, phone }, session, supabase }) => {
    // Only staff get these fields. The office keeps the details of students and parents.
    if (full_name) {
      unwrapChanged(
        await supabase
          .from("profiles")
          .update({ full_name, phone })
          .eq("id", session.userId)
          .select("id"),
      );
    }
    unwrap(await supabase.rpc("finish_onboarding"));
    revalidatePath("/", "layout");
    redirect("/dashboard");
  },
);
