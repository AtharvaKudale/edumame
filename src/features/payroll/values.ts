export const PAY_METHODS = ["bank_transfer", "upi", "cheque", "cash"] as const;

/** Written when a payslip is approved. */
export type PayslipSnapshot = {
  institute: { name: string; address: string | null; phone: string | null; email: string | null };
  staff: { name: string; employee_no: string; designation: string | null };
};

/** The first days of this month and the months before it, newest first. */
export function recentMonths(today: string, count = 12): string[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 10),
  );
}

/** "2026-12-01" becomes "December 2026". */
export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}T00:00:00Z`),
  );
