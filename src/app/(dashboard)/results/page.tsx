import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions, getSubjectOptions } from "@/features/academics/options";
import { formatScore } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDay } from "@/lib/format";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ searchParams }: PageProps<"/results">) {
  const session = await requirePermission("results.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const batch = get("batch");
  const subject = get("subject");
  const [batches, subjects] = await Promise.all([getBatchOptions(), getSubjectOptions()]);
  const supabase = await createClient();
  let query = supabase.from("exam_results").select(
    `id, total_marks, max_marks, is_passed, rank, students, percentile, published_at, exams!inner(title, subject_id),
       enrollments!inner(batch_id, students!inner(id, full_name))`,
    { count: "exact" },
  );
  if (q) query = query.ilike("enrollments.students.full_name", likePattern(q));
  if (isUuid(batch)) query = query.eq("enrollments.batch_id", batch);
  if (isUuid(subject)) query = query.eq("exams.subject_id", subject);
  const result = await query.order("published_at", { ascending: false }).range(from, to);
  const names = new Map(subjects.map(({ value, label }) => [value, label]));

  return (
    <>
      <PageHeader title="Results" description="Published results. The best attempt counts." />
      <ListToolbar
        action="/results"
        search={{ value: q, label: "Search student" }}
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
          { type: "select", name: "subject", label: "Subject", value: subject, options: subjects },
        ]}
      />
      <DataTable
        caption="Results"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No published results" />}
        columns={[
          {
            id: "student",
            header: "Student",
            cell: (row) => (
              <Link
                href={`/print/results/${row.enrollments.students.id}` as Route}
                className="text-primary hover:underline"
              >
                {row.enrollments.students.full_name}
              </Link>
            ),
          },
          { id: "exam", header: "Exam", cell: (row) => row.exams.title },
          { id: "subject", header: "Subject", cell: (row) => names.get(row.exams.subject_id) },
          {
            id: "date",
            header: "Published",
            cell: (row) => formatDay(row.published_at, session.timeZone),
          },
          {
            id: "marks",
            header: "Marks",
            align: "end",
            cell: (row) => formatScore(row.total_marks, row.max_marks),
          },
          {
            id: "result",
            header: "Result",
            cell: (row) => (row.is_passed ? "Passed" : "Not passed"),
          },
          {
            id: "rank",
            header: "Rank",
            align: "end",
            cell: (row) => `${row.rank} of ${row.students}`,
          },
          {
            id: "percentile",
            header: "Percentile",
            align: "end",
            cell: (row) => row.percentile,
          },
          {
            id: "progress",
            header: "Progress",
            cell: (row) => (
              <Link
                href={`/results/student/${row.enrollments.students.id}` as Route}
                className="text-primary hover:underline"
              >
                Topics<span className="sr-only"> of {row.enrollments.students.full_name}</span>
              </Link>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/results", params)}
      />
    </>
  );
}
