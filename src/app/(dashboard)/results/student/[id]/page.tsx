import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { formatPercentage } from "@/features/attendance/totals";
import { formatScore } from "@/features/exams/values";
import { ENOUGH_QUESTIONS, isWeak, WEAK_PERCENTAGE } from "@/features/progress/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDay } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Progress" };

export default async function StudentProgressPage({ params }: PageProps<"/results/student/[id]">) {
  const session = await requirePermission("results.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: student }, topics, results] = await Promise.all([
    supabase.from("students").select("full_name").eq("id", id).maybeSingle(),
    supabase.rpc("student_topics", { p_student_id: id }).then(unwrap),
    supabase
      .from("exam_results")
      .select(
        `id, total_marks, max_marks, rank, batch_rank, students, percentile, published_at,
         exams(title), enrollments!inner(student_id)`,
      )
      .eq("enrollments.student_id", id)
      .order("published_at", { ascending: false })
      .limit(100)
      .then(unwrap),
  ]);
  if (!student) notFound();
  const weak = topics.filter(isWeak);

  return (
    <>
      <PageHeader title={student.full_name} description="Progress in published exams" />
      <Link href={"/results" as Route} className="text-sm text-primary hover:underline">
        Results
      </Link>
      <Section title="Topics to work on">
        {weak.length === 0 ? (
          <p className="text-sm">
            No weak topic. A topic counts as weak below {WEAK_PERCENTAGE}% of the marks in at least{" "}
            {ENOUGH_QUESTIONS} questions.
          </p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {weak.map((row) => (
              <li key={`${row.subject_name}/${row.topic}`}>
                {row.subject_name}, {row.topic}: {formatPercentage(row.percentage)}
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="All topics">
        <DataTable
          caption="Topics"
          rows={topics}
          getRowKey={(row) => `${row.subject_name}/${row.topic}`}
          emptyState={<EmptyState title="No published results" />}
          columns={[
            { id: "subject", header: "Subject", cell: (row) => row.subject_name },
            { id: "topic", header: "Topic", cell: (row) => row.topic },
            { id: "questions", header: "Questions", align: "end", cell: (row) => row.questions },
            {
              id: "marks",
              header: "Marks",
              align: "end",
              cell: (row) => `${row.marks} of ${row.max_marks}`,
            },
            {
              id: "percentage",
              header: "Score",
              align: "end",
              cell: (row) => (
                <span className="flex items-center justify-end gap-2">
                  <span aria-hidden className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${row.percentage}%` }}
                    />
                  </span>
                  {formatPercentage(row.percentage)}
                </span>
              ),
            },
          ]}
        />
      </Section>
      <Section title="Exams">
        <DataTable
          caption="Exams"
          rows={results}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No published results" />}
          columns={[
            { id: "exam", header: "Exam", cell: (row) => row.exams?.title },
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
              id: "rank",
              header: "Rank",
              align: "end",
              cell: (row) => `${row.rank} of ${row.students}`,
            },
            {
              id: "batch",
              header: "Rank in batch",
              align: "end",
              cell: (row) => row.batch_rank,
            },
            {
              id: "percentile",
              header: "Percentile",
              align: "end",
              cell: (row) => row.percentile,
            },
          ]}
        />
        <p className="mt-3 text-xs text-muted-foreground">
          Percentile: how many of 100 students have the same or fewer marks.
        </p>
      </Section>
    </>
  );
}
