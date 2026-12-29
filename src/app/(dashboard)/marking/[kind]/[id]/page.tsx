import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { MarkedPaper } from "@/features/marking/marked-paper";
import type { Marking } from "@/features/marking/values";
import { requireSession } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Marks on the paper" };

export default async function MarkingPage({ params }: PageProps<"/marking/[kind]/[id]">) {
  await requireSession();
  const { kind, id } = await params;
  if (!isUuid(id) || (kind !== "submission" && kind !== "answer")) notFound();
  const target = {
    submissionId: kind === "submission" ? id : null,
    answerId: kind === "answer" ? id : null,
  };
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_marking", {
    p_submission_id: target.submissionId!,
    p_answer_id: target.answerId!,
  });
  if (!data) notFound();
  const marking = data as unknown as Marking;
  const fileUrl = `/files/${kind === "answer" ? "exam-answer" : "submission"}/${id}`;
  const back = marking.assignment_id
    ? `/assignments/${marking.assignment_id}`
    : marking.can_write
      ? `/exams/answers/${marking.attempt_id}`
      : null;

  return (
    <>
      <PageHeader
        title={marking.title}
        description={marking.student}
        actions={
          <Button asChild variant="outline">
            <a href={fileUrl}>Download file</a>
          </Button>
        }
      />
      {back && (
        <Link href={back as Route} className="text-sm text-primary hover:underline">
          Back
        </Link>
      )}
      <MarkedPaper
        {...target}
        fileUrl={fileUrl}
        canWrite={marking.can_write}
        initial={marking.pages}
      />
    </>
  );
}
