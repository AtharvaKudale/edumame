import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { OptionList } from "@/features/exams/option-list";
import { QuestionImage } from "@/features/exams/question-image";
import type { ReviewItem } from "@/features/exams/values";
import { requirePermission } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Marked paper" };

export default async function MarkedPaperPage({ params }: PageProps<"/results/[id]">) {
  await requirePermission("exams.attempt");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_attempt_review", { p_attempt_id: id });
  if (error || !data) notFound();
  const items = data as unknown as ReviewItem[];

  return (
    <>
      <PageHeader title="Marked paper" />
      {items.map((item, index) => (
        <Section
          key={index}
          title={`Question ${index + 1}: ${item.marks ?? 0} of ${item.max_marks}`}
        >
          <div className="space-y-3 text-sm">
            <p className="font-medium whitespace-pre-wrap">{item.prompt}</p>
            {item.image_question_id && (
              <QuestionImage questionId={item.image_question_id} number={index + 1} />
            )}
            <OptionList options={item.options} />
            {item.has_file && (
              <Link
                href={`/marking/answer/${item.answer_id}` as Route}
                className="block text-primary hover:underline"
              >
                See the marks on your handwritten answer
              </Link>
            )}
            {item.options.length === 0 && (item.answer_text || !item.has_file) && (
              <p className="rounded-md bg-muted p-3 whitespace-pre-wrap">
                {item.answer_text || "No answer"}
              </p>
            )}
            {item.model_answer && <p>Model answer: {item.model_answer}</p>}
            {item.explanation && <p>Explanation: {item.explanation}</p>}
            {item.feedback && <p>Feedback: {item.feedback}</p>}
          </div>
        </Section>
      ))}
    </>
  );
}
