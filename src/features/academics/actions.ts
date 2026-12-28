"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import {
  checkbox,
  date,
  id,
  integer,
  optionalDate,
  optionalId,
  optionalText,
  text,
} from "@/lib/validations/fields";

const recordId = id.optional();

export const saveYear = defineAction(
  {
    permission: "academics.manage",
    schema: z
      .object({ id: recordId, name: text(60), starts_on: date, ends_on: date })
      .refine((v) => v.ends_on > v.starts_on, {
        path: ["ends_on"],
        message: "The end must be after the start",
      }),
  },
  async ({ input: { id, ...values }, session, supabase }) => {
    if (id) {
      unwrapChanged(await supabase.from("academic_years").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("academic_years")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Academic year saved";
  },
);

export const setCurrentYear = defineAction(
  { permission: "academics.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("set_current_year", { p_year_id: input.id }));
    return "Current year changed";
  },
);

export const saveTerm = defineAction(
  {
    permission: "academics.manage",
    schema: z.object({
      id: recordId,
      academic_year_id: id,
      name: text(60),
      starts_on: date,
      ends_on: date,
    }),
  },
  async ({ input: { id, ...values }, session, supabase }) => {
    if (id) {
      unwrapChanged(await supabase.from("academic_terms").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("academic_terms")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Term saved";
  },
);

export const saveCourse = defineAction(
  {
    permission: "academics.manage",
    schema: z.object({
      id: recordId,
      code: text(30),
      name: text(),
      description: optionalText(1000),
      department_id: optionalId,
      is_archived: checkbox,
    }),
  },
  async ({ input: { id, is_archived, ...rest }, session, supabase }) => {
    const values = { ...rest, archived_at: is_archived ? new Date().toISOString() : null };
    if (id) {
      unwrapChanged(await supabase.from("courses").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("courses")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Course saved";
  },
);

export const saveCourseSubjects = defineAction(
  {
    permission: "academics.manage",
    schema: z.object({ course_id: id, subject_ids: z.array(id).default([]) }),
  },
  async ({ input, session, supabase }) => {
    const current = unwrap(
      await supabase.from("course_subjects").select("subject_id").eq("course_id", input.course_id),
    ).map(({ subject_id }) => subject_id);
    const removed = current.filter((subject) => !input.subject_ids.includes(subject));
    const added = input.subject_ids.filter((subject) => !current.includes(subject));
    if (removed.length > 0) {
      unwrap(
        await supabase
          .from("course_subjects")
          .delete()
          .eq("course_id", input.course_id)
          .in("subject_id", removed)
          .select("subject_id"),
      );
    }
    if (added.length > 0) {
      unwrap(
        await supabase
          .from("course_subjects")
          .insert(
            added.map((subject_id) => ({
              institute_id: session.instituteId,
              course_id: input.course_id,
              subject_id,
            })),
          )
          .select("subject_id"),
      );
    }
    return "Subjects saved";
  },
);

export const saveSubject = defineAction(
  {
    permission: "academics.manage",
    schema: z.object({ id: recordId, code: text(30), name: text(), is_archived: checkbox }),
  },
  async ({ input: { id, is_archived, ...rest }, session, supabase }) => {
    const values = { ...rest, archived_at: is_archived ? new Date().toISOString() : null };
    if (id) {
      unwrapChanged(await supabase.from("subjects").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("subjects")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Subject saved";
  },
);

export const createBatch = defineAction(
  {
    permission: "batches.manage",
    schema: z.object({
      course_id: id,
      academic_year_id: id,
      branch_id: optionalId,
      name: text(80),
      capacity: integer(1, 1000),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("batches")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return "Batch created";
  },
);

export const updateBatch = defineAction(
  {
    permission: "batches.manage",
    schema: z.object({
      id,
      branch_id: optionalId,
      name: text(80),
      capacity: integer(1, 1000),
      status: z.enum(["active", "completed", "archived"]),
    }),
  },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("batches").update(values).eq("id", id).select("id"));
    return "Batch saved";
  },
);

export const allocateTeacher = defineAction(
  {
    permission: "teacher_assignments.manage",
    schema: z.object({
      batch_id: id,
      subject_id: id,
      staff_id: id,
      starts_on: date,
      ends_on: optionalDate,
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("teacher_assignments")
        // A trigger fills course_id from the batch.
        .insert({ ...input, institute_id: session.instituteId } as never)
        .select("id"),
    );
    return "Teacher allocated";
  },
);

export const endAllocation = defineAction(
  { permission: "teacher_assignments.manage", schema: z.object({ id, ends_on: date }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase
        .from("teacher_assignments")
        .update({ ends_on: input.ends_on })
        .eq("id", input.id)
        .select("id"),
    );
    return "End date saved";
  },
);
