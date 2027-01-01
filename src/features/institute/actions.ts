"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrapChanged } from "@/lib/errors";
import {
  checkbox,
  dayList,
  integer,
  optionalEmail,
  optionalPhone,
  optionalText,
  text,
} from "@/lib/validations/fields";

export const saveInstitute = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({
      name: text(200),
      email: optionalEmail,
      phone: optionalPhone,
      address: optionalText(500),
      website: z
        .url({ protocol: /^https$/, error: "Enter an address that starts with https://" })
        .optional()
        .transform((value) => value ?? null),
      time_zone: text(60),
      currency: z.string().regex(/^[A-Z]{3}$/, "Use a three-letter code such as INR"),
      attendance_edit_hours: integer(0, 720),
    }),
  },
  async ({ input: { name, ...settings }, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update(settings)
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    unwrapChanged(
      await supabase.from("institutes").update({ name }).eq("id", session.instituteId).select("id"),
    );
    return "Settings saved";
  },
);

export const saveLeaderboard = defineAction(
  { permission: "institute.manage", schema: z.object({ show_leaderboard: checkbox }) },
  async ({ input, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update(input)
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    return "Setting saved";
  },
);

export const saveJoinSetting = defineAction(
  { permission: "institute.manage", schema: z.object({ accepts_join_requests: checkbox }) },
  async ({ input, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update(input)
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    return input.accepts_join_requests ? "The join page is open" : "The join page is closed";
  },
);

export const saveFeeReminders = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({
      fee_reminder_days_before: dayList(0, 60),
      fee_reminder_days_after: dayList(1, 90),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update(input)
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    return "Reminder days saved";
  },
);

export const uploadLogo = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({ logo_path: text(300) }),
  },
  async ({ input, session, supabase }) => {
    if (!input.logo_path.startsWith(`${session.instituteId}/logo/`)) {
      throw new ActionError("Choose an image");
    }
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update({ logo_path: input.logo_path })
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    return "Logo updated";
  },
);
