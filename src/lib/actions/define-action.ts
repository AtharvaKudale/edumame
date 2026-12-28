import "server-only";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";

import type { ActionState, FormAction } from "@/lib/actions/state";
import { requireSession, type Session } from "@/lib/auth/session";
import { ActionError } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;
type Context<Input> = { input: Input; session: Session; supabase: Client };

/**
 * Reads a form. A name that ends in "[]" collects every value into an array.
 * Empty strings become undefined, so optional fields work as expected.
 */
export function readForm(formData: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const name of new Set(formData.keys())) {
    if (name.startsWith("$ACTION")) continue;
    if (name.endsWith("[]")) {
      result[name.slice(0, -2)] = formData.getAll(name).filter((value) => value !== "");
      continue;
    }
    const value = formData.get(name);
    const isEmpty = value === "" || (value instanceof File && value.size === 0);
    result[name] = isEmpty ? undefined : value;
  }
  return result;
}

export function toFieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[issue.path.join(".")] ??= issue.message;
  return errors;
}

/** Runs a handler and turns every failure into a message that is safe to show. */
export async function runSafely(handler: () => Promise<string>): Promise<ActionState> {
  try {
    return { status: "success", message: await handler() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ActionError) return { status: "error", message: error.message };
    console.error(error);
    return { status: "error", message: "Something went wrong. Try again." };
  }
}

/**
 * Wraps a Server Action for signed-in users: checks the permission, parses the
 * form, runs the handler as the user and refreshes the portal. The handler
 * returns the success message. RLS still makes the binding decision.
 */
export function defineAction<Schema extends z.ZodType>(
  options: { schema: Schema; permission: Permission | null },
  handler: (context: Context<z.output<Schema>>) => Promise<string>,
): FormAction {
  return async (_state, formData) => {
    const session = await requireSession();
    if (options.permission && !can(session.roles, options.permission)) {
      return { status: "error", message: "You do not have permission to do this." };
    }
    const parsed = options.schema.safeParse(readForm(formData));
    if (!parsed.success) {
      return {
        status: "error",
        message: "Check the highlighted fields.",
        fieldErrors: toFieldErrors(parsed.error),
      };
    }
    return runSafely(async () => {
      const supabase = await createClient();
      const message = await handler({ input: parsed.data, session, supabase });
      revalidatePath("/", "layout");
      return message;
    });
  };
}
