import "server-only";

import type { ReportFilters } from "@/features/reports/filters";
import { getReport, type ReportKey } from "@/features/reports/reports";
import type { Cell } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

const CHUNK = 1000;

/** Every row of a report up to a limit, read in parts because the API caps one answer. */
export async function loadAllRows(
  key: ReportKey,
  instituteId: string,
  filters: ReportFilters,
  limit: number,
): Promise<{ rows: Cell[][]; total: number }> {
  const supabase = await createClient();
  const report = getReport(key);
  const rows: Cell[][] = [];
  let total = 0;
  for (let start = 0; start < limit; start += CHUNK) {
    const chunk = await report.load(supabase, {
      ...filters,
      instituteId,
      range: [start, Math.min(start + CHUNK, limit) - 1],
    });
    total = chunk.total;
    rows.push(...chunk.rows);
    if (rows.length >= total || chunk.rows.length === 0) break;
  }
  return { rows, total };
}
