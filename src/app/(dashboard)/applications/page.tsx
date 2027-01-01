import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getCourseOptions, getYearOptions } from "@/features/academics/options";
import { saveApplication } from "@/features/admissions/actions";
import { applicationFields } from "@/features/admissions/forms";
import { APPLICATION_STATUSES, toOptions } from "@/features/admissions/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDay } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Applications" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const session = await requirePermission("applications.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const status = oneOf(get("status"), APPLICATION_STATUSES);
  const [courses, years] = await Promise.all([getCourseOptions(), getYearOptions()]);
  const supabase = await createClient();
  let query = supabase
    .from("admission_applications")
    .select(
      "id, application_no, applicant_name, guardian_phone, status, created_at, courses(name)",
      {
        count: "exact",
      },
    );
  if (q) {
    query = query.or(
      `applicant_name.ilike.${likePattern(q)},guardian_phone.ilike.${likePattern(q)}`,
    );
  }
  if (status) query = query.eq("status", status);
  const result = await query.order("created_at", { ascending: false }).range(from, to);

  return (
    <>
      <PageHeader
        title="Applications"
        actions={
          can(session.roles, "applications.manage") && (
            <FormDialog
              trigger="Add application"
              title="Add an application"
              action={saveApplication}
              submitLabel="Create"
              fields={applicationFields(courses, years.options, {
                academic_year_id: years.currentId,
              })}
            />
          )
        }
      />
      <ListToolbar
        action="/applications"
        search={{ value: q, label: "Search name or guardian phone" }}
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: toOptions(APPLICATION_STATUSES),
          },
        ]}
      />
      <DataTable
        caption="Applications"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No applications found" />}
        columns={[
          { id: "number", header: "Number", cell: (row) => row.application_no },
          {
            id: "name",
            header: "Applicant",
            cell: (row) => (
              <Link
                href={`/applications/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.applicant_name}
              </Link>
            ),
          },
          { id: "course", header: "Course", cell: (row) => row.courses?.name },
          { id: "phone", header: "Guardian phone", cell: (row) => row.guardian_phone },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "created",
            header: "Received",
            cell: (row) => formatDay(row.created_at, session.timeZone),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/applications", params)}
      />
    </>
  );
}
