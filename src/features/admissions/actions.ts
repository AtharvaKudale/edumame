"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import {
  checkbox,
  date,
  id,
  optionalDate,
  optionalEmail,
  optionalId,
  optionalPhone,
  optionalText,
  phone,
  text,
} from "@/lib/validations/fields";
import {
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  FOLLOWUP_CHANNELS,
  FOLLOWUP_OUTCOMES,
  GENDERS,
  RELATIONSHIPS,
} from "@/features/admissions/values";

const enquirySchema = z.object({
  id: id.optional(),
  prospect_name: text(),
  phone,
  email: optionalEmail,
  course_id: optionalId,
  source: z.enum(ENQUIRY_SOURCES),
  status: z.enum(ENQUIRY_STATUSES).optional(),
  owner_id: optionalId,
  notes: optionalText(2000),
});

export const saveEnquiry = defineAction(
  { permission: "enquiries.manage", schema: enquirySchema },
  async ({ input: { id, ...values }, session, supabase }) => {
    if (id) {
      unwrapChanged(await supabase.from("enquiries").update(values).eq("id", id).select("id"));
      return "Enquiry saved";
    }
    const created = unwrapChanged(
      await supabase
        .from("enquiries")
        .insert({ ...values, institute_id: session.instituteId })
        .select("id"),
    );
    // The enquiry page warns about earlier enquiries from the same number.
    redirect(`/enquiries/${created.id}` as Route);
  },
);

export const addFollowup = defineAction(
  {
    permission: "enquiries.manage",
    schema: z.object({
      enquiry_id: id,
      channel: z.enum(FOLLOWUP_CHANNELS),
      outcome: z
        .enum(FOLLOWUP_OUTCOMES)
        .optional()
        .transform((value) => value ?? null),
      notes: text(2000),
      next_follow_up_on: optionalDate,
    }),
  },
  async ({ input, session, supabase }) => {
    // This contact settles the reminders that were open before it.
    unwrap(
      await supabase
        .from("enquiry_followups")
        .update({ completed_at: new Date().toISOString() })
        .eq("enquiry_id", input.enquiry_id)
        .is("completed_at", null)
        .select("id"),
    );
    unwrap(
      await supabase
        .from("enquiry_followups")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    unwrap(
      await supabase
        .from("enquiries")
        .update({ status: "contacted" })
        .eq("id", input.enquiry_id)
        .eq("status", "new")
        .select("id"),
    );
    return "Follow-up saved";
  },
);

const applicationSchema = z.object({
  id: id.optional(),
  enquiry_id: optionalId,
  applicant_name: text(),
  date_of_birth: date,
  gender: z
    .enum(GENDERS)
    .optional()
    .transform((value) => value ?? null),
  phone: optionalPhone,
  email: optionalEmail,
  address: optionalText(500),
  guardian_name: text(),
  guardian_phone: phone,
  guardian_email: optionalEmail,
  guardian_relationship: z.enum(RELATIONSHIPS),
  course_id: id,
  academic_year_id: id,
  review_notes: optionalText(2000),
});

export const saveApplication = defineAction(
  { permission: "applications.manage", schema: applicationSchema },
  async ({ input: { id, ...values }, session, supabase }) => {
    if (id) {
      unwrapChanged(
        await supabase.from("admission_applications").update(values).eq("id", id).select("id"),
      );
      return "Application saved";
    }
    const created = unwrapChanged(
      await supabase
        .from("admission_applications")
        .insert({ ...values, institute_id: session.instituteId })
        .select("id"),
    );
    redirect(`/applications/${created.id}` as Route);
  },
);

export const moveApplication = defineAction(
  {
    permission: "applications.manage",
    schema: z.object({ id, status: z.enum(["submitted", "under_review", "withdrawn"]) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("move_application", {
        p_application_id: input.id,
        p_status: input.status,
      }),
    );
    return "Status changed";
  },
);

export const decideApplication = defineAction(
  {
    permission: "applications.approve",
    schema: z.object({
      id,
      decision: z.enum(["approved", "rejected"]),
      reason: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("decide_application", {
        p_application_id: input.id,
        p_decision: input.decision,
        p_reason: input.reason ?? undefined,
      }),
    );
    return input.decision === "approved" ? "Application approved" : "Application rejected";
  },
);

export const convertApplication = defineAction(
  {
    permission: "admissions.convert",
    schema: z.object({ id, batch_id: id, existing_student_id: optionalId, confirm_new: checkbox }),
  },
  async ({ input, supabase }) => {
    const studentId = unwrap(
      await supabase.rpc("convert_application", {
        p_application_id: input.id,
        p_batch_id: input.batch_id,
        p_existing_student_id: input.existing_student_id ?? undefined,
        p_confirm_new: input.confirm_new,
      }),
    );
    redirect(`/students/${studentId}` as Route);
  },
);
