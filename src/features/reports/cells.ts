import type { ReportColumn } from "@/features/reports/reports";
import type { Cell } from "@/lib/csv";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";

/** A cell as text, the same on the page and on paper. */
export function showCell(value: Cell | undefined, type: ReportColumn["type"], currency: string) {
  if (value === null || value === undefined) return "–";
  if (type === "money") return formatMoney(value, currency);
  if (type === "date") return formatDate(String(value));
  if (type === "month") return formatMonth(String(value));
  return type === "percent" ? `${value}%` : value;
}

export const isNumeric = ({ type }: ReportColumn) =>
  type === "number" || type === "money" || type === "percent";
