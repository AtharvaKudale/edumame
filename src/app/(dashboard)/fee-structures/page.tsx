import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions, getCourseOptions, getYearOptions } from "@/features/academics/options";
import { createFeeStructure } from "@/features/finance/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatMoney, sumAmounts } from "@/lib/format";
import { isUuid, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Fee structures" };

export default async function FeeStructuresPage({ searchParams }: PageProps<"/fee-structures">) {
  const session = await requirePermission("fee_structures.read");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const course = get("course");
  const [courses, years, batches] = await Promise.all([
    getCourseOptions(),
    getYearOptions(),
    getBatchOptions(),
  ]);
  const supabase = await createClient();
  let query = supabase
    .from("fee_structures")
    .select(
      "id, name, status, courses(name), batches!fee_structures_institute_id_batch_id_fkey(name), academic_years(name), fee_structure_items(amount)",
      { count: "exact" },
    );
  if (isUuid(course)) query = query.eq("course_id", course);
  const result = await query.order("created_at", { ascending: false }).range(from, to);

  return (
    <>
      <PageHeader
        title="Fee structures"
        actions={
          can(session.roles, "fee_structures.manage") && (
            <FormDialog
              trigger="New fee structure"
              title="New fee structure"
              description="Add the fee items and installments on the next page."
              action={createFeeStructure}
              submitLabel="Create"
              fields={[
                { type: "text", name: "name", label: "Name", required: true, wide: true },
                {
                  type: "select",
                  name: "course_id",
                  label: "Course",
                  required: true,
                  options: courses,
                },
                {
                  type: "select",
                  name: "academic_year_id",
                  label: "Academic year",
                  required: true,
                  options: years.options,
                  defaultValue: years.currentId,
                },
                {
                  type: "select",
                  name: "batch_id",
                  label: "Only for batch",
                  emptyLabel: "Every batch of the course",
                  options: batches,
                },
              ]}
            />
          )
        }
      />
      <ListToolbar
        action="/fee-structures"
        filters={[
          { type: "select", name: "course", label: "Course", value: course, options: courses },
        ]}
      />
      <DataTable
        caption="Fee structures"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No fee structures yet" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/fee-structures/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.name}
              </Link>
            ),
          },
          { id: "course", header: "Course", cell: (row) => row.courses?.name },
          { id: "batch", header: "Batch", cell: (row) => row.batches?.name ?? "Every batch" },
          { id: "year", header: "Year", cell: (row) => row.academic_years?.name },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "total",
            header: "Total",
            align: "end",
            cell: (row) =>
              formatMoney(
                sumAmounts(row.fee_structure_items.map(({ amount }) => amount)),
                session.currency,
              ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/fee-structures", params)}
      />
    </>
  );
}
