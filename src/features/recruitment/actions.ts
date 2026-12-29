"use server";

import { z } from "zod";

import { APPLICANT_STAGES } from "@/features/recruitment/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import { zonedToIso } from "@/lib/format";
import {
  checkbox,
  id,
  integer,
  localDateTime,
  optionalDate,
  optionalEmail,
  optionalId,
  optionalText,
  phone,
  text,
} from "@/lib/validations/fields";

export const saveOpening = defineAction(
  {
    permission: "recruitment.manage",
    schema: z.object({
      id: id.optional(),
      title: text(),
      positions: integer(1, 100),
      department_id: optionalId,
      branch_id: optionalId,
      closes_on: optionalDate,
      description: optionalText(3000),
      is_closed: checkbox,
    }),
  },
  async ({ input: { id, is_closed, ...rest }, session, supabase }) => {
    const values = { ...rest, status: is_closed ? "closed" : "open" };
    if (id) {
      unwrapChanged(await supabase.from("job_openings").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("job_openings")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Opening saved";
  },
);

export const saveApplicant = defineAction(
  {
    permission: "recruitment.manage",
    schema: z
      .object({
        id: id.optional(),
        opening_id: id,
        full_name: text(),
        phone,
        email: optionalEmail,
        stage: z.enum(APPLICANT_STAGES, { error: "Choose an option" }),
        interview_at: localDateTime.optional(),
        notes: optionalText(3000),
        resume_path: z.string().max(300).optional(),
      })
      .refine((value) => value.stage !== "interview" || value.interview_at, {
        path: ["interview_at"],
        message: "Enter the time of the interview",
      }),
  },
  async ({ input: { id, opening_id, resume_path, interview_at, ...rest }, session, supabase }) => {
    const values = {
      ...rest,
      interview_at: interview_at ? zonedToIso(interview_at, session.timeZone) : null,
      // No new file keeps the old one.
      ...(resume_path ? { resume_path } : {}),
    };
    if (id) {
      unwrapChanged(await supabase.from("job_applicants").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("job_applicants")
          .insert({ ...values, opening_id, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Applicant saved";
  },
);
