"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  allowSpeaking,
  closeRoom,
  getVideoServer,
  sendOut,
} from "@/features/live-classes/video-server";
import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { zonedToIso } from "@/lib/format";
import { id, integer, localDateTime, text } from "@/lib/validations/fields";

const url = z.url({ protocol: /^https$/, error: "Enter an address that starts with https://" });
const times = { starts_at: localDateTime, minutes: integer(5, 480) };

/** The start and end of a class that begins at a local time and lasts some minutes. */
function window(input: { starts_at: string; minutes: number }, timeZone: string) {
  const starts = zonedToIso(input.starts_at, timeZone);
  const ends = new Date(Date.parse(starts) + input.minutes * 60_000).toISOString();
  return { p_starts_at: starts, p_ends_at: ends };
}

export const scheduleLiveClass = defineAction(
  {
    permission: "live_classes.manage",
    schema: z.object({ class: z.string().optional(), title: text(), ...times }),
  },
  async ({ input, session, supabase }) => {
    const pair = z.tuple([id, id]).safeParse(input.class?.split("|"));
    if (!pair.success) throw new ActionError("Choose a batch and subject");
    const created = unwrap(
      await supabase.rpc("schedule_live_class", {
        p_batch_id: pair.data[0],
        p_subject_id: pair.data[1],
        p_title: input.title,
        ...window(input, session.timeZone),
      }),
    );
    redirect(`/live-classes/${created}` as Route);
  },
);

export const changeLiveClass = defineAction(
  {
    permission: "live_classes.manage",
    schema: z.object({ id, title: text(), ...times }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase.rpc("change_live_class", {
        p_id: input.id,
        p_title: input.title,
        ...window(input, session.timeZone),
      }),
    );
    return "Live class saved";
  },
);

export const cancelLiveClass = defineAction(
  { permission: "live_classes.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("cancel_live_class", { p_id: input.id }));
    const server = getVideoServer();
    if (server) await closeRoom(server, input.id);
    return "Live class cancelled";
  },
);

/** What the teacher does with a student during the class. */
export const controlStudent = defineAction(
  {
    permission: "live_classes.manage",
    schema: z.object({ id, student: id, what: z.enum(["speak", "listen", "remove", "readmit"]) }),
  },
  async ({ input, supabase }) => {
    const server = getVideoServer();
    if (!server) throw new ActionError("The video server is not set up yet");
    if (!unwrap(await supabase.rpc("runs_live_class", { p_id: input.id }))) {
      throw new ActionError("You do not run this class");
    }
    if (input.what === "speak" || input.what === "listen") {
      await allowSpeaking(server, input.id, input.student, input.what === "speak");
      unwrap(
        await supabase.rpc("lower_live_hand", {
          p_id: input.id,
          p_enrollment_id: input.student,
        }),
      );
      return input.what === "speak" ? "The student can speak now" : "The student only listens now";
    }
    unwrap(
      await supabase.rpc("set_live_class_removed", {
        p_id: input.id,
        p_enrollment_id: input.student,
        p_is_removed: input.what === "remove",
      }),
    );
    if (input.what === "readmit") return "The student can join again";
    await sendOut(server, input.id, input.student);
    return "The student was removed";
  },
);

export const finishLiveClass = defineAction(
  { permission: "live_classes.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("finish_live_class", { p_id: input.id }));
    const server = getVideoServer();
    if (server) await closeRoom(server, input.id);
    return "The class is over";
  },
);

export const setRecording = defineAction(
  { permission: "live_classes.manage", schema: z.object({ id, url: url.optional() }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_live_class_recording", { p_id: input.id, p_url: input.url ?? "" }),
    );
    return input.url ? "Recording saved" : "Recording removed";
  },
);
