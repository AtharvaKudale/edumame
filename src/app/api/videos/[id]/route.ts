import { NextResponse } from "next/server";

import { getVideoHost, signPlaylist, stateOf } from "@/features/videos/host";
import { isUuid } from "@/lib/list-params";
import { clientFromRequest } from "@/lib/supabase/request";

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Gives a link to a video that expires. The database decides who may watch. */
export async function GET(request: Request, context: RouteContext<"/api/videos/[id]">) {
  const { id } = await context.params;
  const supabase = await clientFromRequest(request);
  if (!supabase) return answer({ error: "Sign in again" }, 401);
  if (!isUuid(id)) return answer({ error: "Not found" }, 404);
  const { data: video } = await supabase
    .from("hosted_videos")
    .select("host_id, duration_seconds, trim_start, trim_end")
    .eq("id", id)
    .not("uploaded_at", "is", null)
    .maybeSingle();
  if (!video) return answer({ error: "Not found" }, 404);
  const host = getVideoHost();
  if (!host) return answer({ error: "The video host is not set up yet" }, 503);
  const state = await stateOf(host, video.host_id).catch(() => undefined);
  if (!state) return answer({ error: "The video host does not answer" }, 502);
  return answer({
    state,
    ...(state === "ready" && signPlaylist(host, video.host_id)),
    duration: video.duration_seconds,
    trimStart: video.trim_start,
    trimEnd: video.trim_end,
  });
}
