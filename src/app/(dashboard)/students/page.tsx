import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions } from "@/features/academics/options";
import { StudentQuickView } from "@/features/students/quick-view";
import { pageTitle } from "@/config/navigation";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Students" };

type Enrollment = {
  status: string;
  batches: { name: string; courses: { name: string } | null } | null;
};
const activeBatches = (enrollments: readonly Enrollment[]) =>
  enrollments
    .filter(({ status }) => status === "active")
    .map(({ batches }) => `${batches?.courses?.name ?? ""} ${batches?.name ?? ""}`.trim())
    .join(", ");

export default async function StudentsPage({ searchParams }: PageProps<"/students">) {
  const session = await requirePermission("students.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const batch = get("batch");
  const batches = await getBatchOptions();
  const supabase = await createClient();

  const select =
    "id, admission_no, full_name, status, enrollments(status, batches(name, courses(name)))";
  // An inner join leaves out students who are not in the chosen batch.
  let query = isUuid(batch)
    ? supabase
        .from("students")
        .select(`${select}, chosen:enrollments!inner(batch_id)`, { count: "exact" })
        .eq("chosen.batch_id", batch)
        .eq("chosen.status", "active")
    : supabase
        .from("students")
        .select(`${select}, chosen:enrollments(batch_id)`, { count: "exact" });
  if (q) query = query.or(`full_name.ilike.${likePattern(q)},admission_no.ilike.${likePattern(q)}`);
  const result = await query.order("full_name").range(from, to);

  return (
    <>
      <PageHeader title={pageTitle(session.roles, "/students")} />
      <ListToolbar
        action="/students"
        search={{ value: q, label: "Search name or admission no." }}
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
        ]}
      />
      <DataTable
        caption="Students"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState
            title="No students found"
            description="Students appear here when an application is admitted."
          />
        }
        columns={[
          { id: "number", header: "Admission no.", cell: (row) => row.admission_no },
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/students/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.full_name}
              </Link>
            ),
          },
          {
            id: "batches",
            header: "Active batches",
            cell: (row) => activeBatches(row.enrollments) || "–",
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "quick",
            header: "",
            align: "end",
            cell: (row) => (
              <StudentQuickView
                id={row.id}
                name={row.full_name}
                admissionNo={row.admission_no}
                batches={activeBatches(row.enrollments)}
              />
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/students", params)}
      />
    </>
  );
}
