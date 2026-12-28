import { DownloadIcon, PrinterIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar, type Filter } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { getBatchOptions, getCourseOptions, getSubjectOptions } from "@/features/academics/options";
import { isNumeric, showCell } from "@/features/reports/cells";
import { readReportFilters, reportQuery } from "@/features/reports/filters";
import { ReportCharts } from "@/features/reports/report-charts";
import { getReport, REPORT_KEYS, type ReportFilter } from "@/features/reports/reports";
import { requirePermission } from "@/lib/auth/session";
import type { Cell } from "@/lib/csv";
import { oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const session = await requirePermission(
    "reports.admissions",
    "reports.attendance",
    "reports.finance",
    "reports.academics",
  );
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const allowed = REPORT_KEYS.filter((key) => can(session.roles, getReport(key).permission));
  const key = oneOf(get("report"), allowed) ?? allowed[0]!;
  const report = getReport(key);
  const filters = readReportFilters(get, session.today);
  const supabase = await createClient();
  const uses = (filter: ReportFilter) => report.filters.includes(filter);
  const [{ rows, total }, courses, batches, subjects] = await Promise.all([
    report.load(supabase, { ...filters, instituteId: session.instituteId, range: [from, to] }),
    uses("course") ? getCourseOptions() : [],
    uses("batch") ? getBatchOptions() : [],
    uses("subject") ? getSubjectOptions() : [],
  ]);
  const toolbar: Filter[] = [];
  if (uses("dates")) {
    toolbar.push(
      { type: "date", name: "from", label: "From", value: filters.from },
      { type: "date", name: "to", label: "To", value: filters.to },
    );
  }
  for (const [name, label, options] of [
    ["course", "Course", courses],
    ["batch", "Batch", batches],
    ["subject", "Subject", subjects],
  ] as const) {
    if (uses(name)) toolbar.push({ type: "select", name, label, value: filters[name], options });
  }
  const query = reportQuery(key, filters);

  return (
    <>
      <PageHeader
        title="Reports"
        actions={
          total > 0 && (
            <>
              <Button asChild variant="outline">
                <a href={`/print/reports?${query}`} target="_blank" rel="noopener">
                  <PrinterIcon aria-hidden />
                  Print or save as PDF
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={`/reports-export?${query}`}>
                  <DownloadIcon aria-hidden />
                  Download CSV
                </a>
              </Button>
            </>
          )
        }
      />
      <LinkTabs
        label="Reports"
        current={key}
        tabs={allowed.map((value) => ({
          value,
          label: getReport(value).label,
          href: `/reports?report=${value}` as Route,
        }))}
      />
      <ListToolbar
        action="/reports"
        hidden={{ report: key }}
        search={
          uses("student")
            ? { value: filters.search ?? "", label: "Student name or admission no." }
            : undefined
        }
        filters={toolbar}
      />
      <ReportCharts
        report={key}
        instituteId={session.instituteId}
        currency={session.currency}
        {...filters}
      />
      <DataTable
        caption={report.label}
        rows={rows.map((cells, index) => ({ cells, index }))}
        getRowKey={(row) => String(row.index)}
        emptyState={<EmptyState title="No records for these filters" />}
        columns={report.columns.map((column, index) => ({
          id: column.header,
          header: column.header,
          align: isNumeric(column) ? ("end" as const) : ("start" as const),
          cell: (row: { cells: Cell[] }) =>
            showCell(row.cells[index], column.type, session.currency),
        }))}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        getHref={pageHref("/reports", params)}
      />
    </>
  );
}
