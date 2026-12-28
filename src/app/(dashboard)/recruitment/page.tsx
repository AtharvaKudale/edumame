import type { Metadata, Route } from "next";
import Link from "next/link";

import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBranchOptions, getDepartmentOptions } from "@/features/institute/options";
import { saveOpening } from "@/features/recruitment/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Recruitment" };

export default async function RecruitmentPage({ searchParams }: PageProps<"/recruitment">) {
  await requirePermission("recruitment.manage");
  const params = await searchParams;
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const [result, branches, departments] = await Promise.all([
    supabase
      .from("job_openings")
      .select(
        "id, title, department_id, branch_id, positions, description, closes_on, status, job_applicants(stage)",
        { count: "exact" },
      )
      .order("status", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to),
    getBranchOptions(),
    getDepartmentOptions(),
  ]);
  const rows = unwrap(result);
  const fields = (row?: (typeof rows)[number]): Field[] => [
    ...(row ? [{ type: "hidden", name: "id", value: row.id } as const] : []),
    { type: "text", name: "title", label: "Job", required: true, defaultValue: row?.title },
    {
      type: "number",
      name: "positions",
      label: "Positions",
      required: true,
      min: 1,
      max: 100,
      defaultValue: row?.positions ?? 1,
    },
    {
      type: "select",
      name: "department_id",
      label: "Department",
      options: departments,
      defaultValue: row?.department_id,
    },
    {
      type: "select",
      name: "branch_id",
      label: "Branch",
      options: branches,
      defaultValue: row?.branch_id,
    },
    { type: "date", name: "closes_on", label: "Apply until", defaultValue: row?.closes_on },
    {
      type: "textarea",
      name: "description",
      label: "Description",
      defaultValue: row?.description,
    },
    ...(row
      ? [
          {
            type: "checkbox",
            name: "is_closed",
            label: "Closed",
            defaultChecked: row.status === "closed",
          } as const,
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Recruitment"
        description="Only administrators see openings and applicants."
        actions={
          <FormDialog
            trigger="New opening"
            title="New opening"
            action={saveOpening}
            fields={fields()}
          />
        }
      />
      <DataTable
        caption="Openings"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No openings yet" />}
        columns={[
          {
            id: "title",
            header: "Job",
            cell: (row) => (
              <Link
                href={`/recruitment/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          { id: "until", header: "Apply until", cell: (row) => formatDate(row.closes_on) },
          {
            id: "applicants",
            header: "Applicants",
            align: "end",
            cell: (row) => row.job_applicants.length,
          },
          {
            id: "hired",
            header: "Hired",
            align: "end",
            cell: (row) =>
              `${row.job_applicants.filter(({ stage }) => stage === "hired").length} of ${row.positions}`,
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <FormDialog
                trigger="Edit"
                size="sm"
                variant="outline"
                title="Edit opening"
                action={saveOpening}
                fields={fields(row)}
              />
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/recruitment" as Route, params)}
      />
    </>
  );
}
