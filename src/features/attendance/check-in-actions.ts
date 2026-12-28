"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { checkbox, id, integer, text } from "@/lib/validations/fields";

/** "18.520430, 73.856743", the form in which map sites copy a place. */
const location = z
  .string({ error: "Enter a location" })
  .trim()
  .regex(/^-?\d{1,2}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/, "Enter it as 18.520430, 73.856743")
  .transform((value) => value.split(",").map(Number) as [number, number])
  .refine(([latitude, longitude]) => Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180, {
    message: "This is not a place on the map",
  });

export const savePlace = defineAction(
  {
    permission: "check_in.manage",
    schema: z.object({
      id: id.optional(),
      name: text(),
      location,
      radius_m: integer(50, 2000),
      is_closed: checkbox,
    }),
  },
  async ({ input, session, supabase }) => {
    const [latitude, longitude] = input.location;
    const values = {
      name: input.name,
      latitude,
      longitude,
      radius_m: input.radius_m,
      archived_at: input.is_closed ? new Date().toISOString() : null,
    };
    if (input.id) {
      unwrapChanged(
        await supabase.from("check_in_places").update(values).eq("id", input.id).select("id"),
      );
    } else {
      unwrap(
        await supabase
          .from("check_in_places")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Place saved";
  },
);

export const checkIn = defineAction(
  {
    permission: "check_in.create",
    schema: z.object({
      latitude: z.coerce.number().min(-90).max(90),
      longitude: z.coerce.number().min(-180).max(180),
      accuracy: z.coerce.number().min(0),
    }),
  },
  async ({ input, session, supabase }) => {
    const time = unwrap(
      await supabase.rpc("check_in", {
        p_latitude: input.latitude,
        p_longitude: input.longitude,
        p_accuracy_m: input.accuracy,
      }),
    );
    return `Checked in, ${formatDateTime(time, session.timeZone)}`;
  },
);
