import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { createBatch } from "@/features/academics/actions";
import { getCourseOptions, getYearOptions } from "@/features/academics/options";
import { getBranchOptions } from "@/features/institute/options";
import { pageTitle } from "@/config/navigation";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Batches" };

export default async function BatchesPage({ searchParams }: PageProps<"/batches">) {
  const session = await requirePermission("batches.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const [courses, years, branches] = await Promise.all([
    getCourseOptions(),
    getYearOptions(),
    getBranchOptions(),
  ]);
  const course = get("course");
  const year = get("year");
  const branch = get("branch");

  const supabase = await createClient();
  let query = supabase
    .from("batches")
    .select(
      "id, name, capacity, status, branch_id, courses(name), academic_years(name), enrollments(count)",
      { count: "exact" },
    )
    .eq("enrollments.status", "active");
  if (q) query = query.ilike("name", likePattern(q));
  if (isUuid(course)) query = query.eq("course_id", course);
  if (isUuid(year)) query = query.eq("academic_year_id", year);
  if (isUuid(branch)) query = query.eq("branch_id", branch);
  const result = await query.order("created_at", { ascending: false }).range(from, to);
  const showStudents = can(session.roles, "enrollments.read");

  return (
    <>
      <PageHeader
        title={pageTitle(session.roles, "/batches")}
        actions={
          can(session.roles, "batches.manage") && (
            <FormDialog
              trigger="Add batch"
              title="Add a batch"
              action={createBatch}
              fields={[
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
                { type: "text", name: "name", label: "Name", required: true },
                {
                  type: "select",
                  name: "branch_id",
                  label: "Branch",
                  options: branches,
                },
                {
                  type: "number",
                  name: "capacity",
                  label: "Capacity",
                  required: true,
                  min: 1,
                  max: 1000,
                  defaultValue: 40,
                },
              ]}
            />
          )
        }
      />
      <ListToolbar
        action="/batches"
        search={{ value: q, label: "Search batch name" }}
        filters={[
          { type: "select", name: "course", label: "Course", value: course, options: courses },
          { type: "select", name: "year", label: "Year", value: year, options: years.options },
          { type: "select", name: "branch", label: "Branch", value: branch, options: branches },
        ]}
      />
      <DataTable
        caption="Batches"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No batches found" />}
        columns={[
          {
            id: "name",
            header: "Batch",
            cell: (row) => (
              <Link
                href={`/batches/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.name}
              </Link>
            ),
          },
          { id: "course", header: "Course", cell: (row) => row.courses?.name },
          { id: "year", header: "Year", cell: (row) => row.academic_years?.name },
          {
            id: "branch",
            header: "Branch",
            cell: (row) => branches.find(({ value }) => value === row.branch_id)?.label ?? "–",
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "students",
            header: "Students",
            align: "end",
            cell: (row) =>
              showStudents && session.roles.some((role) => role !== "student" && role !== "parent")
                ? `${row.enrollments[0]?.count ?? 0} of ${row.capacity}`
                : "–",
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/batches", params)}
      />
    </>
  );
}
