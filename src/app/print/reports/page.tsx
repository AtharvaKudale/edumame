import type { Metadata } from "next";
import { notFound } from "next/navigation";

import type { Option } from "@/components/forms/fields";
import { PrintHeader } from "@/components/shared/print-header";
import { getBatchOptions, getCourseOptions, getSubjectOptions } from "@/features/academics/options";
import { isNumeric, showCell } from "@/features/reports/cells";
import { readReportFilters } from "@/features/reports/filters";
import { loadAllRows } from "@/features/reports/load-all";
import { getReport, REPORT_KEYS } from "@/features/reports/reports";
import { requirePermission, requireSession } from "@/lib/auth/session";
import { formatDate, humanize } from "@/lib/format";
import { oneOf, readListParams } from "@/lib/list-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Report" };

// More rows than this belong in a spreadsheet, not on paper.
const MAX_ROWS = 2000;

export default async function PrintReportPage({ searchParams }: PageProps<"/print/reports">) {
  await requireSession();
  const { get } = readListParams(await searchParams);
  const key = oneOf(get("report"), REPORT_KEYS);
  if (!key) notFound();
  const report = getReport(key);
  const session = await requirePermission(report.permission);
  const filters = readReportFilters(get, session.today);
  // A filtered report names its filters, so that nobody takes a part for the whole.
  const labelOf = async (filter: "course" | "batch" | "subject", load: () => Promise<Option[]>) => {
    const value = filters[filter];
    if (!value || !report.filters.includes(filter)) return null;
    const option = (await load()).find((item) => item.value === value);
    return `${humanize(filter)}: ${option?.label ?? "not found"}`;
  };
  const [{ rows, total }, ...labels] = await Promise.all([
    loadAllRows(key, session.instituteId, filters, MAX_ROWS),
    labelOf("course", getCourseOptions),
    labelOf("batch", getBatchOptions),
    labelOf("subject", getSubjectOptions),
  ]);
  if (filters.search && report.filters.includes("student")) {
    labels.push(`Student: ${filters.search}`);
  }
  const applied = labels.filter(Boolean).join(", ");

  return (
    <article className="space-y-6">
      <style>{"@page { size: A4 landscape; margin: 12mm; }"}</style>
      <PrintHeader session={session} title={`${report.label} report`}>
        {report.filters.includes("dates") && (
          <p className="text-sm">
            {formatDate(filters.from)} to {formatDate(filters.to)}
          </p>
        )}
        {applied && <p className="text-sm">{applied}</p>}
        <p className="text-sm">Printed on {formatDate(session.today)}</p>
      </PrintHeader>
      <div className="overflow-x-auto print:overflow-visible">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-400">
              {report.columns.map((column) => (
                <th
                  key={column.header}
                  scope="col"
                  className={cn("py-2 pr-3 font-medium", isNumeric(column) && "text-right")}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((cells, index) => (
              <tr key={index} className="break-inside-avoid border-b border-neutral-200">
                {report.columns.map((column, position) => (
                  <td
                    key={column.header}
                    className={cn("py-1.5 pr-3", isNumeric(column) && "text-right tabular-nums")}
                  >
                    {showCell(cells[position], column.type, session.currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {rows.length < total
          ? `The first ${rows.length} of ${total} rows. Download the CSV for all of them.`
          : `${total} ${total === 1 ? "row" : "rows"}`}
      </p>
    </article>
  );
}
