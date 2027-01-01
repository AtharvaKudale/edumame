import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import {
  importStatement,
  matchAgain,
  saveCashCount,
} from "@/features/finance/reconciliation-actions";
import { LINE_LABELS, LINE_STATUSES } from "@/features/finance/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney, humanize, sumAmounts } from "@/lib/format";
import {
  likePattern,
  oneOf,
  PAGE_SIZE,
  pageHref,
  readListParams,
  type SearchParams,
} from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bank and cash check" };

export default async function ReconciliationPage({ searchParams }: PageProps<"/reconciliation">) {
  const session = await requirePermission("payments.reconcile");
  const params = await searchParams;
  const { get } = readListParams(params);
  const tab = oneOf(get("tab"), ["payments", "cash"]) ?? "deposits";
  const supabase = await createClient();
  const [summary, accounts] = await Promise.all([
    supabase
      .rpc("reconciliation_summary", { p_institute_id: session.instituteId })
      .then((result) => unwrap(result)[0]),
    supabase
      .from("bank_statements")
      .select("account_name")
      .order("created_at", { ascending: false })
      .limit(1)
      .then(unwrap),
  ]);
  const money = (value: number | undefined) => formatMoney(value, session.currency);

  return (
    <>
      <PageHeader
        title="Bank and cash check"
        description="Check that recorded payments reached the bank, and that the cash box is right."
        actions={
          <>
            <ActionButton action={matchAgain} values={{}} label="Match again" />
            <FormDialog
              trigger="Import statement"
              title="Import a bank statement"
              description="Download the statement from your bank as CSV. Only deposits are read. A deposit that was imported before is skipped."
              action={importStatement}
              submitLabel="Import"
              fields={[
                {
                  type: "text",
                  name: "account_name",
                  label: "Bank account",
                  required: true,
                  wide: true,
                  hint: "Use the same name each time, such as HDFC current.",
                  defaultValue: accounts[0]?.account_name,
                },
                { type: "csv", name: "file", label: "CSV file", required: true },
              ]}
            />
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Deposits to match"
          value={summary?.open_lines ?? 0}
          note={money(summary?.open_amount)}
          href="/reconciliation"
        />
        <StatCard
          label="Payments not found in the bank"
          value={summary?.unmatched_payments ?? 0}
          note={money(summary?.unmatched_amount)}
          href={"/reconciliation?tab=payments" as Route}
        />
        <StatCard
          label="Cash days to check"
          value={summary?.cash_days ?? 0}
          href={"/reconciliation?tab=cash" as Route}
        />
      </div>
      <LinkTabs
        label="Kinds of checks"
        current={tab}
        tabs={[
          { value: "deposits", label: "Bank deposits", href: "/reconciliation" },
          { value: "payments", label: "Unmatched payments", href: "/reconciliation?tab=payments" },
          { value: "cash", label: "Cash", href: "/reconciliation?tab=cash" },
        ]}
      />
      {tab === "deposits" && <Deposits params={params} session={session} />}
      {tab === "payments" && <Payments params={params} session={session} />}
      {tab === "cash" && <Cash params={params} session={session} />}
    </>
  );
}

type PartProps = { params: SearchParams; session: Session };

async function Deposits({ params, session }: PartProps) {
  const { page, q, from, to, get } = readListParams(params);
  // The list starts with what is left to do. "all" shows everything.
  const status = oneOf(get("status"), [...LINE_STATUSES, "all"]) ?? "open";
  const supabase = await createClient();
  let query = supabase
    .from("bank_statement_lines")
    .select("id, transacted_on, account_name, description, reference_no, amount, status, note", {
      count: "exact",
    });
  if (status !== "all") query = query.eq("status", status);
  if (q)
    query = query.or(`description.ilike.${likePattern(q)},reference_no.ilike.${likePattern(q)}`);
  const result = await query
    .order("transacted_on", { ascending: false })
    .order("id")
    .range(from, to);

  return (
    <>
      <ListToolbar
        action="/reconciliation"
        search={{ value: q, label: "Search description or reference" }}
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: [
              ...LINE_STATUSES.map((value) => ({ value, label: humanize(LINE_LABELS[value]) })),
              { value: "all", label: "All deposits" },
            ],
          },
        ]}
      />
      <DataTable
        caption="Bank deposits"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState
            title={status === "open" ? "No deposits to match" : "No deposits found"}
            description="Import a bank statement to add deposits."
          />
        }
        columns={[
          { id: "date", header: "Date", cell: (row) => formatDate(row.transacted_on) },
          {
            id: "description",
            header: "Description",
            cell: (row) => (
              <Link
                href={`/reconciliation/${row.id}` as Route}
                className="block max-w-md font-medium break-words whitespace-normal text-primary hover:underline"
              >
                {row.description || row.reference_no || "Deposit"}
              </Link>
            ),
          },
          { id: "account", header: "Account", cell: (row) => row.account_name },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={LINE_LABELS[row.status as "open"]} />,
          },
          {
            id: "note",
            header: "Note",
            cell: (row) => (
              <span className="block max-w-xs break-words whitespace-normal">
                {row.note ?? "–"}
              </span>
            ),
          },
          {
            id: "amount",
            header: "Amount",
            align: "end",
            cell: (row) => formatMoney(row.amount, session.currency),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/reconciliation", params)}
      />
    </>
  );
}

async function Payments({ params, session }: PartProps) {
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .from("payments")
    .select(
      `id, paid_on, method, reference_no, amount, payment_matches(id),
       student_invoices(id, invoice_no, enrollments(students(full_name)))`,
      { count: "exact" },
    )
    .eq("status", "recorded")
    .neq("method", "cash")
    .is("payment_matches", null)
    .order("paid_on")
    .order("id")
    .range(from, to);

  return (
    <>
      <p className="text-sm text-muted-foreground">
        These payments were recorded, but no bank deposit is matched to them yet. The oldest are
        first.
      </p>
      <DataTable
        caption="Unmatched payments"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="Every payment is matched" />}
        columns={[
          { id: "date", header: "Paid on", cell: (row) => formatDate(row.paid_on) },
          {
            id: "student",
            header: "Student",
            cell: (row) => row.student_invoices?.enrollments?.students?.full_name,
          },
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
          { id: "method", header: "Method", cell: (row) => humanize(row.method) },
          { id: "reference", header: "Reference", cell: (row) => row.reference_no },
          {
            id: "amount",
            header: "Amount",
            align: "end",
            cell: (row) => formatMoney(row.amount, session.currency),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/reconciliation", params)}
      />
    </>
  );
}

async function Cash({ params, session }: PartProps) {
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .rpc("list_cash_days", { p_institute_id: session.instituteId }, { count: "exact" })
    .range(from, to);
  // The generated types do not know that a day without a count has no value.
  const rows = unwrap(result) as {
    day: string;
    payments: number;
    recorded: number;
    counted: number | null;
    note: string | null;
  }[];

  return (
    <>
      <DataTable
        caption="Cash by day"
        rows={rows}
        getRowKey={(row) => row.day}
        emptyState={<EmptyState title="No cash payments yet" />}
        columns={[
          { id: "day", header: "Date", cell: (row) => formatDate(row.day) },
          { id: "payments", header: "Payments", align: "end", cell: (row) => row.payments },
          {
            id: "recorded",
            header: "Recorded",
            align: "end",
            cell: (row) => formatMoney(row.recorded, session.currency),
          },
          {
            id: "counted",
            header: "Counted",
            align: "end",
            cell: (row) =>
              row.counted === null ? "–" : formatMoney(row.counted, session.currency),
          },
          {
            id: "difference",
            header: "Difference",
            align: "end",
            cell: (row) =>
              row.counted === null
                ? "–"
                : formatMoney(sumAmounts([row.counted, -row.recorded]), session.currency),
          },
          {
            id: "note",
            header: "Note",
            cell: (row) => (
              <span className="block max-w-xs break-words whitespace-normal">
                {row.note ?? "–"}
              </span>
            ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <FormDialog
                trigger={row.counted === null ? "Count" : "Count again"}
                size="sm"
                variant="outline"
                title={`Cash of ${formatDate(row.day)}`}
                description={`Recorded: ${formatMoney(row.recorded, session.currency)}. Explain a difference in the note.`}
                action={saveCashCount}
                fields={[
                  { type: "hidden", name: "counted_on", value: row.day },
                  {
                    type: "amount",
                    name: "counted",
                    label: "Counted cash",
                    required: true,
                    defaultValue: row.counted,
                  },
                  { type: "textarea", name: "note", label: "Note", defaultValue: row.note },
                ]}
              />
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/reconciliation", params)}
      />
    </>
  );
}
