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
import { getCourseOptions } from "@/features/academics/options";
import { saveEnquiry } from "@/features/admissions/actions";
import { enquiryFields } from "@/features/admissions/forms";
import { getOwnerOptions } from "@/features/admissions/options";
import { ENQUIRY_STATUSES, toOptions } from "@/features/admissions/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDay, humanize } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Enquiries" };

export default async function EnquiriesPage({ searchParams }: PageProps<"/enquiries">) {
  const session = await requirePermission("enquiries.read");
  const params = await searchParams;
  const { get } = readListParams(params);
  const tab = oneOf(get("tab"), ["followups"]) ?? "all";
  const [courses, owners] = await Promise.all([
    getCourseOptions(),
    getOwnerOptions(session.instituteId),
  ]);

  return (
    <>
      <PageHeader
        title="Enquiries"
        actions={
          can(session.roles, "enquiries.manage") && (
            <FormDialog
              trigger="Add enquiry"
              title="Add an enquiry"
              action={saveEnquiry}
              fields={enquiryFields(courses, owners)}
            />
          )
        }
      />
      <LinkTabs
        label="Enquiry views"
        current={tab}
        tabs={[
          { value: "all", label: "All enquiries", href: "/enquiries" },
          { value: "followups", label: "Follow-ups due", href: "/enquiries?tab=followups" },
        ]}
      />
      {tab === "followups" ? (
        <FollowupsDue params={params} today={session.today} />
      ) : (
        <EnquiryList params={params} owners={owners} timeZone={session.timeZone} />
      )}
    </>
  );
}

type Params = Awaited<PageProps<"/enquiries">["searchParams"]>;

async function EnquiryList({
  params,
  owners,
  timeZone,
}: {
  params: Params;
  owners: { value: string; label: string }[];
  timeZone: string;
}) {
  const { page, q, from, to, get } = readListParams(params);
  const status = oneOf(get("status"), ENQUIRY_STATUSES);
  const supabase = await createClient();
  let query = supabase
    .from("enquiries")
    .select("id, prospect_name, phone, source, status, owner_id, created_at, courses(name)", {
      count: "exact",
    });
  if (q) query = query.or(`prospect_name.ilike.${likePattern(q)},phone.ilike.${likePattern(q)}`);
  if (status) query = query.eq("status", status);
  const result = await query.order("created_at", { ascending: false }).range(from, to);
  const ownerNames = new Map(owners.map(({ value, label }) => [value, label]));

  return (
    <>
      <ListToolbar
        action="/enquiries"
        search={{ value: q, label: "Search name or phone" }}
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: toOptions(ENQUIRY_STATUSES),
          },
        ]}
      />
      <DataTable
        caption="Enquiries"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No enquiries found" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/enquiries/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.prospect_name}
              </Link>
            ),
          },
          { id: "phone", header: "Phone", cell: (row) => row.phone },
          { id: "course", header: "Course", cell: (row) => row.courses?.name ?? "–" },
          { id: "source", header: "Source", cell: (row) => humanize(row.source) },
          {
            id: "owner",
            header: "Owner",
            cell: (row) => (row.owner_id && ownerNames.get(row.owner_id)) || "–",
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "created",
            header: "Received",
            cell: (row) => formatDay(row.created_at, timeZone),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/enquiries", params)}
      />
    </>
  );
}

async function FollowupsDue({ params, today }: { params: Params; today: string }) {
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .from("enquiry_followups")
    .select("id, next_follow_up_on, notes, enquiries!inner(id, prospect_name, phone, status)", {
      count: "exact",
    })
    .is("completed_at", null)
    .lte("next_follow_up_on", today)
    .not("enquiries.status", "in", "(admitted,lost)")
    .order("next_follow_up_on")
    .range(from, to);

  return (
    <>
      <DataTable
        caption="Follow-ups due"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState title="Nothing is due" description="No follow-up is due today or earlier." />
        }
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/enquiries/${row.enquiries.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.enquiries.prospect_name}
              </Link>
            ),
          },
          { id: "phone", header: "Phone", cell: (row) => row.enquiries.phone },
          {
            id: "due",
            header: "Due",
            cell: (row) => (
              <span className="flex items-center gap-2">
                {formatDate(row.next_follow_up_on)}
                {row.next_follow_up_on! < today && <StatusBadge status="overdue" />}
              </span>
            ),
          },
          {
            id: "notes",
            header: "Last note",
            cell: (row) => (
              <span className="line-clamp-2 max-w-md whitespace-normal">{row.notes}</span>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/enquiries", params)}
      />
    </>
  );
}
