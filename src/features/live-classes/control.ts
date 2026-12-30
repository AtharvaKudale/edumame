import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  allowSpeaking,
  closeRoom,
  getVideoServer,
  sendOut,
  signPass,
} from "@/features/live-classes/video-server";
import { ActionError, unwrap } from "@/lib/errors";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;
export const STUDENT_CONTROLS = ["speak", "listen", "remove", "readmit"] as const;

/** Refuses with a status, so that the website and the app show the same text. */
export class Refusal extends ActionError {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const needServer = () => {
  const server = getVideoServer();
  if (!server) throw new Refusal("The video server is not set up yet", 503);
  return server;
};

/** Gives a pass to the classroom. The database decides who may enter, and when. */
export async function enterClass(supabase: Client, id: string) {
  const server = needServer();
  const { data, error } = await supabase.rpc("enter_live_class", { p_id: id });
  const person = data?.[0];
  if (error || !person) {
    const isKnown = error?.message === "window_closed" || error?.message === "not_permitted";
    if (isKnown) throw new Refusal(error.details || "You cannot join now", 403);
    throw new Refusal("Not found", 404);
  }
  const token = await signPass(server, id, {
    identity: person.identity,
    name: person.display_name,
    isHost: person.is_host,
  });
  return { url: server.url, token, isHost: person.is_host };
}

/** What the teacher does with a student during the class. */
export async function controlInClass(
  supabase: Client,
  id: string,
  student: string,
  what: (typeof STUDENT_CONTROLS)[number],
) {
  const server = needServer();
  if (!unwrap(await supabase.rpc("runs_live_class", { p_id: id }))) {
    throw new Refusal("You do not run this class", 403);
  }
  if (what === "speak" || what === "listen") {
    await allowSpeaking(server, id, student, what === "speak");
    unwrap(await supabase.rpc("lower_live_hand", { p_id: id, p_enrollment_id: student }));
    return what === "speak" ? "The student can speak now" : "The student only listens now";
  }
  unwrap(
    await supabase.rpc("set_live_class_removed", {
      p_id: id,
      p_enrollment_id: student,
      p_is_removed: what === "remove",
    }),
  );
  if (what === "readmit") return "The student can join again";
  await sendOut(server, id, student);
  return "The student was removed";
}

export async function finishClass(supabase: Client, id: string) {
  unwrap(await supabase.rpc("finish_live_class", { p_id: id }));
  const server = getVideoServer();
  if (server) await closeRoom(server, id);
  return "The class is over";
}
