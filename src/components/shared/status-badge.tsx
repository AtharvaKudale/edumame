import { CircleCheckIcon, CircleIcon, CircleXIcon, ClockIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/format";

const TONES = {
  positive: { color: "bg-success-soft text-success-strong", icon: CircleCheckIcon },
  warning: { color: "bg-warning-soft text-warning-strong", icon: ClockIcon },
  negative: { color: "bg-error-soft text-error-strong", icon: CircleXIcon },
  neutral: { color: "bg-secondary text-secondary-foreground", icon: CircleIcon },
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

/** The text always carries the meaning. The color and the icon only support it. */
export function StatusBadge({ status }: { status: string }) {
  const { color, icon: Icon } = TONES[STATUS_TONES[status] ?? "neutral"];
  return (
    <Badge className={color}>
      <Icon aria-hidden />
      {humanize(status)}
    </Badge>
  );
}
