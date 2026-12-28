import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions } from "@/features/academics/options";
import { decideAdjustment } from "@/features/finance/actions";
import { INVOICE_STATES } from "@/features/finance/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney, humanize } from "@/lib/format";
import {
  isUuid,
  likePattern,
  oneOf,
  PAGE_SIZE,
  pageHref,
  readListParams,
  type SearchParams,
} from "@/lib/list-params";
import { can, getScopes } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fees and receipts" };

export default async function FeesPage({ searchParams }: PageProps<"/fees">) {
  const session = await requirePermission("invoices.read");
  const params = await searchParams;
  const { get } = readListParams(params);
  const isStaff = can(session.roles, "reports.finance");
  const isBranch = getScopes(session.roles, "invoices.read").includes("branch");
  const tab = (isStaff && oneOf(get("tab"), ["requests"])) || "invoices";

  return (
    <>
      <PageHeader title="Fees and receipts" />
      {isStaff && (
        <LinkTabs
          label="Fee views"
          current={tab}
          tabs={[
            { value: "invoices", label: "Invoices", href: "/fees" },
            { value: "requests", label: "Waiting for approval", href: "/fees?tab=requests" },
          ]}
        />
      )}
      {tab === "requests" ? (
        <Requests params={params} session={session} />
      ) : (
        <Invoices params={params} session={session} isStaff={isStaff || isBranch} />
      )}
    </>
  );
}

type PartProps = { params: SearchParams; session: Session };

async function Invoices({ params, session, isStaff }: PartProps & { isStaff: boolean }) {
  const { page, q, from, to, get } = readListParams(params);
  const state = oneOf(get("state"), INVOICE_STATES);
  const batch = get("batch");
  const batches = isStaff ? await getBatchOptions() : [];
  const supabase = await createClient();
  let query = supabase.from("invoice_balances").select("*", { count: "exact" });
  if (q) {
    const pattern = likePattern(q);
    query = query.or(
      `student_name.ilike.${pattern},admission_no.ilike.${pattern},invoice_no.ilike.${pattern}`,
    );
  }
  if (state) query = query.eq("state", state);
  if (isUuid(batch)) query = query.eq("batch_id", batch);
  const result = await query.order("invoice_no", { ascending: false }).range(from, to);

  return (
    <>
      {isStaff && (
        <ListToolbar
          action="/fees"
          search={{ value: q, label: "Search student or invoice" }}
          filters={[
            {
              type: "select",
              name: "state",
              label: "Status",
              value: state,
              options: INVOICE_STATES.map((value) => ({ value, label: humanize(value) })),
            },
            { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
          ]}
        />
      )}
      <DataTable
        caption="Invoices"
        rows={unwrap(result)}
        getRowKey={(row) => row.invoice_id!}
        emptyState={<EmptyState title="No invoices found" />}
        columns={[
          {
            id: "number",
            header: "Invoice",
            cell: (row) => (
              <Link
                href={`/fees/${row.invoice_id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.invoice_no}
              </Link>
            ),
          },
          { id: "student", header: "Student", cell: (row) => row.student_name },
          { id: "issued", header: "Issued", cell: (row) => formatDate(row.issued_on) },
          { id: "due", header: "Next due", cell: (row) => formatDate(row.next_due_on) },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.state!} /> },
          {
            id: "total",
            header: "Total",
            align: "end",
            cell: (row) => formatMoney(row.total_amount, row.currency ?? session.currency),
          },
          {
            id: "balance",
            header: "Balance",
            align: "end",
            cell: (row) => formatMoney(row.balance, row.currency ?? session.currency),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/fees", params)}
      />
    </>
  );
}

async function Requests({ params, session }: PartProps) {
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .from("fee_adjustments")
    .select(
      "id, kind, amount, reason, created_at, requested_by, student_invoices(id, invoice_no, currency, enrollments(students(full_name)))",
      { count: "exact" },
    )
    .eq("status", "pending")
    .order("created_at")
    .range(from, to);
  const canDecide = can(session.roles, "adjustments.approve");

  return (
    <>
      <DataTable
        caption="Requests"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="Nothing is waiting" />}
        columns={[
          {
            id: "invoice",
            header: "Invoice",
            cell: (row) => (
              <Link
                href={`/fees/${row.student_invoices?.id}` as Route}
                className="text-primary hover:underline"
              >
                {row.student_invoices?.invoice_no}
              </Link>
            ),
          },
          {
            id: "student",
            header: "Student",
            cell: (row) => row.student_invoices?.enrollments?.students?.full_name,
          },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          {
            id: "reason",
            header: "Reason",
            cell: (row) => <span className="block max-w-xs whitespace-normal">{row.reason}</span>,
          },
          {
            id: "amount",
            header: "Amount",
            align: "end",
            cell: (row) =>
              formatMoney(row.amount, row.student_invoices?.currency ?? session.currency),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              canDecide &&
              row.requested_by !== session.userId && (
                <div className="flex justify-end gap-2">
                  <ActionButton
                    action={decideAdjustment}
                    values={{ id: row.id, decision: "approved" }}
                    label="Approve"
                    variant="default"
                    confirm={{
                      title: "Approve this adjustment?",
                      description: "The balance of the invoice falls at once.",
                    }}
                  />
                  <FormDialog
                    trigger="Reject"
                    size="sm"
                    variant="outline"
                    title="Reject the request"
                    action={decideAdjustment}
                    submitLabel="Reject"
                    fields={[
                      { type: "hidden", name: "id", value: row.id },
                      { type: "hidden", name: "decision", value: "rejected" },
                      { type: "textarea", name: "note", label: "Reason" },
                    ]}
                  />
                </div>
              ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/fees", params)}
      />
    </>
  );
}
