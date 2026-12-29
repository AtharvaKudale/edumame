"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { CERTIFICATE_KINDS } from "@/features/services/values";
import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { date, id, optionalText, text } from "@/lib/validations/fields";

const cardCount = (count: number) => (count === 1 ? "1 card issued" : `${count} cards issued`);

export const issueBatchCards = defineAction(
  {
    permission: "student_cards.manage",
    schema: z.object({ batch_id: id, valid_until: date }),
  },
  async ({ input, session, supabase }) => {
    const enrollments = unwrap(
      await supabase
        .from("enrollments")
        .select("student_id")
        .eq("batch_id", input.batch_id)
        .eq("status", "active"),
    );
    if (enrollments.length === 0) throw new ActionError("This batch has no active students");
    return cardCount(
      unwrap(
        await supabase.rpc("issue_student_cards", {
          p_institute_id: session.instituteId,
          p_student_ids: enrollments.map(({ student_id }) => student_id),
          p_valid_until: input.valid_until,
        }),
      ),
    );
  },
);

export const issueCard = defineAction(
  {
    permission: "student_cards.manage",
    schema: z.object({ student_id: id, valid_until: date }),
  },
  async ({ input, session, supabase }) => {
    const count = unwrap(
      await supabase.rpc("issue_student_cards", {
        p_institute_id: session.instituteId,
        p_student_ids: [input.student_id],
        p_valid_until: input.valid_until,
      }),
    );
    if (count === 0) throw new ActionError("The student is not active or has a card already");
    return cardCount(count);
  },
);

export const revokeCard = defineAction(
  { permission: "student_cards.manage", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("revoke_student_card", { p_card_id: input.id, p_reason: input.reason }),
    );
    return "Card blocked";
  },
);

export const issueCertificate = defineAction(
  {
    permission: "certificates.manage",
    schema: z.object({
      student_id: id,
      kind: z.enum(CERTIFICATE_KINDS),
      title: text(),
      body: text(3000),
    }),
  },
  async ({ input, supabase }) => {
    const certificateId = unwrap(
      await supabase.rpc("issue_certificate", {
        p_student_id: input.student_id,
        p_kind: input.kind,
        p_title: input.title,
        p_body: input.body,
      }),
    );
    redirect(`/print/certificate/${certificateId}` as Route);
  },
);

export const revokeCertificate = defineAction(
  { permission: "certificates.manage", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("revoke_certificate", {
        p_certificate_id: input.id,
        p_reason: input.reason,
      }),
    );
    return "Certificate revoked";
  },
);

export const requestLeave = defineAction(
  {
    // Families and administrators may apply. The database decides for which student.
    permission: "leave.read",
    schema: z
      .object({ student_id: id, starts_on: date, ends_on: date, reason: text(500) })
      .refine((value) => value.ends_on >= value.starts_on, {
        path: ["ends_on"],
        message: "The end must not be before the start",
      }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("request_leave", {
        p_student_id: input.student_id,
        p_starts_on: input.starts_on,
        p_ends_on: input.ends_on,
        p_reason: input.reason,
      }),
    );
    return "Application sent";
  },
);

export const decideLeave = defineAction(
  {
    permission: "leave.decide",
    schema: z.object({
      id,
      decision: z.enum(["approved", "rejected"]),
      note: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("decide_leave", {
        p_leave_id: input.id,
        p_decision: input.decision,
        p_note: input.note ?? undefined,
      }),
    );
    return input.decision === "approved" ? "Leave approved" : "Leave rejected";
  },
);

export const cancelLeave = defineAction(
  { permission: "leave.read", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("cancel_leave", { p_leave_id: input.id }));
    return "Application cancelled";
  },
);
