export const ROLES = [
  "administrator",
  "branch_manager",
  "admission_staff",
  "receptionist",
  "accountant",
  "teacher",
  "librarian",
  "student",
  "parent",
] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrator: "Administrator",
  branch_manager: "Branch manager",
  admission_staff: "Admission staff",
  receptionist: "Receptionist",
  accountant: "Accountant",
  teacher: "Teacher",
  librarian: "Librarian",
  student: "Student",
  parent: "Parent",
};

export const isRole = (value: string): value is Role => ROLES.some((role) => role === value);

/** Everyone who works at the institute. */
export const STAFF_ROLES = ROLES.filter((role) => role !== "student" && role !== "parent");
