"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap, unwrapChanged } from "@/lib/errors";
import { date, id, integer, optionalDate, optionalText, time } from "@/lib/validations/fields";

export const createTimetable = defineAction(
  {
    permission: "timetable.manage",
    schema: z.object({ batch_id: id, effective_from: date, effective_to: optionalDate }),
  },
  async ({ input, session, supabase }) => {
    const created = unwrapChanged(
      await supabase
        .from("timetables")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    redirect(`/timetable/${created.id}` as Route);
  },
);

export const copyTimetable = defineAction(
  { permission: "timetable.manage", schema: z.object({ id, effective_from: date }) },
  async ({ input, supabase }) => {
    const copy = unwrap(
      await supabase.rpc("copy_timetable", {
        p_timetable_id: input.id,
        p_effective_from: input.effective_from,
      }),
    );
    redirect(`/timetable/${copy}` as Route);
  },
);

export const addEntry = defineAction(
  {
    permission: "timetable.manage",
    schema: z.object({
      timetable_id: id,
      // "subject id|staff id", because only allocated pairs can be chosen.
      allocation: z.string({ error: "Choose a subject and teacher" }),
      weekday: integer(1, 7),
      starts_at: time,
      ends_at: time,
      room: optionalText(60),
    }),
  },
  async ({ input: { allocation, ...entry }, session, supabase }) => {
    const pair = z.tuple([id, id]).safeParse(allocation.split("|"));
    if (!pair.success) throw new ActionError("Choose a subject and teacher");
    if (entry.ends_at <= entry.starts_at) {
      throw new ActionError("The class must end after it starts");
    }
    const [subject_id, staff_id] = pair.data;
    unwrap(
      await supabase
        .from("timetable_entries")
        .insert({ ...entry, subject_id, staff_id, institute_id: session.instituteId })
        .select("id"),
    );
    return "Class added";
  },
);

export const removeEntry = defineAction(
  { permission: "timetable.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("timetable_entries").delete().eq("id", input.id).select("id"),
    );
    return "Class removed";
  },
);

export const publishTimetable = defineAction(
  { permission: "timetable.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("publish_timetable", { p_timetable_id: input.id }));
    return "Timetable published";
  },
);
