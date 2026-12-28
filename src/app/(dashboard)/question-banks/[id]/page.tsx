import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { archiveQuestion, saveQuestion } from "@/features/exams/actions";
import { questionFields } from "@/features/exams/forms";
import { QUESTION_KINDS, type QuestionKind } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { Route } from "next";

export const metadata: Metadata = { title: "Questions" };

const familyOf = (kind: string) =>
  kind === "true_false" ? kind : kind === "single" || kind === "multiple" ? "choice" : "written";

export default async function QuestionBankPage({
  params,
  searchParams,
}: PageProps<"/question-banks/[id]">) {
  await requirePermission("questions.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const query = await searchParams;
  const { page, q, from, to } = readListParams(query);
  const supabase = await createClient();
  const { data: bank } = await supabase
    .from("question_banks")
    .select("id, name, subjects(name)")
    .eq("id", id)
    .maybeSingle();
  if (!bank) notFound();

  let request = supabase
    .from("questions")
    .select(
      `id, kind, prompt, topic, default_marks, question_options(id, body, position),
       question_answer_keys(correct_option_ids, model_answer, explanation)`,
      { count: "exact" },
    )
    .eq("bank_id", id)
    .is("archived_at", null);
  if (q) request = request.or(`prompt.ilike.${likePattern(q)},topic.ilike.${likePattern(q)}`);
  const result = await request
    .order("created_at", { ascending: false })
    .order("position", { referencedTable: "question_options" })
    .range(from, to);
  const rows = unwrap(result).map((row) => {
    const key = [row.question_answer_keys].flat()[0];
    return {
      ...row,
      model_answer: key?.model_answer ?? null,
      explanation: key?.explanation ?? null,
      options: row.question_options.map((option) => ({
        body: option.body,
        isCorrect: key?.correct_option_ids.includes(option.id) ?? false,
      })),
    };
  });
  const path = `/question-banks/${id}`;

  return (
    <>
      <PageHeader
        title={bank.name}
        description={bank.subjects?.name}
        actions={
          <>
            <FormDialog
              trigger="Add choice question"
              title="Add a choice question"
              action={saveQuestion}
              fields={questionFields(id, "choice")}
            />
            <FormDialog
              trigger="Add true or false"
              variant="outline"
              title="Add a true or false question"
              action={saveQuestion}
              fields={questionFields(id, "true_false")}
            />
            <FormDialog
              trigger="Add written question"
              variant="outline"
              title="Add a written question"
              action={saveQuestion}
              fields={questionFields(id, "written")}
            />
          </>
        }
      />
      <ListToolbar
        action={path as Route}
        search={{ value: q, label: "Search question or topic" }}
      />
      <DataTable
        caption="Questions"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No questions found" />}
        columns={[
          {
            id: "prompt",
            header: "Question",
            cell: (row) => (
              <div className="max-w-xl space-y-1 whitespace-normal">
                <p className="line-clamp-3">{row.prompt}</p>
                <ul className="text-xs text-muted-foreground">
                  {row.options.map((option) => (
                    <li key={option.body}>
                      {option.isCorrect ? "✓ " : "– "}
                      {option.body}
                      {option.isCorrect && <span className="sr-only"> (correct)</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ),
          },
          {
            id: "kind",
            header: "Type",
            cell: (row) => QUESTION_KINDS[row.kind as QuestionKind],
          },
          { id: "topic", header: "Topic", cell: (row) => row.topic ?? "–" },
          { id: "marks", header: "Marks", align: "end", cell: (row) => row.default_marks },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                <FormDialog
                  trigger="Edit"
                  size="sm"
                  variant="outline"
                  title="Edit question"
                  description="If a published exam uses it, that exam keeps the old version."
                  action={saveQuestion}
                  fields={questionFields(id, familyOf(row.kind), row)}
                />
                <ActionButton
                  action={archiveQuestion}
                  values={{ id: row.id }}
                  label="Archive"
                  confirm={{
                    title: "Archive this question?",
                    description: "It can no longer be added to exams. Past exams keep it.",
                  }}
                />
              </div>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref(path, query)}
      />
    </>
  );
}
