import { humanize } from "@/lib/format";

/** These lists match the check constraints in the admissions migration. */
export const ENQUIRY_SOURCES = [
  "walk_in",
  "phone",
  "website",
  "referral",
  "social_media",
  "event",
  "other",
] as const;
export const ENQUIRY_STATUSES = [
  "new",
  "contacted",
  "counselling",
  "applied",
  "admitted",
  "lost",
] as const;
export const FOLLOWUP_CHANNELS = ["call", "visit", "email", "message", "other"] as const;
export const FOLLOWUP_OUTCOMES = [
  "interested",
  "undecided",
  "no_answer",
  "not_interested",
] as const;
export const APPLICATION_STATUSES = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "withdrawn",
  "converted",
] as const;
export const GENDERS = ["female", "male", "other", "undisclosed"] as const;
export const RELATIONSHIPS = ["mother", "father", "parent", "guardian", "other"] as const;

export const toOptions = (values: readonly string[]) =>
  values.map((value) => ({ value, label: humanize(value) }));
