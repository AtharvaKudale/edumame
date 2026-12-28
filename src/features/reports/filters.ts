import { isIsoDate, isUuid } from "@/lib/list-params";

const daysBefore = (day: string, days: number) =>
  new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10);

export type ReportFilters = ReturnType<typeof readReportFilters>;

/** The filters as address parameters, for the download and print links. */
export function reportQuery(report: string, filters: ReportFilters): string {
  const query = new URLSearchParams({ report, from: filters.from, to: filters.to });
  for (const name of ["course", "batch", "subject"] as const) {
    const value = filters[name];
    if (value) query.set(name, value);
  }
  if (filters.search) query.set("q", filters.search);
  return query.toString();
}

/** Reads the report filters. The last 90 days are the default. */
export function readReportFilters(get: (name: string) => string | undefined, today: string) {
  const to = get("to");
  const last = isIsoDate(to) ? to : today;
  const from = get("from");
  const first = isIsoDate(from) && from <= last ? from : daysBefore(last, 90);
  const idOf = (name: string) => {
    const value = get(name);
    return isUuid(value) ? value : undefined;
  };
  return {
    from: first,
    to: last,
    course: idOf("course"),
    batch: idOf("batch"),
    subject: idOf("subject"),
    search: get("q")?.trim().slice(0, 100) || undefined,
  };
}
