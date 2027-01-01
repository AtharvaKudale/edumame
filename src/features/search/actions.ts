"use server";

import type { Route } from "next";
import { z } from "zod";

import { STAFF_ROLES } from "@/config/roles";
import { requireSession } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { likePattern } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export type Found = { key: string; title: string; note: string; href: Route };

const LIMIT = 5;

/** People and records by name or number. Row-Level Security limits what each person finds. */
export async function searchRecords(input: string): Promise<Found[]> {
  const query = z.string().trim().min(2).max(100).safeParse(input);
  const { roles } = await requireSession();
  if (!query.success || !STAFF_ROLES.some((role) => roles.includes(role))) return [];
  const pattern = likePattern(query.data);
  // Only special characters would find everything.
  if (pattern === "%%") return [];
  const supabase = await createClient();

  const [students, enquiries, applications, invoices] = await Promise.all([
    can(roles, "students.read")
      ? supabase
          .from("students")
          .select("id, full_name, admission_no")
          .or(`full_name.ilike.${pattern},admission_no.ilike.${pattern}`)
          .order("full_name")
          .limit(LIMIT)
          .then(unwrap)
      : [],
    can(roles, "enquiries.read")
      ? supabase
          .from("enquiries")
          .select("id, prospect_name, phone")
          .or(`prospect_name.ilike.${pattern},phone.ilike.${pattern}`)
          .order("created_at", { ascending: false })
          .limit(LIMIT)
          .then(unwrap)
      : [],
    can(roles, "applications.read")
      ? supabase
          .from("admission_applications")
          .select("id, applicant_name, application_no")
          .or(`applicant_name.ilike.${pattern},application_no.ilike.${pattern}`)
          .order("created_at", { ascending: false })
          .limit(LIMIT)
          .then(unwrap)
      : [],
    can(roles, "invoices.read")
      ? supabase
          .from("invoice_balances")
          .select("invoice_id, invoice_no, student_name")
          .ilike("invoice_no", pattern)
          .limit(LIMIT)
          .then(unwrap)
      : [],
  ]);

  return [
    ...students.map((row) => ({
      key: row.id,
      title: row.full_name,
      note: `Student ${row.admission_no}`,
      href: `/students/${row.id}` as Route,
    })),
    ...enquiries.map((row) => ({
      key: row.id,
      title: row.prospect_name,
      note: `Enquiry, ${row.phone}`,
      href: `/enquiries/${row.id}` as Route,
    })),
    ...applications.map((row) => ({
      key: row.id,
      title: row.applicant_name,
      note: `Application ${row.application_no}`,
      href: `/applications/${row.id}` as Route,
    })),
    ...invoices.map((row) => ({
      key: row.invoice_id!,
      title: `Invoice ${row.invoice_no}`,
      note: row.student_name ?? "",
      href: `/fees/${row.invoice_id}` as Route,
    })),
  ];
}
