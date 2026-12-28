import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatMonth } from "@/features/payroll/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My payslips" };

export default async function PayslipsPage() {
  const session = await requirePermission("payslips.read");
  const supabase = await createClient();
  // Payroll managers can read every payslip, so this page asks for the own record.
  const { data: own } = await supabase
    .from("staff_profiles")
    .select("id")
    .eq("institute_id", session.instituteId)
    .eq("user_id", session.userId)
    .maybeSingle();
  const rows = own
    ? unwrap(
        await supabase
          .from("payslips")
          .select("id, payslip_no, month, net_pay, currency, status, paid_on")
          .eq("staff_id", own.id)
          .neq("status", "draft")
          .order("month", { ascending: false })
          .limit(60),
      )
    : [];

  return (
    <>
      <PageHeader title="My payslips" />
      <DataTable
        caption="My payslips"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState title="No payslips yet" description="A payslip appears here once approved." />
        }
        columns={[
          {
            id: "month",
            header: "Month",
            cell: (row) => (
              <Link
                href={`/print/payslip/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {formatMonth(row.month)}
              </Link>
            ),
          },
          { id: "number", header: "Number", cell: (row) => row.payslip_no },
          {
            id: "net",
            header: "Net pay",
            align: "end",
            cell: (row) => formatMoney(row.net_pay, row.currency),
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          { id: "paid", header: "Paid on", cell: (row) => formatDate(row.paid_on) },
        ]}
      />
    </>
  );
}
