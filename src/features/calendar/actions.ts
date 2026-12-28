"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import { checkbox, date, id, optionalText, text } from "@/lib/validations/fields";

export const saveEvent = defineAction(
  {
    permission: "calendar.manage",
    schema: z
      .object({
        id: id.optional(),
        title: text(),
        kind: z.enum(["holiday", "exam", "event"]),
        audience: z.enum(["everyone", "staff"]),
        starts_on: date,
        ends_on: date,
        description: optionalText(2000),
        is_published: checkbox,
      })
      .refine((value) => value.ends_on >= value.starts_on, {
        path: ["ends_on"],
        message: "The end cannot be before the start",
      }),
  },
  async ({ input: { id, is_published, ...rest }, session, supabase }) => {
    const values = { ...rest, published_at: is_published ? new Date().toISOString() : null };
    if (id) {
      unwrapChanged(
        await supabase.from("academic_events").update(values).eq("id", id).select("id"),
      );
    } else {
      unwrap(
        await supabase
          .from("academic_events")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Event saved";
  },
);
