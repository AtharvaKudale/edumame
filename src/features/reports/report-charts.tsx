import { TrendChart } from "@/features/reports/trend-chart";
import type { ReportKey } from "@/features/reports/reports";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMonth, sumAmounts } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type ReportChartsProps = {
  report: ReportKey;
  instituteId: string;
  currency: string;
  from: string;
  to: string;
  course?: string;
  batch?: string;
  subject?: string;
  search?: string;
};

function byMonth<Row extends { month: string }>(rows: readonly Row[], value: (row: Row) => number) {
  const months = new Map<string, number[]>();
  for (const row of rows) months.set(row.month, [...(months.get(row.month) ?? []), value(row)]);
  return [...months].map(([month, values]) => ({
    label: formatMonth(month),
    value: sumAmounts(values),
  }));
}

export async function ReportCharts({
  report,
  instituteId,
  currency,
  from,
  to,
  course,
  batch,
  subject,
  search,
}: ReportChartsProps) {
  const supabase = await createClient();
  const period = { p_institute_id: instituteId, p_from: from, p_to: to };
  if (report === "admissions") {
    const rows = unwrap(await supabase.rpc("report_enquiries", period));
    return (
      <TrendChart
        title="Enquiries by month"
        kind="bar"
        data={byMonth(rows, (row) => row.enquiries)}
      />
    );
  }
  if (report === "collections") {
    const rows = unwrap(
      await supabase.rpc("report_collections", {
        ...period,
        p_course_id: course,
        p_batch_id: batch,
      }),
    );
    return (
      <TrendChart
        title="Fees collected by month"
        kind="bar"
        unit={{ currency }}
        data={byMonth(rows, (row) => row.amount)}
      />
    );
  }
  if (report === "attendance") {
    const rows = unwrap(
      await supabase.rpc("report_attendance_days", {
        ...period,
        p_batch_id: batch,
        p_subject_id: subject,
        p_search: search,
      }),
    );
    return (
      <TrendChart
        title="Attendance by day"
        kind="line"
        unit="percent"
        data={rows
          .filter((row) => row.attended + row.absent > 0)
          .map((row) => ({
            label: formatDate(row.held_on).slice(0, 6),
            value: Math.round((row.attended / (row.attended + row.absent)) * 1000) / 10,
          }))}
      />
    );
  }
  return null;
}
