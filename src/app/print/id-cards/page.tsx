import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/empty-state";
import { IdCard } from "@/features/services/id-card";
import { loadCards } from "@/features/services/load-cards";
import { requirePermission } from "@/lib/auth/session";
import { isUuid, readListParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "ID cards" };

export default async function PrintCardsPage({ searchParams }: PageProps<"/print/id-cards">) {
  const session = await requirePermission("student_cards.read");
  const { get } = readListParams(await searchParams);
  const batchId = get("batch");
  const studentId = get("student");
  if (!isUuid(batchId) && !isUuid(studentId)) notFound();
  const cards = await loadCards(session.today, {
    batchId: isUuid(batchId) ? batchId : undefined,
    studentId: isUuid(studentId) ? studentId : undefined,
  });
  if (cards.length === 0) {
    return <EmptyState title="No working cards" description="Issue the cards first." />;
  }
  return (
    <>
      <h1 className="sr-only">ID cards</h1>
      <div className="flex flex-wrap gap-4">
        {cards.map((card) => (
          <IdCard key={card.token} card={card} session={session} />
        ))}
      </div>
    </>
  );
}
