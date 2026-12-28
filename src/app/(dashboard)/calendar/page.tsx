import type { Metadata } from "next";

import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { saveEvent } from "@/features/calendar/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, humanize } from "@/lib/format";
import { isIsoDate, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const metadata: Metadata = { title: "Calendar" };

const KINDS = ["holiday", "exam", "event"] as const;
type Event = Database["public"]["Tables"]["academic_events"]["Row"];

const eventFields = (event?: Event): Field[] => [
  ...(event ? [{ type: "hidden", name: "id", value: event.id } as const] : []),
  {
    type: "text",
    name: "title",
    label: "Title",
    required: true,
    wide: true,
    defaultValue: event?.title,
  },
  {
    type: "select",
    name: "kind",
    label: "Type",
    required: true,
    hint: "No attendance is taken on a holiday.",
    options: KINDS.map((value) => ({ value, label: humanize(value) })),
    defaultValue: event?.kind ?? "event",
  },
  {
    type: "select",
    name: "audience",
    label: "Visible to",
    required: true,
    options: [
      { value: "everyone", label: "Everyone" },
      { value: "staff", label: "Staff only" },
    ],
    defaultValue: event?.audience ?? "everyone",
  },
  {
    type: "date",
    name: "starts_on",
    label: "First day",
    required: true,
    defaultValue: event?.starts_on,
  },
  {
    type: "date",
    name: "ends_on",
    label: "Last day",
    required: true,
    defaultValue: event?.ends_on,
  },
  { type: "textarea", name: "description", label: "Details", defaultValue: event?.description },
  {
    type: "checkbox",
    name: "is_published",
    label: "Published",
    defaultChecked: event ? event.published_at !== null : true,
  },
];

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const session = await requirePermission("calendar.read");
  const isManager = can(session.roles, "calendar.manage");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const kind = oneOf(get("kind"), KINDS);
  const since = get("from");
  const start = isIsoDate(since) ? since : session.today;

  const supabase = await createClient();
  let query = supabase
    .from("academic_events")
    .select("*", { count: "exact" })
    .gte("ends_on", start);
  if (kind) query = query.eq("kind", kind);
  const result = await query.order("starts_on").range(from, to);

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Holidays, exams and events."
        actions={
          isManager && (
            <FormDialog
              trigger="Add event"
              title="Add an event"
              action={saveEvent}
              fields={eventFields()}
            />
          )
        }
      />
      <ListToolbar
        action="/calendar"
        filters={[
          {
            type: "select",
            name: "kind",
            label: "Type",
            value: kind,
            options: KINDS.map((value) => ({ value, label: humanize(value) })),
          },
          { type: "date", name: "from", label: "From", value: start },
        ]}
      />
      <DataTable
        caption="Events"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No events" />}
        columns={[
          {
            id: "dates",
            header: "Dates",
            cell: (row) =>
              row.starts_on === row.ends_on
                ? formatDate(row.starts_on)
                : `${formatDate(row.starts_on)} to ${formatDate(row.ends_on)}`,
          },
          {
            id: "title",
            header: "Event",
            cell: (row) => (
              <span className="block max-w-md whitespace-normal">
                <span className="font-medium">{row.title}</span>
                {row.description && (
                  <span className="block text-xs text-muted-foreground">{row.description}</span>
                )}
              </span>
            ),
          },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          ...(isManager
            ? [
                {
                  id: "status",
                  header: "Status",
                  cell: (row: Event) => (
                    <StatusBadge status={row.published_at ? "published" : "draft"} />
                  ),
                },
                {
                  id: "actions",
                  header: "Actions",
                  align: "end" as const,
                  cell: (row: Event) => (
                    <FormDialog
                      trigger="Edit"
                      size="sm"
                      variant="outline"
                      title="Edit event"
                      action={saveEvent}
                      fields={eventFields(row)}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/calendar", params)}
      />
    </>
  );
}
