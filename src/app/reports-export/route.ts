import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";

import { readReportFilters } from "@/features/reports/filters";
import { getReport, REPORT_KEYS } from "@/features/reports/reports";
import { requirePermission } from "@/lib/auth/session";
import { toCsv, type Cell } from "@/lib/csv";
import { oneOf } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const CHUNK = 1000;
const MAX_ROWS = 50_000;

/** Downloads every row of a report, with the same rights as the page. */
export async function GET(request: NextRequest) {
  const get = (name: string) => request.nextUrl.searchParams.get(name) ?? undefined;
  const key = oneOf(get("report"), REPORT_KEYS);
  if (!key) notFound();
  const report = getReport(key);
  const session = await requirePermission(report.permission);
  const filters = readReportFilters(get, session.today);
  const supabase = await createClient();

  const rows: Cell[][] = [report.columns.map(({ header }) => header)];
  for (let start = 0; start < MAX_ROWS; start += CHUNK) {
    const chunk = await report.load(supabase, {
      ...filters,
      instituteId: session.instituteId,
      range: [start, start + CHUNK - 1],
    });
    rows.push(...chunk.rows);
    if (rows.length > chunk.total || chunk.rows.length === 0) break;
  }
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${key}-${session.today}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
