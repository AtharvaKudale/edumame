/** These lists match the check constraints in the onboarding migration. */
export const JOIN_KINDS = ["student", "parent", "staff"] as const;
export type JoinKind = (typeof JOIN_KINDS)[number];

export const JOIN_KIND_LABELS: Record<JoinKind, string> = {
  student: "Student",
  parent: "Parent",
  staff: "Teacher or staff",
};

export const JOIN_STATUSES = ["pending", "in_admission", "approved", "rejected"] as const;
