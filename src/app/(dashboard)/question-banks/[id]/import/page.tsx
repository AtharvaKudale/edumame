import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { ImportQuestions } from "@/features/exams/import/import-questions";
import { requirePermission } from "@/lib/auth/session";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportQuestionsPage({
  params,
}: PageProps<"/question-banks/[id]/import">) {
  await requirePermission("questions.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: bank } = await supabase
    .from("question_banks")
    .select("name")
    .eq("id", id)
    .maybeSingle();
  if (!bank) notFound();
  return (
    <>
      <PageHeader title="Import questions" description={`Into ${bank.name}`} />
      <ImportQuestions bankId={id} />
    </>
  );
}
