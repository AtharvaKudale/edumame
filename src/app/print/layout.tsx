import { PrintButton } from "@/components/shared/print-button";
import { requireSession } from "@/lib/auth/session";

/** Documents for paper or PDF, without the menus of the portal. */
export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  return (
    <main className="mx-auto max-w-3xl space-y-6 bg-white p-6 text-black print:max-w-none print:p-0">
      <PrintButton />
      {children}
    </main>
  );
}
