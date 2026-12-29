/** These lists match the check constraints in the finance migration. */
export const PAYMENT_METHODS = ["cash", "upi", "card", "bank_transfer", "cheque"] as const;
export const ADJUSTMENT_KINDS = ["discount", "scholarship", "correction"] as const;
export const INVOICE_STATES = ["issued", "partly_paid", "overdue", "paid", "cancelled"] as const;

/** The states of a bank deposit, and the words that the pages show for them. */
export const LINE_STATUSES = ["open", "matched", "ignored"] as const;
export const LINE_LABELS = { open: "unmatched", matched: "matched", ignored: "not_a_fee" } as const;

/** Written on the receipt when the payment is recorded, and never changed. */
export type ReceiptSnapshot = {
  institute: { name: string; address: string | null; phone: string | null; email: string | null };
  student: { name: string; admission_no: string };
  batch: string;
  invoice_no: string;
  currency: string;
  amount: string;
  method: string;
  reference_no: string | null;
  paid_on: string;
  balance_after: string;
  recorded_by: string | null;
};
