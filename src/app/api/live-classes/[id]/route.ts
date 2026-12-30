import { NextResponse } from "next/server";
import { z } from "zod";

import {
  controlInClass,
  enterClass,
  finishClass,
  Refusal,
  STUDENT_CONTROLS,
} from "@/features/live-classes/control";
import { ActionError } from "@/lib/errors";
import { isUuid } from "@/lib/list-params";
import { clientFromToken } from "@/lib/supabase/request";

const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const schema = z.union([
  z.object({ what: z.enum(["enter", "end"]) }),
  z.object({ what: z.enum(STUDENT_CONTROLS), student: z.uuid() }),
]);

/**
 * The live classroom for the Android app. It has no cookies, so it sends the access token of the
 * signed-in person. Cookies are ignored here, which keeps other websites from using this address.
 */
export async function POST(request: Request, context: RouteContext<"/api/live-classes/[id]">) {
  const { id } = await context.params;
  const supabase = await clientFromToken(request);
  if (!supabase) return answer({ error: "Sign in again" }, 401);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!isUuid(id) || !input.success) return answer({ error: "Not found" }, 404);
  try {
    const { data } = input;
    if ("student" in data) {
      return answer({ message: await controlInClass(supabase, id, data.student, data.what) });
    }
    if (data.what === "enter") return answer(await enterClass(supabase, id));
    return answer({ message: await finishClass(supabase, id) });
  } catch (error) {
    if (error instanceof Refusal) return answer({ error: error.message }, error.status);
    if (error instanceof ActionError) return answer({ error: error.message }, 403);
    console.error(error);
    return answer({ error: "Something went wrong. Try again." }, 500);
  }
}
