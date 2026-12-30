import { NextResponse } from "next/server";

import { enterClass, Refusal } from "@/features/live-classes/control";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Gives a pass to the classroom on the website. The app uses /api/live-classes. */
export async function POST(_request: Request, context: RouteContext<"/live-classes/[id]/token">) {
  const { id } = await context.params;
  if (!isUuid(id)) return answer({ error: "Not found" }, 404);
  try {
    return answer(await enterClass(await createClient(), id));
  } catch (error) {
    if (error instanceof Refusal) return answer({ error: error.message }, error.status);
    throw error;
  }
}
