"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrapChanged } from "@/lib/errors";
import { date, id, optionalId, text } from "@/lib/validations/fields";

const task = {
  title: text(),
  subject_id: optionalId,
  planned_on: date,
  minutes: z
    .string()
    .regex(/^\d{1,3}$/, "Enter whole minutes")
    .optional()
    .transform((value) => (value ? Number(value) : null))
    .refine((value) => value === null || (value >= 5 && value <= 720), "Enter 5 to 720 minutes"),
};

export const addTask = defineAction(
  { permission: "planner.write", schema: z.object(task) },
  async ({ input, session, supabase }) => {
    const { data: student } = await supabase
      .from("students")
      .select("id")
      .eq("user_id", session.userId)
      .maybeSingle();
    if (!student) throw new ActionError("Your account is not linked to a student");
    unwrapChanged(
      await supabase
        .from("study_tasks")
        .insert({ ...input, student_id: student.id, institute_id: session.instituteId })
        .select("id"),
    );
    return "Added to the plan";
  },
);

export const updateTask = defineAction(
  { permission: "planner.write", schema: z.object({ id, ...task }) },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("study_tasks").update(values).eq("id", id).select("id"));
    return "Plan saved";
  },
);

export const setTaskDone = defineAction(
  { permission: "planner.write", schema: z.object({ id, done: z.enum(["yes", "no"]) }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase
        .from("study_tasks")
        .update({ done_at: input.done === "yes" ? new Date().toISOString() : null })
        .eq("id", input.id)
        .select("id"),
    );
    return input.done === "yes" ? "Well done" : "Open again";
  },
);

export const removeTask = defineAction(
  { permission: "planner.write", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("study_tasks").delete().eq("id", input.id).select("id"));
    return "Removed from the plan";
  },
);
