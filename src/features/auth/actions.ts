"use server";

import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction, readForm, runSafely, toFieldErrors } from "@/lib/actions/define-action";
import type { ActionState } from "@/lib/actions/state";
import { safeRedirectPath } from "@/lib/auth/routes";
import { getSignedInUser } from "@/lib/auth/session";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { ActionError, unwrapChanged } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { email, optionalPhone, password, text } from "@/lib/validations/fields";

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

const newPassword = { password, confirmation: z.string({ error: "Repeat the password" }) };
const isRepeated = (value: { password: string; confirmation: string }) =>
  value.password === value.confirmation;
const REPEAT_ERROR = { path: ["confirmation"], message: "The passwords differ" };
const setPasswordSchema = z.object(newPassword).refine(isRepeated, REPEAT_ERROR);

async function savePassword(value: string, otherwise: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: value });
  if (error?.code === "same_password") {
    throw new ActionError("Choose a password you have not used here before.");
  }
  if (error?.code === "weak_password") throw new ActionError("Choose a stronger password.");
  if (error) throw new ActionError(otherwise);
  // A stolen session must not outlive a password change.
  await supabase.auth.signOut({ scope: "others" });
}

export async function setPassword(_state: ActionState, formData: FormData): Promise<ActionState> {
  const { data, state } = parse(setPasswordSchema, formData);
  if (state) return state;
  return runSafely(async () => {
    const user = await getSignedInUser();
    if (!user) redirect("/login");
    await savePassword(data.password, "The password was not saved. Ask for a new link.");
    // After an invitation. Someone who only forgot the password goes on to work.
    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", user.sub)
      .maybeSingle();
    redirect(profile && !profile.onboarded_at ? "/welcome" : "/dashboard");
  });
}

/** Asks for the current password, so that an unattended screen is not enough to take over an account. */
export const changePassword = defineAction(
  {
    permission: null,
    schema: z
      .object({
        current: z.string({ error: "Enter your current password" }).max(200),
        ...newPassword,
      })
      .refine(isRepeated, REPEAT_ERROR),
  },
  async ({ input, session }) => {
    const env = getPublicEnv();
    // A separate client, so that this check does not replace the session of the browser.
    const checker = createStatelessClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { error } = await checker.auth.signInWithPassword({
      email: session.email ?? "",
      password: input.current,
    });
    if (error?.status === 429) throw new ActionError(RATE_LIMITED);
    if (error) throw new ActionError("The current password is wrong.");
    await savePassword(input.password, "The password was not saved. Try again.");
    return "Password changed. Your other devices are signed out.";
  },
);

export const saveProfile = defineAction(
  { permission: null, schema: z.object({ full_name: text(200), phone: optionalPhone }) },
  async ({ input, session, supabase }) => {
    unwrapChanged(
      await supabase.from("profiles").update(input).eq("id", session.userId).select("id"),
    );
    return "Details saved";
  },
);

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
