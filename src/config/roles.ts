export const ROLES = [
  "administrator",
  "admission_staff",
  "accountant",
  "teacher",
  "student",
  "parent",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrator: "Administrator",
  admission_staff: "Admission staff",
  accountant: "Accountant",
  teacher: "Teacher",
  student: "Student",
  parent: "Parent",
};

export const isRole = (value: string): value is Role => ROLES.some((role) => role === value);
