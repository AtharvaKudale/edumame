import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/empty-state";
import { AnswerSheet } from "@/features/exams/omr/answer-sheet";
import { layoutSheets } from "@/features/exams/omr/layout";
import { loadSheets } from "@/features/exams/omr/load-sheets";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Answer sheets" };

export default async function PrintSheetsPage({
  params,
  searchParams,
}: PageProps<"/print/answer-sheets/[id]">) {
  const session = await requirePermission("exams.evaluate");
  const { id } = await params;
  const { batch } = await searchParams;
  const sheets = await loadSheets(id);
  if (!sheets) notFound();
  const pages = layoutSheets(sheets.questions);
  const students = sheets.students.filter(({ batch_id }) => batch_id === batch);
  if (pages.length === 0 || students.length === 0) return <EmptyState title="No sheets to print" />;

  return (
    <>
      <h1 className="sr-only">Answer sheets</h1>
      {/* The sheet has its own margins. */}
      <style>{"@page { size: A4; margin: 0 }"}</style>
      <div className="space-y-6 print:space-y-0">
        {students.flatMap((student) =>
          pages.map((rows, index) => (
            <div
              key={`${student.enrollment_id}/${index}`}
              className="border border-neutral-300 print:h-[296mm] print:w-[210mm] print:break-after-page print:overflow-hidden print:border-0"
            >
              <AnswerSheet
                code={{ examId: id, enrollmentId: student.enrollment_id, page: index + 1 }}
                pages={pages.length}
                rows={rows}
                institute={session.instituteName}
                exam={sheets.title}
                student={{
                  name: student.name,
                  admissionNo: student.admission_no,
                  batch: student.batch,
                }}
              />
            </div>
          )),
        )}
      </div>
    </>
  );
}
