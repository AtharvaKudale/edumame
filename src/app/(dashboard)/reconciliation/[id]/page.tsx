import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { ignoreLine, matchLine, reopenLine } from "@/features/finance/reconciliation-actions";
import { LINE_LABELS } from "@/features/finance/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney, humanize } from "@/lib/format";
import { isUuid, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bank deposit" };

export default async function DepositPage({
  params,
  searchParams,
}: PageProps<"/reconciliation/[id]">) {
  const session = await requirePermission("payments.reconcile");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { q } = readListParams(await searchParams);
  const supabase = await createClient();
  const { data: line } = await supabase
    .from("bank_statement_lines")
    .select(
      `id, transacted_on, account_name, description, reference_no, amount, status, note,
       bank_statements(file_name),
       payment_matches(payments(id, paid_on, method, reference_no, amount,
         student_invoices(id, invoice_no, enrollments(students(full_name)))))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!line) notFound();
  const money = (value: number) => formatMoney(value, session.currency);
  const isOpen = line.status === "open";
  const candidates = isOpen
    ? unwrap(await supabase.rpc("suggest_bank_payments", { p_line_id: id, p_search: q }))
    : [];
  const matched = line.payment_matches.flatMap(({ payments }) => (payments ? [payments] : []));

  return (
    <>
      <PageHeader
        title={`Deposit of ${money(line.amount)}`}
        actions={
          isOpen ? (
            <FormDialog
              trigger="Not a fee"
              variant="outline"
              title="This deposit is not a fee"
              description="It leaves the list of deposits to match. You can undo this."
              action={ignoreLine}
              fields={[
                { type: "hidden", name: "line_id", value: line.id },
                {
                  type: "textarea",
                  name: "note",
                  label: "What is it?",
                  required: true,
                  hint: "Such as bank interest or a loan.",
                },
              ]}
            />
          ) : (
            <ActionButton
              action={reopenLine}
              values={{ line_id: line.id }}
              label="Undo"
              confirm={{
                title: "Open this deposit again?",
                description: "Its payments become unmatched, and its note is removed.",
              }}
            />
          )
        }
      />
      <Section title="From the bank">
        <DetailList
          items={[
            ["Date", formatDate(line.transacted_on)],
            ["Account", line.account_name],
            ["Status", <StatusBadge key="status" status={LINE_LABELS[line.status as "open"]} />],
            ["Description", line.description],
            ["Reference", line.reference_no],
            ["File", line.bank_statements?.file_name],
            ["Note", line.note],
          ]}
        />
      </Section>
      {line.status === "matched" && (
        <Section title="Matched payments">
          <DataTable
            caption="Matched payments"
            rows={matched}
            getRowKey={(row) => row.id}
            emptyState={<EmptyState title="No payments" />}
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
                cell: (row) => money(row.amount),
              },
            ]}
          />
        </Section>
      )}
      {isOpen && (
        <Section title="Match with payments">
          <div className="space-y-4">
            <ListToolbar
              action={`/reconciliation/${line.id}` as Route}
              search={{ value: q, label: "Search student, invoice or reference" }}
            />
            {candidates.length === 0 ? (
              <EmptyState
                title="No unmatched payment found"
                description="Record the payment on its invoice first, then come back."
              />
            ) : (
              <ActionForm
                // A new search starts a new choice.
                key={q}
                action={matchLine}
                submitLabel="Match"
                fields={[
                  { type: "hidden", name: "line_id", value: line.id },
                  {
                    type: "checkboxes",
                    name: "payment_ids",
                    label: "Payments in this deposit",
                    hint: "Payments with the same amount come first. Choose several when the bank paid them together.",
                    options: candidates.map((row) => ({
                      value: row.payment_id,
                      label: `${money(row.amount)}, ${row.student_name}, ${humanize(row.method)} ${row.reference_no}, ${formatDate(row.paid_on)}`,
                    })),
                  },
                  {
                    type: "textarea",
                    name: "note",
                    label: "Note",
                    hint: "Needed when the amounts differ, such as a card charge.",
                  },
                ]}
              />
            )}
          </div>
        </Section>
      )}
    </>
  );
}
