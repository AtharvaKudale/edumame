import { DownloadIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar, type Filter } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { getBatchOptions } from "@/features/academics/options";
import { readReportFilters } from "@/features/reports/filters";
import { ReportCharts } from "@/features/reports/report-charts";
import { getReport, REPORT_KEYS, type ReportColumn } from "@/features/reports/reports";
import { requirePermission } from "@/lib/auth/session";
import type { Cell } from "@/lib/csv";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import { oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

function showCell(value: Cell | undefined, type: ReportColumn["type"], currency: string) {
  if (value === null || value === undefined) return "–";
  if (type === "money") return formatMoney(value, currency);
  if (type === "date") return formatDate(String(value));
  if (type === "month") return formatMonth(String(value));
  return type === "percent" ? `${value}%` : value;
}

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
  const [{ rows, total }, batches] = await Promise.all([
    report.load(supabase, { ...filters, instituteId: session.instituteId, range: [from, to] }),
    report.usesBatch ? getBatchOptions() : [],
  ]);
  const toolbar: Filter[] = [];
  if (report.usesDates) {
    toolbar.push(
      { type: "date", name: "from", label: "From", value: filters.from },
      { type: "date", name: "to", label: "To", value: filters.to },
    );
  }
  if (report.usesBatch) {
    toolbar.push({
      type: "select",
      name: "batch",
      label: "Batch",
      value: filters.batch,
      options: batches,
    });
  }
  const download = new URLSearchParams({ report: key, from: filters.from, to: filters.to });
  if (filters.batch) download.set("batch", filters.batch);

  return (
    <>
      <PageHeader
        title="Reports"
        actions={
          total > 0 && (
            <Button asChild variant="outline">
              <a href={`/reports-export?${download}`}>
                <DownloadIcon aria-hidden />
                Download CSV
              </a>
            </Button>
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
      <ListToolbar action="/reports" hidden={{ report: key }} filters={toolbar} />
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
          align:
            column.type && column.type !== "date" && column.type !== "month"
              ? ("end" as const)
              : ("start" as const),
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
