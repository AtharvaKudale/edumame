"use server";

import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatMoney, sumAmounts } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type StudentGlance = {
  phone: string | null;
  email: string | null;
  /** The next two are missing when this person may not see them. */
  guardians?: { id: string; name: string; relationship: string; phone: string | null }[];
  due?: string;
};

/** What staff look up most about a student. Row-Level Security decides who gets it. */
export async function getStudentGlance(studentId: string): Promise<StudentGlance | null> {
  const session = await requirePermission("students.read");
  if (!isUuid(studentId)) return null;
  const supabase = await createClient();
  const [student, guardians, invoices] = await Promise.all([
    supabase
      .from("students")
      .select("phone, email")
      .eq("id", studentId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return data;
      }),
    can(session.roles, "guardians.read")
      ? supabase
          .from("student_guardians")
          .select("relationship, guardians(id, full_name, phone)")
          .eq("student_id", studentId)
          .order("is_primary", { ascending: false })
          .then(unwrap)
      : undefined,
    can(session.roles, "invoices.read")
      ? supabase.from("invoice_balances").select("balance").eq("student_id", studentId).then(unwrap)
      : undefined,
  ]);
  if (!student) return null;
  return {
    ...student,
    guardians: guardians?.flatMap(({ relationship, guardians: person }) =>
      person ? [{ id: person.id, name: person.full_name, relationship, phone: person.phone }] : [],
    ),
    due:
      invoices &&
      formatMoney(sumAmounts(invoices.map((row) => row.balance ?? 0)), session.currency),
  };
}
