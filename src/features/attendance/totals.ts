export type AttendanceTotals = {
  classes: number | null;
  present: number | null;
  late: number | null;
  excused: number | null;
};

/** Late counts as attended, and excused classes are left out of the total. */
export function attendancePercentage(rows: readonly AttendanceTotals[]): number | null {
  let attended = 0;
  let counted = 0;
  for (const row of rows) {
    attended += (row.present ?? 0) + (row.late ?? 0);
    counted += (row.classes ?? 0) - (row.excused ?? 0);
  }
  return counted > 0 ? Math.round((attended / counted) * 1000) / 10 : null;
}

export const formatPercentage = (value: number | null) => (value === null ? "–" : `${value}%`);
