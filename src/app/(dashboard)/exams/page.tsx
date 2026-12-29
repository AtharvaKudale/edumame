import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getSubjectOptions, getTaughtSubjectOptions } from "@/features/academics/options";
import { saveExam } from "@/features/exams/actions";
import { examFields } from "@/features/exams/forms";
import { examState } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Examinations" };

export default async function ExamsPage({ searchParams }: PageProps<"/exams">) {
  const session = await requirePermission("exams.read");
  const canManage = can(session.roles, "exams.manage");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const subject = get("subject");
  const [subjects, taught] = await Promise.all([
    getSubjectOptions(),
    canManage ? getTaughtSubjectOptions(session.roles.includes("administrator")) : [],
  ]);
  const names = new Map(subjects.map(({ value, label }) => [value, label]));
  const supabase = await createClient();
  let query = supabase
    .from("exams")
    .select(
      "id, title, subject_id, status, opens_at, closes_at, duration_minutes, results_published_at",
      { count: "exact" },
    );
  if (q) query = query.ilike("title", likePattern(q));
  if (isUuid(subject)) query = query.eq("subject_id", subject);
  const result = await query.order("opens_at", { ascending: false }).range(from, to);
  const now = new Date().getTime();

  return (
    <>
      <PageHeader
        title="Examinations"
        actions={
          canManage && (
            <FormDialog
              trigger="Add exam"
              title="Add an exam"
              description="Add the questions and batches on the next page."
              action={saveExam}
              submitLabel="Create"
              fields={examFields(session.timeZone, { subjects: taught })}
            />
          )
        }
      />
      <ListToolbar
        action="/exams"
        search={{ value: q, label: "Search title" }}
        filters={[
          { type: "select", name: "subject", label: "Subject", value: subject, options: subjects },
        ]}
      />
      <DataTable
        caption="Exams"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No exams" />}
        columns={[
          {
            id: "title",
            header: "Exam",
            cell: (row) => (
              <Link
                href={`/exams/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          { id: "subject", header: "Subject", cell: (row) => names.get(row.subject_id) },
          {
            id: "opens",
            header: "Opens",
            cell: (row) => formatDateTime(row.opens_at, session.timeZone),
          },
          {
            id: "closes",
            header: "Closes",
            cell: (row) => formatDateTime(row.closes_at, session.timeZone),
          },
          { id: "duration", header: "Duration", cell: (row) => `${row.duration_minutes} min` },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={examState(row, now)} />,
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/exams", params)}
      />
    </>
  );
}
