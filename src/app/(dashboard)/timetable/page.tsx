import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions } from "@/features/academics/options";
import { createTimetable } from "@/features/timetable/actions";
import { WeekView } from "@/features/timetable/week-view";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import {
  isIsoDate,
  isUuid,
  oneOf,
  PAGE_SIZE,
  pageHref,
  readListParams,
  type SearchParams,
} from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Timetable" };

export default async function TimetablePage({ searchParams }: PageProps<"/timetable">) {
  const session = await requirePermission("timetable.read");
  const params = await searchParams;
  const { get } = readListParams(params);
  const isManager = can(session.roles, "timetable.manage");
  const tab = (isManager && oneOf(get("tab"), ["manage"])) || "week";
  const batches = await getBatchOptions();

  return (
    <>
      <PageHeader
        title="Timetable"
        actions={
          isManager && (
            <FormDialog
              trigger="New timetable"
              title="New timetable"
              description="It stays a draft until you publish it."
              action={createTimetable}
              submitLabel="Create"
              fields={[
                {
                  type: "select",
                  name: "batch_id",
                  label: "Batch",
                  required: true,
                  wide: true,
                  options: batches,
                },
                {
                  type: "date",
                  name: "effective_from",
                  label: "From",
                  required: true,
                  defaultValue: session.today,
                },
                { type: "date", name: "effective_to", label: "Until" },
              ]}
            />
          )
        }
      />
      {isManager && (
        <LinkTabs
          label="Timetable views"
          current={tab}
          tabs={[
            { value: "week", label: "Week", href: "/timetable" },
            { value: "manage", label: "Drafts and versions", href: "/timetable?tab=manage" },
          ]}
        />
      )}
      {tab === "manage" ? (
        <Versions params={params} />
      ) : (
        <Week
          params={params}
          batches={batches}
          instituteId={session.instituteId}
          today={session.today}
          isTeacher={session.roles.includes("teacher")}
        />
      )}
    </>
  );
}

type WeekProps = {
  params: SearchParams;
  batches: { value: string; label: string }[];
  instituteId: string;
  today: string;
  isTeacher: boolean;
};

async function Week({ params, batches, instituteId, today, isTeacher }: WeekProps) {
  const { get } = readListParams(params);
  const batch = get("batch");
  const date = get("date");
  const on = isIsoDate(date) ? date : today;
  const showAll = get("view") === "all";
  const supabase = await createClient();
  const entries = unwrap(
    await supabase.rpc("list_timetable", {
      p_institute_id: instituteId,
      p_on: on,
      p_batch_id: isUuid(batch) ? batch : undefined,
      p_mine: isTeacher && !showAll,
    }),
  );
  return (
    <>
      <ListToolbar
        action="/timetable"
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
          { type: "date", name: "date", label: "Timetable on", value: on },
          ...(isTeacher
            ? [
                {
                  type: "select" as const,
                  name: "view",
                  label: "My classes",
                  value: showAll ? "all" : undefined,
                  options: [{ value: "all", label: "Every class of my batches" }],
                },
              ]
            : []),
        ]}
      />
      <WeekView
        entries={entries.map((entry) => ({
          id: entry.entry_id,
          weekday: entry.weekday,
          startsAt: entry.starts_at,
          endsAt: entry.ends_at,
          title: entry.subject_name,
          details: [entry.batch_name, entry.teacher_name, entry.room],
        }))}
      />
    </>
  );
}

async function Versions({ params }: { params: SearchParams }) {
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .from("timetables")
    .select("id, status, effective_from, effective_to, batches(name, courses(name))", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, to);
  return (
    <>
      <DataTable
        caption="Timetables"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No timetables yet" />}
        columns={[
          {
            id: "batch",
            header: "Batch",
            cell: (row) => (
              <Link
                href={`/timetable/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.batches?.courses?.name} {row.batches?.name}
              </Link>
            ),
          },
          { id: "from", header: "From", cell: (row) => formatDate(row.effective_from) },
          { id: "to", header: "Until", cell: (row) => formatDate(row.effective_to) },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/timetable", params)}
      />
    </>
  );
}
