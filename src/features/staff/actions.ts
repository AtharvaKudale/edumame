"use server";

import { z } from "zod";

import { STAFF_ATTENDANCE, STAFF_LEAVE_KINDS } from "@/features/staff/values";
import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { date, id, optionalText, text } from "@/lib/validations/fields";

const statusSchema = z.enum(STAFF_ATTENDANCE);

/** Statuses arrive as "status:<staff id>" and remarks as "remarks:<staff id>". */
export const saveStaffAttendance = defineAction(
  { permission: "staff_attendance.manage", schema: z.looseObject({ held_on: date }) },
  async ({ input, session, supabase }) => {
    const records = Object.entries(input).flatMap(([name, value]) => {
      if (!name.startsWith("status:") || !value) return [];
      const staffId = name.slice("status:".length);
      const status = statusSchema.safeParse(value);
      if (!status.success) throw new ActionError("Choose a status from the list");
      const remarks = input[`remarks:${staffId}`];
      return [
        {
          staff_id: staffId,
          status: status.data,
          remarks: typeof remarks === "string" ? remarks.slice(0, 300) : null,
        },
      ];
    });
    if (records.length === 0) throw new ActionError("Choose a status for at least one person");
    unwrap(
      await supabase.rpc("save_staff_attendance", {
        p_institute_id: session.instituteId,
        p_held_on: input.held_on,
        p_records: records,
      }),
    );
    return "Attendance saved";
  },
);

export const requestStaffLeave = defineAction(
  {
    permission: "staff_leave.request",
    schema: z
      .object({
        kind: z.enum(STAFF_LEAVE_KINDS, { error: "Choose an option" }),
        starts_on: date,
        ends_on: date,
        reason: text(500),
      })
      .refine((value) => value.ends_on >= value.starts_on, {
        path: ["ends_on"],
        message: "The end must not be before the start",
      }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase.rpc("request_staff_leave", {
        p_institute_id: session.instituteId,
        p_kind: input.kind,
        p_starts_on: input.starts_on,
        p_ends_on: input.ends_on,
        p_reason: input.reason,
      }),
    );
    return "Application sent";
  },
);

export const decideStaffLeave = defineAction(
  {
    permission: "staff_leave.decide",
    schema: z.object({
      id,
      decision: z.enum(["approved", "rejected"]),
      note: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("decide_staff_leave", {
        p_leave_id: input.id,
        p_decision: input.decision,
        p_note: input.note ?? undefined,
      }),
    );
    return input.decision === "approved" ? "Leave approved" : "Leave rejected";
  },
);

export const cancelStaffLeave = defineAction(
  { permission: "staff_leave.request", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("cancel_staff_leave", { p_leave_id: input.id }));
    return "Application cancelled";
  },
);
