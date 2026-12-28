import { isIsoDate, isUuid } from "@/lib/list-params";

const daysBefore = (day: string, days: number) =>
  new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10);

/** Reads the report filters. The last 90 days are the default. */
export function readReportFilters(get: (name: string) => string | undefined, today: string) {
  const to = get("to");
  const last = isIsoDate(to) ? to : today;
  const from = get("from");
  const first = isIsoDate(from) && from <= last ? from : daysBefore(last, 90);
  const batch = get("batch");
  return { from: first, to: last, batch: isUuid(batch) ? batch : undefined };
}
