"use server";

import { z } from "zod";

import { AFFAIR_KEYS } from "@/features/current-affairs/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrapChanged } from "@/lib/errors";
import { date, id, text } from "@/lib/validations/fields";

export const saveAffair = defineAction(
  {
    permission: "current_affairs.manage",
    schema: z.object({
      id: id.optional(),
      title: text(200),
      body: text(10_000),
      category: z.enum(AFFAIR_KEYS, { error: "Choose an option" }),
      happened_on: date,
      source_url: z
        .url({ protocol: /^https$/, error: "Enter an address that starts with https://" })
        .max(500)
        .optional()
        .transform((value) => value ?? null),
    }),
  },
  async ({ input: { id, ...values }, session, supabase }) => {
    const table = supabase.from("current_affairs");
    unwrapChanged(
      id
        ? await table.update(values).eq("id", id).select("id")
        : await table.insert({ ...values, institute_id: session.instituteId }).select("id"),
    );
    return "Saved";
  },
);

export const removeAffair = defineAction(
  { permission: "current_affairs.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("current_affairs").delete().eq("id", input.id).select("id"));
    return "Removed";
  },
);
