import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PrintHeader } from "@/components/shared/print-header";
import { formatScore } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDay } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Result sheet" };

export default async function ResultSheetPage({ params }: PageProps<"/print/results/[id]">) {
  const session = await requirePermission("results.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: student }, results, subjects] = await Promise.all([
    supabase.from("students").select("full_name, admission_no").eq("id", id).maybeSingle(),
    supabase
      .from("exam_results")
      .select(
        "id, total_marks, max_marks, is_passed, published_at, exams(title, subject_id), enrollments!inner(student_id, batches(name, courses(name)))",
      )
      .eq("enrollments.student_id", id)
      .order("published_at")
      .then(unwrap),
    supabase.from("subjects").select("id, name").then(unwrap),
  ]);
  if (!student) notFound();
  const names = new Map(subjects.map((subject) => [subject.id, subject.name]));

  return (
    <article className="space-y-6 border border-neutral-300 p-8">
      <PrintHeader session={session} title="Result sheet">
        <p className="text-sm">
          {student.full_name} ({student.admission_no})
        </p>
        <p className="text-sm">Printed on {formatDate(session.today)}</p>
      </PrintHeader>
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-neutral-400">
              {["Exam", "Subject", "Batch", "Date", "Marks", "Result"].map((heading) => (
                <th key={heading} scope="col" className="py-2 pr-3 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.map((row) => (
              <tr key={row.id} className="border-b border-neutral-200">
                <td className="py-2 pr-3">{row.exams?.title}</td>
                <td className="py-2 pr-3">{names.get(row.exams?.subject_id ?? "")}</td>
                <td className="py-2 pr-3">
                  {row.enrollments.batches?.courses?.name} {row.enrollments.batches?.name}
                </td>
                <td className="py-2 pr-3">{formatDay(row.published_at, session.timeZone)}</td>
                <td className="py-2 pr-3 tabular-nums">
                  {formatScore(row.total_marks, row.max_marks)}
                </td>
                <td className="py-2">{row.is_passed ? "Passed" : "Not passed"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {results.length === 0 && <p className="text-sm">No published results.</p>}
    </article>
  );
}
