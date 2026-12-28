import "server-only";

import { FunctionsHttpError } from "@supabase/supabase-js";
import { z } from "zod";

import { ActionError, describeDatabaseError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

type Invitation = {
  institute_id: string;
  kind: "member" | "student" | "guardian";
  target_id?: string;
  email?: string;
  full_name?: string;
  role_keys?: string[];
};

const failureSchema = z.object({ code: z.string(), detail: z.string().nullish() });

export async function sendInvitation(invitation: Invitation): Promise<string> {
  const supabase = await createClient();
  // The function gateway needs the user's token, which lives in a cookie here.
  const { data: auth } = await supabase.auth.getSession();
  const { data, error } = await supabase.functions.invoke("invite-user", {
    body: invitation,
    headers: { Authorization: `Bearer ${auth.session?.access_token}` },
  });
  if (error instanceof FunctionsHttpError) {
    const body = failureSchema.safeParse(await error.context.json().catch(() => null));
    if (body.success) {
      const { code, detail } = body.data;
      throw new ActionError(describeDatabaseError({ message: code, details: detail }));
    }
  }
  if (error) {
    console.error("Invitation", error.name);
    throw new ActionError("The invitation service is not available. Try again later.");
  }
  return data.invited
    ? "Invitation sent"
    : "Access given. This person already has an account and can sign in with it.";
}
