"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap, unwrapChanged } from "@/lib/errors";
import { zonedToIso } from "@/lib/format";
import { amount, checkbox, id, localDateTime, optionalText, text } from "@/lib/validations/fields";

export const saveAssignment = defineAction(
  {
    permission: "assignments.manage",
    schema: z.object({
      id: id.optional(),
      // "batch id|subject id", chosen only when the assignment is created.
      class: z.string().optional(),
      title: text(),
      instructions: optionalText(20_000),
      due_at: localDateTime,
      max_marks: amount,
      allow_late: checkbox,
      is_published: checkbox,
    }),
  },
  async ({ input, session, supabase }) => {
    const values = {
      title: input.title,
      instructions: input.instructions,
      due_at: zonedToIso(input.due_at, session.timeZone),
      max_marks: input.max_marks,
      allow_late: input.allow_late,
      published_at: input.is_published ? new Date().toISOString() : null,
    };
    if (input.id) {
      unwrapChanged(
        await supabase.from("assignments").update(values).eq("id", input.id).select("id"),
      );
      return "Assignment saved";
    }
    const pair = z.tuple([id, id]).safeParse(input.class?.split("|"));
    if (!pair.success) throw new ActionError("Choose a batch and subject");
    const created = unwrapChanged(
      await supabase
        .from("assignments")
        // A trigger fills course_id from the batch.
        .insert({
          ...values,
          institute_id: session.instituteId,
          batch_id: pair.data[0],
          subject_id: pair.data[1],
        } as never)
        .select("id"),
    );
    redirect(`/assignments/${created.id}` as Route);
  },
);

export const addAttachment = defineAction(
  {
    permission: "assignments.manage",
    schema: z.object({
      assignment_id: id,
      file_path: z.string({ error: "Choose a file" }).max(300),
      file_name: text(200),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("assignment_attachments")
        .insert({
          institute_id: session.instituteId,
          assignment_id: input.assignment_id,
          title: input.file_name,
          storage_path: input.file_path,
        })
        .select("id"),
    );
    return "File attached";
  },
);

export const removeAttachment = defineAction(
  { permission: "assignments.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("assignment_attachments").delete().eq("id", input.id).select("id"),
    );
    return "File removed";
  },
);

export const submitAssignment = defineAction(
  {
    permission: "submissions.create",
    schema: z.object({
      assignment_id: id,
      body: optionalText(20_000),
      file_path: z.string().max(300).optional(),
      file_name: z.string().max(200).optional(),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("submit_assignment", {
        p_assignment_id: input.assignment_id,
        p_body: input.body!,
        p_storage_path: (input.file_path ?? null)!,
        p_file_name: (input.file_name ?? null)!,
      }),
    );
    return "Your work was handed in";
  },
);

export const returnSubmission = defineAction(
  {
    permission: "submissions.evaluate",
    schema: z.object({ submission_id: id, comment: text(5000) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("return_submission", {
        p_submission_id: input.submission_id,
        p_comment: input.comment,
      }),
    );
    return "Work returned to the student";
  },
);

export const evaluateSubmission = defineAction(
  {
    permission: "submissions.evaluate",
    schema: z.object({
      submission_id: id,
      marks: amount,
      feedback: optionalText(5000),
      is_published: checkbox,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("evaluate_submission", {
        p_submission_id: input.submission_id,
        p_marks: input.marks,
        p_feedback: input.feedback!,
        p_publish: input.is_published,
      }),
    );
    return "Marks saved";
  },
);
