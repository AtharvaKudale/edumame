const MESSAGES: Record<string, string> = {
  not_permitted: "You do not have permission to do this.",
  not_found: "The record does not exist, or you do not have access to it.",
  invalid_state: "This step is not available in the record's current status.",
  duplicate: "This record already exists.",
  invalid_input: "Check the values and try again.",
  window_closed: "The time window for this has closed.",
  limit_exceeded: "This is over the limit.",
  invite_failed: "The invitation email could not be sent. Try again in a minute.",
  "42501": "You do not have permission to do this.",
  "23505": "A record with the same details already exists.",
  "23503": "Another record depends on this one, or a linked record is missing.",
  "23514": "A value is outside its allowed range.",
  "23P01": "The dates or times overlap with another record.",
};

const FALLBACK = "Something went wrong. Try again.";

/** An expected failure whose message is safe to show. */
export class ActionError extends Error {}

type DatabaseError = { code?: string; message: string; details?: string | null };

/**
 * Turns a database error into text for the user. The functions in
 * supabase/migrations raise a known code with a detail written for users.
 * Anything else gets a general message, so internals never reach the page.
 */
export function describeDatabaseError(error: DatabaseError): string {
  const isOurs = error.code === "P0001" || error.code === undefined;
  if (isOurs && MESSAGES[error.message]) return error.details || MESSAGES[error.message]!;
  return MESSAGES[error.code ?? ""] ?? FALLBACK;
}

/** Unwraps a Supabase result, or throws an error that is safe to show. */
export function unwrap<T>(result: { data: T; error: DatabaseError | null }): NonNullable<T> {
  // A list page past the end, for example after the last record on it was deleted.
  if (result.error?.code === "PGRST103") return [] as NonNullable<T>;
  if (result.error) {
    if (!MESSAGES[result.error.code ?? ""] && !MESSAGES[result.error.message]) {
      console.error("Database error", result.error.code, result.error.message);
    }
    throw new ActionError(describeDatabaseError(result.error));
  }
  return result.data as NonNullable<T>;
}

/** For updates: RLS hides rows silently, so no returned row means no access. */
export function unwrapChanged<T>(result: { data: T[] | null; error: DatabaseError | null }): T {
  const [row] = unwrap(result);
  if (!row) throw new ActionError(MESSAGES.not_found);
  return row;
}
