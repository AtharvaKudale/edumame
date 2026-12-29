export const STAFF_ATTENDANCE = ["present", "half_day", "absent", "leave"] as const;
export const STAFF_LEAVE_KINDS = ["casual", "sick", "earned", "unpaid", "other"] as const;

/** The first and last day of the month of a date such as 2026-12-28. */
export function monthOf(date: string) {
  const [year, month] = date.split("-").map(Number) as [number, number];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = date.slice(0, 7);
  return { from: `${prefix}-01`, to: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}
