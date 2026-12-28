import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { getBatchOptions } from "@/features/academics/options";
import { issueBatchCards, issueCard, revokeCard } from "@/features/services/actions";
import { IdCard } from "@/features/services/id-card";
import { loadCards } from "@/features/services/load-cards";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import {
  isUuid,
  likePattern,
  PAGE_SIZE,
  pageHref,
  readListParams,
  type SearchParams,
} from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ID cards" };

export default async function IdCardsPage({ searchParams }: PageProps<"/id-cards">) {
  const session = await requirePermission("student_cards.read");
  return can(session.roles, "student_cards.manage") ? (
    <AllCards session={session} params={await searchParams} />
  ) : (
    <FamilyCards session={session} />
  );
}

async function FamilyCards({ session }: { session: Session }) {
  const cards = await loadCards(session.today);
  return (
    <>
      <PageHeader
        title="ID cards"
        description="Show this card at the institute. If it is lost, tell the office, which can block it."
      />
      {cards.length === 0 ? (
        <EmptyState title="No ID card yet" description="The office issues ID cards." />
      ) : (
        <div className="flex flex-wrap gap-4">
          {cards.map((card) => (
            <IdCard key={card.token} card={card} session={session} />
          ))}
        </div>
      )}
    </>
  );
}

async function AllCards({ session, params }: { session: Session; params: SearchParams }) {
  const { page, q, from, to, get } = readListParams(params);
  const batch = get("batch");
  const supabase = await createClient();
  let query = supabase
    .from("students")
    .select(
      `id, full_name, admission_no, enrollments!inner(batch_id, batches(name, courses(name))),
       student_cards(id, issued_on, valid_until)`,
      { count: "exact" },
    )
    .eq("status", "active")
    .eq("enrollments.status", "active")
    .is("student_cards.revoked_at", null);
  if (q) {
    query = query.or(`full_name.ilike.${likePattern(q)},admission_no.ilike.${likePattern(q)}`);
  }
  if (isUuid(batch)) query = query.eq("enrollments.batch_id", batch);
  const [batches, result, year] = await Promise.all([
    getBatchOptions(),
    query.order("full_name").order("id").range(from, to),
    supabase
      .from("academic_years")
      .select("ends_on")
      .eq("is_current", true)
      .maybeSingle()
      .then(({ data }) => data),
  ]);
  const until = {
    type: "date",
    name: "valid_until",
    label: "Valid until",
    required: true,
    defaultValue: year && year.ends_on > session.today ? year.ends_on : undefined,
  } as const;

  return (
    <>
      <PageHeader
        title="ID cards"
        description="The photo comes from the student's documents of the type Photo."
        actions={
          <>
            {isUuid(batch) && (
              <Button asChild variant="outline">
                <Link href={`/print/id-cards?batch=${batch}` as Route}>Print this batch</Link>
              </Button>
            )}
            <FormDialog
              trigger="Issue for a batch"
              title="Issue cards for a batch"
              description="Students who have a working card keep it."
              action={issueBatchCards}
              submitLabel="Issue"
              fields={[
                {
                  type: "select",
                  name: "batch_id",
                  label: "Batch",
                  required: true,
                  options: batches,
                  defaultValue: batch,
                },
                until,
              ]}
            />
          </>
        }
      />
      <ListToolbar
        action="/id-cards"
        search={{ value: q, label: "Search name or admission no." }}
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
        ]}
      />
      <DataTable
        caption="ID cards"
        rows={unwrap(result).map((row) => ({ ...row, card: row.student_cards[0] }))}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No students found" />}
        columns={[
          {
            id: "student",
            header: "Student",
            cell: (row) => (
              <Link
                href={`/students/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.full_name}
              </Link>
            ),
          },
          { id: "number", header: "Admission no.", cell: (row) => row.admission_no },
          {
            id: "batch",
            header: "Batch",
            cell: (row) =>
              row.enrollments
                .map(({ batches }) => `${batches?.courses?.name ?? ""} ${batches?.name ?? ""}`)
                .join(", "),
          },
          {
            id: "status",
            header: "Card",
            cell: (row) => (
              <StatusBadge
                status={
                  !row.card
                    ? "no_card"
                    : row.card.valid_until < session.today
                      ? "expired"
                      : "active"
                }
              />
            ),
          },
          {
            id: "until",
            header: "Valid until",
            cell: (row) => formatDate(row.card?.valid_until),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                {row.card && row.card.valid_until >= session.today ? (
                  <>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/print/id-cards?student=${row.id}` as Route}>Print</Link>
                    </Button>
                    <FormDialog
                      trigger="Block"
                      size="sm"
                      variant="outline"
                      title={`Block the card of ${row.full_name}`}
                      description="The card stops working at once. You can then issue a new one."
                      action={revokeCard}
                      submitLabel="Block"
                      fields={[
                        { type: "hidden", name: "id", value: row.card.id },
                        {
                          type: "text",
                          name: "reason",
                          label: "Reason",
                          required: true,
                          wide: true,
                        },
                      ]}
                    />
                  </>
                ) : (
                  <FormDialog
                    trigger="Issue"
                    size="sm"
                    variant="outline"
                    title={`Issue a card to ${row.full_name}`}
                    action={issueCard}
                    submitLabel="Issue"
                    fields={[{ type: "hidden", name: "student_id", value: row.id }, until]}
                  />
                )}
              </div>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/id-cards", params)}
      />
    </>
  );
}
