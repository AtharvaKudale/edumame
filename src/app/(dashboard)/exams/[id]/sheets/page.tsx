import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { loadSheets } from "@/features/exams/omr/load-sheets";
import { SheetReader } from "@/features/exams/omr/sheet-reader";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Answer sheets" };

export default async function AnswerSheetsPage({ params }: PageProps<"/exams/[id]/sheets">) {
  await requirePermission("exams.evaluate");
  const { id } = await params;
  const sheets = await loadSheets(id);
  if (!sheets) notFound();
  const { questions, students } = sheets;
  const batches = [...new Map(students.map((student) => [student.batch_id, student.batch]))];

  return (
    <>
      <PageHeader title="Answer sheets" description={sheets.title} />
      <Link href={`/exams/${id}` as Route} className="text-sm text-primary hover:underline">
        Back to the exam
      </Link>
      {questions.length === 0 ? (
        <EmptyState
          title="No sheets needed"
          description="This exam has no choice questions. Enter the marks under Students."
        />
      ) : (
        <>
          <Section title="1. Print">
            <div className="space-y-3 text-sm">
              <p>
                Each student gets a sheet with their own code. Print at 100% on A4, black on white.
              </p>
              <div className="flex flex-wrap gap-2">
                {batches.map(([batchId, name]) => (
                  <Button key={batchId} asChild size="sm" variant="outline">
                    <Link href={`/print/answer-sheets/${id}?batch=${batchId}` as Route}>
                      Print sheets for {name}
                    </Link>
                  </Button>
                ))}
              </div>
            </div>
          </Section>
          {sheets.is_open && (
            <Section title="2. Read the filled sheets">
              <SheetReader
                examId={id}
                questions={questions}
                students={students.map(({ enrollment_id, name }) => ({ enrollment_id, name }))}
              />
            </Section>
          )}
        </>
      )}
      <Section title="Students">
        <DataTable
          caption="Students"
          rows={students}
          getRowKey={(row) => row.enrollment_id}
          emptyState={<EmptyState title="No students" />}
          columns={[
            { id: "student", header: "Student", cell: (row) => row.name },
            { id: "batch", header: "Batch", cell: (row) => row.batch },
            {
              id: "read",
              header: "Answers read",
              cell: (row) => `${row.read} of ${questions.length}`,
            },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) =>
                row.attempt_id && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/exams/answers/${row.attempt_id}` as Route}>Open</Link>
                  </Button>
                ),
            },
          ]}
        />
      </Section>
    </>
  );
}
