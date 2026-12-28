import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { getTaughtSubjectOptions } from "@/features/academics/options";
import { createBank } from "@/features/exams/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Question bank" };

export default async function QuestionBanksPage({ searchParams }: PageProps<"/question-banks">) {
  const session = await requirePermission("questions.manage");
  const params = await searchParams;
  const { page, from, to } = readListParams(params);
  const subjects = await getTaughtSubjectOptions(session.roles.includes("administrator"));
  const supabase = await createClient();
  const result = await supabase
    .from("question_banks")
    .select("id, name, subjects(name), questions(count)", { count: "exact" })
    .is("questions.archived_at", null)
    .order("name")
    .range(from, to);

  return (
    <>
      <PageHeader
        title="Question bank"
        description="Questions and answer keys. Students cannot open these pages or their data."
        actions={
          <FormDialog
            trigger="Add bank"
            title="Add a question bank"
            action={createBank}
            submitLabel="Create"
            fields={[
              {
                type: "select",
                name: "subject_id",
                label: "Subject",
                required: true,
                options: subjects,
              },
              { type: "text", name: "name", label: "Name", required: true },
            ]}
          />
        }
      />
      <DataTable
        caption="Question banks"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No question banks yet" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/question-banks/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.name}
              </Link>
            ),
          },
          { id: "subject", header: "Subject", cell: (row) => row.subjects?.name },
          {
            id: "count",
            header: "Questions",
            align: "end",
            cell: (row) => row.questions[0]?.count ?? 0,
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/question-banks", params)}
      />
    </>
  );
}
