import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { ReceiptSnapshot } from "@/features/finance/values";
import { requirePermission } from "@/lib/auth/session";
import { formatDate, formatDateTime, formatMoney, humanize } from "@/lib/format";
import { logoUrl } from "@/lib/files";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Receipt" };

export default async function ReceiptPage({ params }: PageProps<"/print/receipt/[id]">) {
  const session = await requirePermission("payments.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: receipt } = await supabase
    .from("receipts")
    .select("receipt_no, issued_at, snapshot, payments(status, void_reason)")
    .eq("id", id)
    .maybeSingle();
  if (!receipt) notFound();

  const details = receipt.snapshot as unknown as ReceiptSnapshot;
  const logo = logoUrl(session);
  const isVoid = receipt.payments?.status === "voided";
  const rows: [string, string][] = [
    ["Received from", `${details.student.name} (${details.student.admission_no})`],
    ["Batch", details.batch],
    ["Invoice", details.invoice_no],
    ["Paid on", formatDate(details.paid_on)],
    ["Method", humanize(details.method)],
    ...(details.reference_no ? ([["Reference", details.reference_no]] as [string, string][]) : []),
    ["Balance after this payment", formatMoney(details.balance_after, details.currency)],
    ["Recorded by", details.recorded_by ?? ""],
  ];

  return (
    <article className="space-y-6 border border-neutral-300 p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
            <img src={logo} alt="" className="mb-2 h-14 w-auto" />
          )}
          <p className="text-lg font-semibold">{details.institute.name}</p>
          <p className="text-sm whitespace-pre-line">
            {[details.institute.address, details.institute.phone, details.institute.email]
              .filter(Boolean)
              .join("\n")}
          </p>
        </div>
        <div className="text-right">
          <h1 className="text-xl font-semibold">Receipt</h1>
          <p className="text-sm">{receipt.receipt_no}</p>
          <p className="text-sm">{formatDateTime(receipt.issued_at, session.timeZone)}</p>
        </div>
      </header>
      {isVoid && (
        <p className="border-2 border-red-700 p-3 text-center font-semibold text-red-700">
          VOID: {receipt.payments?.void_reason}
        </p>
      )}
      <p className="text-3xl font-semibold tabular-nums">
        {formatMoney(details.amount, details.currency)}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-neutral-600">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-neutral-600">
        This receipt was made by a computer and needs no signature.
      </p>
    </article>
  );
}
