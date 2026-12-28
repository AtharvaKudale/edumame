import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  cancelInvoice,
  recordPayment,
  requestAdjustment,
  voidPayment,
} from "@/features/finance/actions";
import { ADJUSTMENT_KINDS, PAYMENT_METHODS } from "@/features/finance/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Invoice" };

const toOptions = (values: readonly string[]) =>
  values.map((value) => ({ value, label: humanize(value) }));

export default async function InvoicePage({ params }: PageProps<"/fees/[id]">) {
  const session = await requirePermission("invoices.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: summary }, { data: invoice }, installments] = await Promise.all([
    supabase.from("invoice_balances").select("*").eq("invoice_id", id).maybeSingle(),
    supabase
      .from("student_invoices")
      .select(
        `cancel_reason, invoice_items(id, name, amount),
         payments(id, amount, method, reference_no, paid_on, status, void_reason, receipts(id, receipt_no)),
         fee_adjustments(id, kind, amount, reason, status, decision_note)`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "payments", ascending: false })
      .maybeSingle(),
    supabase
      .from("installment_balances")
      .select("*")
      .eq("invoice_id", id)
      .order("position")
      .then(unwrap),
  ]);
  if (!summary || !invoice) notFound();

  const money = (value: number | null) => formatMoney(value, summary.currency ?? session.currency);
  const balance = summary.balance ?? 0;
  const isOpen = summary.state !== "cancelled" && balance > 0;

  return (
    <>
      <PageHeader
        title={`Invoice ${summary.invoice_no}`}
        description={`${summary.student_name} (${summary.admission_no})`}
        actions={
          <>
            {isOpen && can(session.roles, "payments.record") && (
              <FormDialog
                trigger="Record payment"
                title="Record a payment"
                description={`Balance: ${money(balance)}. A receipt is issued at once.`}
                action={recordPayment}
                submitLabel="Record"
                fields={[
                  { type: "hidden", name: "invoice_id", value: id },
                  { type: "hidden", name: "idempotency_key", value: crypto.randomUUID() },
                  { type: "amount", name: "amount", label: "Amount", required: true },
                  {
                    type: "date",
                    name: "paid_on",
                    label: "Paid on",
                    required: true,
                    max: session.today,
                    defaultValue: session.today,
                  },
                  {
                    type: "select",
                    name: "method",
                    label: "Method",
                    required: true,
                    options: toOptions(PAYMENT_METHODS),
                  },
                  {
                    type: "text",
                    name: "reference_no",
                    label: "Reference number",
                    hint: "Required unless the payment is in cash.",
                  },
                ]}
              />
            )}
            {isOpen && can(session.roles, "adjustments.request") && (
              <FormDialog
                trigger="Request adjustment"
                variant="outline"
                title="Request an adjustment"
                description="An administrator must approve it before the balance changes."
                action={requestAdjustment}
                submitLabel="Send request"
                fields={[
                  { type: "hidden", name: "invoice_id", value: id },
                  {
                    type: "select",
                    name: "kind",
                    label: "Type",
                    required: true,
                    options: toOptions(ADJUSTMENT_KINDS),
                  },
                  { type: "amount", name: "amount", label: "Amount", required: true },
                  { type: "textarea", name: "reason", label: "Reason", required: true },
                ]}
              />
            )}
            {summary.state !== "cancelled" &&
              summary.paid === 0 &&
              can(session.roles, "invoices.manage") && (
                <FormDialog
                  trigger="Cancel invoice"
                  variant="destructive"
                  title="Cancel this invoice"
                  description="The number stays in use. This cannot be undone."
                  action={cancelInvoice}
                  submitLabel="Cancel invoice"
                  fields={[
                    { type: "hidden", name: "id", value: id },
                    { type: "textarea", name: "reason", label: "Reason", required: true },
                  ]}
                />
              )}
          </>
        }
      />
      <Section title="Summary">
        <DetailList
          items={[
            ["Status", <StatusBadge key="status" status={summary.state!} />],
            ["Issued on", formatDate(summary.issued_on)],
            ["Total", money(summary.total_amount)],
            ["Adjustments", money(summary.adjusted)],
            ["Paid", money(summary.paid)],
            ["Balance", <strong key="balance">{money(balance)}</strong>],
            ...(summary.overdue
              ? ([["Overdue", money(summary.overdue)]] as [string, string][])
              : []),
            ...(invoice.cancel_reason
              ? ([["Cancelled because", invoice.cancel_reason]] as [string, string][])
              : []),
            ...(can(session.roles, "students.read")
              ? ([
                  [
                    "Student",
                    <Link
                      key="student"
                      href={`/students/${summary.student_id}` as Route}
                      className="text-primary hover:underline"
                    >
                      {summary.student_name}
                    </Link>,
                  ],
                ] as [string, React.ReactNode][])
              : []),
          ]}
        />
      </Section>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Items">
          <DataTable
            caption="Items"
            rows={invoice.invoice_items}
            getRowKey={(row) => row.id}
            emptyState={null}
            columns={[
              { id: "name", header: "Item", cell: (row) => row.name },
              { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
            ]}
          />
        </Section>
        <Section title="Installments">
          <DataTable
            caption="Installments"
            rows={installments}
            getRowKey={(row) => row.installment_id!}
            emptyState={<EmptyState title="No open installments" />}
            columns={[
              {
                id: "due",
                header: "Due on",
                cell: (row) => (
                  <span className="flex items-center gap-2">
                    {formatDate(row.due_on)}
                    {row.is_overdue && <StatusBadge status="overdue" />}
                  </span>
                ),
              },
              { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
              { id: "open", header: "Open", align: "end", cell: (row) => money(row.outstanding) },
            ]}
          />
        </Section>
      </div>
      <Section title="Payments">
        <DataTable
          caption="Payments"
          rows={invoice.payments}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No payments yet" />}
          columns={[
            { id: "date", header: "Paid on", cell: (row) => formatDate(row.paid_on) },
            { id: "method", header: "Method", cell: (row) => humanize(row.method) },
            { id: "reference", header: "Reference", cell: (row) => row.reference_no ?? "–" },
            {
              id: "status",
              header: "Status",
              cell: (row) => (
                <span className="whitespace-normal">
                  <StatusBadge status={row.status} />
                  {row.void_reason && (
                    <span className="block text-xs text-muted-foreground">{row.void_reason}</span>
                  )}
                </span>
              ),
            },
            { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) => (
                <div className="flex justify-end gap-2">
                  {row.receipts.map((receipt) => (
                    <Button key={receipt.id} asChild size="sm" variant="outline">
                      <Link href={`/print/receipt/${receipt.id}` as Route}>
                        {receipt.receipt_no}
                      </Link>
                    </Button>
                  ))}
                  {row.status === "recorded" && can(session.roles, "payments.void") && (
                    <FormDialog
                      trigger="Void"
                      size="sm"
                      variant="destructive"
                      title="Void this payment"
                      description="The balance goes up again. The receipt stays and shows as void."
                      action={voidPayment}
                      submitLabel="Void payment"
                      fields={[
                        { type: "hidden", name: "id", value: row.id },
                        { type: "textarea", name: "reason", label: "Reason", required: true },
                      ]}
                    />
                  )}
                </div>
              ),
            },
          ]}
        />
      </Section>
      {invoice.fee_adjustments.length > 0 && (
        <Section title="Adjustments">
          <DataTable
            caption="Adjustments"
            rows={invoice.fee_adjustments}
            getRowKey={(row) => row.id}
            emptyState={null}
            columns={[
              { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
              {
                id: "reason",
                header: "Reason",
                cell: (row) => <span className="whitespace-normal">{row.reason}</span>,
              },
              {
                id: "status",
                header: "Status",
                cell: (row) => <StatusBadge status={row.status} />,
              },
              { id: "note", header: "Note", cell: (row) => row.decision_note ?? "–" },
              { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
            ]}
          />
        </Section>
      )}
    </>
  );
}
