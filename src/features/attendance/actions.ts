"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { date, id, optionalText } from "@/lib/validations/fields";

const statusSchema = z.enum(["present", "absent", "late", "excused"]);

/** Statuses arrive as "status:<enrollment id>" and remarks as "remarks:<enrollment id>". */
export const saveAttendance = defineAction(
  {
    permission: "attendance.record",
    schema: z.looseObject({
      batch_id: id,
      subject_id: id,
      held_on: date,
      entry_id: id.optional(),
      reason: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    const records = Object.entries(input).flatMap(([name, value]) => {
      if (!name.startsWith("status:")) return [];
      const enrollmentId = name.slice("status:".length);
      const remarks = input[`remarks:${enrollmentId}`];
      return [
        {
          enrollment_id: enrollmentId,
          status: statusSchema.parse(value),
          remarks: typeof remarks === "string" ? remarks.slice(0, 300) : null,
        },
      ];
    });
    if (records.length === 0) throw new ActionError("Choose a status for each student");
    unwrap(
      await supabase.rpc("save_attendance", {
        p_batch_id: input.batch_id,
        p_subject_id: input.subject_id,
        p_held_on: input.held_on,
        p_records: records,
        p_entry_id: input.entry_id,
        p_submit: true,
        p_reason: input.reason ?? undefined,
      }),
    );
    redirect(`/attendance?date=${input.held_on}` as Route);
  },
);
