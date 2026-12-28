import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { openTicket } from "@/features/helpdesk/actions";
import {
  CATEGORY_KEYS,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type TicketCategory,
} from "@/features/helpdesk/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Helpdesk" };

export default async function HelpdeskPage({ searchParams }: PageProps<"/helpdesk">) {
  const session = await requirePermission("helpdesk.use");
  const isOffice = can(session.roles, "helpdesk.manage");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const status = oneOf(get("status"), TICKET_STATUSES);
  const category = oneOf(get("category"), CATEGORY_KEYS);
  const supabase = await createClient();
  let query = supabase
    .from("help_tickets")
    .select(
      "id, ticket_no, category, title, status, priority, author_name, assigned_name, last_reply_at",
      { count: "exact" },
    );
  if (status) query = query.eq("status", status);
  if (category) query = query.eq("category", category);
  if (q) query = query.or(`title.ilike.${likePattern(q)},ticket_no.ilike.${likePattern(q)}`);
  const result = await query
    .order("last_reply_at", { ascending: false })
    .order("id")
    .range(from, to);
  const categories = CATEGORY_KEYS.map((value) => ({ value, label: TICKET_CATEGORIES[value] }));

  return (
    <>
      <PageHeader
        title="Helpdesk"
        description={
          isOffice
            ? "Questions and problems of students, parents and staff."
            : "Ask the office. Only you and the office can read your tickets."
        }
        actions={
          <FormDialog
            trigger="Ask for help"
            title="Ask for help"
            action={openTicket}
            submitLabel="Send"
            fields={[
              {
                type: "select",
                name: "category",
                label: "About",
                required: true,
                wide: true,
                options: categories,
              },
              { type: "text", name: "title", label: "Title", required: true, wide: true },
              { type: "textarea", name: "body", label: "Text", required: true, rows: 6 },
            ]}
          />
        }
      />
      <ListToolbar
        action={"/helpdesk" as Route}
        search={{ value: q, label: "Search title or number" }}
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: TICKET_STATUSES.map((value) => ({ value, label: humanize(value) })),
          },
          {
            type: "select",
            name: "category",
            label: "About",
            value: category,
            options: categories,
          },
        ]}
      />
      <DataTable
        caption="Tickets"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No tickets" />}
        columns={[
          { id: "number", header: "Number", cell: (row) => row.ticket_no },
          {
            id: "title",
            header: "Title",
            cell: (row) => (
              <Link
                href={`/helpdesk/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          {
            id: "category",
            header: "About",
            cell: (row) => TICKET_CATEGORIES[row.category as TicketCategory],
          },
          { id: "author", header: "From", cell: (row) => row.author_name },
          { id: "assigned", header: "Answered by", cell: (row) => row.assigned_name ?? "–" },
          ...(isOffice
            ? [
                {
                  id: "priority",
                  header: "Priority",
                  cell: (row: { priority: string }) => humanize(row.priority),
                },
              ]
            : []),
          {
            id: "last",
            header: "Last activity",
            cell: (row) => formatDateTime(row.last_reply_at, session.timeZone),
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/helpdesk", params)}
      />
    </>
  );
}
