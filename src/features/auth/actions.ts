"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { readForm, runSafely, toFieldErrors } from "@/lib/actions/define-action";
import type { ActionState } from "@/lib/actions/state";
import { safeRedirectPath } from "@/lib/auth/routes";
import { getSignedInUser } from "@/lib/auth/session";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { ActionError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { email, password } from "@/lib/validations/fields";

const NOT_CONFIGURED = "Sign-in is not set up on this server yet.";
const RATE_LIMITED = "Too many attempts. Wait a minute and try again.";

function parse<Schema extends z.ZodType>(schema: Schema, formData: FormData) {
  const result = schema.safeParse(readForm(formData));
  return result.success
    ? { data: result.data }
    : { state: { status: "error", fieldErrors: toFieldErrors(result.error) } as ActionState };
}

const signInSchema = z.object({
  email,
  password: z.string({ error: "Enter your password" }).max(200),
  next: z.string().optional(),
});

export async function signIn(_state: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parse(signInSchema, formData);
  if (state) return state;
  return runSafely(async () => {
    if (!isSupabaseConfigured()) throw new ActionError(NOT_CONFIGURED);
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: data.email,
      password: data.password,
    });
    if (error?.status === 429) throw new ActionError(RATE_LIMITED);
    // The same text for a wrong password and an unknown address, so that the
    // form does not reveal who has an account.
    if (error) throw new ActionError("The email address or password is wrong.");
    redirect(safeRedirectPath(data.next, "/dashboard") as "/dashboard");
  });
}

export async function requestPasswordReset(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { data, state } = parse(z.object({ email }), formData);
  if (state) return state;
  return runSafely(async () => {
    if (!isSupabaseConfigured()) throw new ActionError(NOT_CONFIGURED);
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(data.email, {
      redirectTo: getPublicEnv().NEXT_PUBLIC_SITE_URL,
    });
    if (error) console.error("Password reset", error.code);
    return "If this address has an account, an email with a link is on its way.";
  });
}

const confirmSchema = z.object({
  token_hash: z.string().min(10).max(200),
  type: z.enum(["invite", "recovery"]),
});

/** Runs on a button press, because mail scanners open links and would use them up. */
export async function confirmEmailLink(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { data } = parse(confirmSchema, formData);
  return runSafely(async () => {
    if (!data) throw new ActionError("This link is not complete. Ask for a new one.");
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp(data);
    if (error)
      throw new ActionError("This link has expired or was already used. Ask for a new one.");
    redirect("/set-password");
  });
}

const setPasswordSchema = z
  .object({ password, confirmation: z.string({ error: "Repeat the password" }) })
  .refine((value) => value.password === value.confirmation, {
    path: ["confirmation"],
    message: "The passwords differ",
  });

export async function setPassword(_state: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parse(setPasswordSchema, formData);
  if (state) return state;
  return runSafely(async () => {
    if (!(await getSignedInUser())) redirect("/login");
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password: data.password });
    if (error?.code === "same_password") {
      throw new ActionError("Choose a password you have not used here before.");
    }
    if (error?.code === "weak_password") throw new ActionError("Choose a stronger password.");
    if (error) throw new ActionError("The password was not saved. Ask for a new link.");
    // A stolen session must not outlive a password change.
    await supabase.auth.signOut({ scope: "others" });
    redirect("/dashboard");
  });
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
