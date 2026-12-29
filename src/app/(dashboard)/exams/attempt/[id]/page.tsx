import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { ExamRunner } from "@/features/exams/exam-runner";
import type { Paper } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Exam" };

export default async function AttemptPage({ params }: PageProps<"/exams/attempt/[id]">) {
  const session = await requirePermission("exams.attempt");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: attempt } = await supabase
    .from("exam_attempts")
    .select("exam_id")
    .eq("id", id)
    .maybeSingle();
  if (!attempt) notFound();
  const { data, error } = await supabase.rpc("get_attempt_paper", { p_attempt_id: id });
  // The attempt is over, so the exam page shows where it stands.
  if (error || !data) redirect(`/exams/${attempt.exam_id}` as Route);
  const paper = data as unknown as Paper;

  return (
    <>
      <PageHeader title={paper.title} />
      <ExamRunner
        key={paper.section?.id}
        paper={paper}
        examId={attempt.exam_id}
        instituteId={session.instituteId}
      />
    </>
  );
}
