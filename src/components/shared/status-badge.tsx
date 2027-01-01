import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/format";

const TONES = {
  positive: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  warning: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  negative: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  neutral: "bg-secondary text-secondary-foreground",
} as const;

const STATUS_TONES: Record<string, keyof typeof TONES> = {
  active: "positive",
  approved: "positive",
  admitted: "positive",
  converted: "positive",
  published: "positive",
  present: "positive",
  paid: "positive",
  recorded: "positive",
  evaluated: "positive",
  completed: "positive",
  handed_in: "positive",
  results_out: "positive",
  open: "positive",
  matched: "positive",
  valid: "positive",
  hired: "positive",
  solved: "positive",
  offered: "positive",
  unmatched: "warning",
  scheduled: "warning",
  needs_marking: "warning",
  submitted: "warning",
  under_review: "warning",
  counselling: "warning",
  applied: "warning",
  shortlisted: "warning",
  interview: "warning",
  pending: "warning",
  in_admission: "warning",
  partly_paid: "warning",
  late: "warning",
  returned: "warning",
  in_progress: "warning",
  rejected: "negative",
  lost: "negative",
  disabled: "negative",
  absent: "negative",
  overdue: "negative",
  voided: "negative",
  cancelled: "negative",
  expired: "negative",
  revoked: "negative",
  hidden: "negative",
};

/** The text always carries the meaning. The color only supports it. */
export function StatusBadge({ status }: { status: string }) {
  return <Badge className={TONES[STATUS_TONES[status] ?? "neutral"]}>{humanize(status)}</Badge>;
}
