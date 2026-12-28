import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

/** Sends the person to the meeting. The database decides who gets the link, and when. */
export async function GET(request: NextRequest, context: RouteContext<"/live-classes/[id]/join">) {
  const { id } = await context.params;
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_live_class", { p_id: id });
  if (error && error.message !== "window_closed") {
    return new NextResponse("Not found", { status: 404 });
  }
  const response = NextResponse.redirect(
    data ?? new URL(`/live-classes/${id}?closed=1`, request.url),
  );
  response.headers.set("Cache-Control", "private, no-store");
  // The meeting service does not need to know the page that people came from.
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
