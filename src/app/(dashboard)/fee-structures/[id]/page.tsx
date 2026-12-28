import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { getBatchOptions } from "@/features/academics/options";
import {
  addFeeItem,
  addFeeTerm,
  issueBatchInvoices,
  removeFeeItem,
  removeFeeTerm,
  setFeeStructureStatus,
} from "@/features/finance/actions";
import { requirePermission } from "@/lib/auth/session";
import { formatDate, formatMoney, sumAmounts } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fee structure" };

export default async function FeeStructurePage({ params }: PageProps<"/fee-structures/[id]">) {
  const session = await requirePermission("fee_structures.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: structure } = await supabase
    .from("fee_structures")
    .select(
      `id, name, status, course_id, batch_id, academic_year_id, courses(name), academic_years(name),
       fee_structure_items(id, name, amount), fee_structure_terms(id, due_on, amount)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "fee_structure_items" })
    .order("due_on", { referencedTable: "fee_structure_terms" })
    .maybeSingle();
  if (!structure) notFound();

  const money = (value: number) => formatMoney(value, session.currency);
  const itemTotal = sumAmounts(structure.fee_structure_items.map(({ amount }) => amount));
  const termTotal = sumAmounts(structure.fee_structure_terms.map(({ amount }) => amount));
  const canEdit = can(session.roles, "fee_structures.manage") && structure.status === "draft";
  const canIssue = can(session.roles, "invoices.manage") && structure.status === "active";
  const batches = canIssue
    ? (
        await getBatchOptions({
          courseId: structure.course_id,
          yearId: structure.academic_year_id,
        })
      ).filter(({ value }) => !structure.batch_id || value === structure.batch_id)
    : [];

  return (
    <>
      <PageHeader
        title={structure.name}
        description={`${structure.courses?.name ?? ""}, ${structure.academic_years?.name ?? ""}`}
        actions={
          <>
            <StatusBadge status={structure.status} />
            {canEdit && (
              <ActionButton
                action={setFeeStructureStatus}
                values={{ id, status: "active" }}
                label="Activate"
                variant="default"
                size="default"
                confirm={{
                  title: "Activate this fee structure?",
                  description: "It can be billed afterwards, but no longer edited.",
                }}
              />
            )}
            {canIssue && (
              <FormDialog
                trigger="Issue invoices"
                title="Issue invoices to a batch"
                description="Students who already have an invoice for this structure are skipped."
                action={issueBatchInvoices}
                submitLabel="Issue"
                fields={[
                  { type: "hidden", name: "fee_structure_id", value: id },
                  {
                    type: "select",
                    name: "batch_id",
                    label: "Batch",
                    required: true,
                    wide: true,
                    options: batches,
                  },
                ]}
              />
            )}
            {can(session.roles, "fee_structures.manage") && structure.status !== "archived" && (
              <ActionButton
                action={setFeeStructureStatus}
                values={{ id, status: "archived" }}
                label="Archive"
                size="default"
                confirm={{
                  title: "Archive this fee structure?",
                  description: "It cannot be billed again. Existing invoices stay.",
                }}
              />
            )}
          </>
        }
      />
      <Section
        title={`Fee items: ${money(itemTotal)}`}
        actions={
          canEdit && (
            <FormDialog
              trigger="Add item"
              size="sm"
              title="Add a fee item"
              action={addFeeItem}
              submitLabel="Add"
              fields={[
                { type: "hidden", name: "fee_structure_id", value: id },
                { type: "text", name: "name", label: "Name", required: true },
                { type: "amount", name: "amount", label: "Amount", required: true },
              ]}
            />
          )
        }
      >
        <DataTable
          caption="Fee items"
          rows={structure.fee_structure_items}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No fee items" />}
          columns={[
            { id: "name", header: "Item", cell: (row) => row.name },
            { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) =>
                canEdit && (
                  <ActionButton action={removeFeeItem} values={{ id: row.id }} label="Remove" />
                ),
            },
          ]}
        />
      </Section>
      <Section
        title={`Installments: ${money(termTotal)}`}
        actions={
          canEdit && (
            <FormDialog
              trigger="Add installment"
              size="sm"
              title="Add an installment"
              action={addFeeTerm}
              submitLabel="Add"
              fields={[
                { type: "hidden", name: "fee_structure_id", value: id },
                { type: "date", name: "due_on", label: "Due on", required: true },
                {
                  type: "amount",
                  name: "amount",
                  label: "Amount",
                  required: true,
                  defaultValue: itemTotal > termTotal ? sumAmounts([itemTotal, -termTotal]) : "",
                },
              ]}
            />
          )
        }
      >
        <DataTable
          caption="Installments"
          rows={structure.fee_structure_terms}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No installments" />}
          columns={[
            { id: "due", header: "Due on", cell: (row) => formatDate(row.due_on) },
            { id: "amount", header: "Amount", align: "end", cell: (row) => money(row.amount) },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) =>
                canEdit && (
                  <ActionButton action={removeFeeTerm} values={{ id: row.id }} label="Remove" />
                ),
            },
          ]}
        />
      </Section>
    </>
  );
}
