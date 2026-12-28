import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mentoring" };

export default async function MentoringPage({ searchParams }: PageProps<"/mentoring">) {
  const session = await requirePermission("mentoring.read");
  const params = await searchParams;
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const result = await supabase
    .from("student_mentors")
    .select("id, student_id, mentor_name, starts_on, students(full_name)", { count: "exact" })
    .is("ended_at", null)
    .order("starts_on", { ascending: false })
    .order("id")
    .range(from, to);

  return (
    <>
      <PageHeader
        title="Mentoring"
        description={
          can(session.roles, "mentoring.assign")
            ? "Open a student to choose the mentor."
            : "Open the student to read the notes."
        }
      />
      <DataTable
        caption="Mentors"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No mentor is chosen yet" />}
        columns={[
          {
            id: "student",
            header: "Student",
            cell: (row) => (
              <Link
                href={`/students/${row.student_id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.students?.full_name ?? "–"}
              </Link>
            ),
          },
          { id: "mentor", header: "Mentor", cell: (row) => row.mentor_name },
          { id: "since", header: "Since", cell: (row) => formatDate(row.starts_on) },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/mentoring", params)}
      />
    </>
  );
}
