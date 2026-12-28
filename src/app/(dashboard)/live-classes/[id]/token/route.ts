import { NextResponse } from "next/server";

import { getVideoServer, signPass } from "@/features/live-classes/video-server";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Gives a pass to the classroom. The database decides who may enter, and when. */
export async function POST(_request: Request, context: RouteContext<"/live-classes/[id]/token">) {
  const { id } = await context.params;
  if (!isUuid(id)) return answer({ error: "Not found" }, 404);
  const server = getVideoServer();
  if (!server) return answer({ error: "The video server is not set up yet" }, 503);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("enter_live_class", { p_id: id });
  const person = data?.[0];
  if (error || !person) {
    const isKnown = error?.message === "window_closed" || error?.message === "not_permitted";
    return isKnown
      ? answer({ error: error.details || "You cannot join now" }, 403)
      : answer({ error: "Not found" }, 404);
  }
  const token = await signPass(server, id, {
    identity: person.identity,
    name: person.display_name,
    isHost: person.is_host,
  });
  return answer({ url: server.url, token, isHost: person.is_host });
}
