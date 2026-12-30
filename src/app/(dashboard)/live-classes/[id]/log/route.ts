import { requirePermission } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

/** The log of a live class as a table file. The database returns rows only to the people who run the class. */
export async function GET(_request: Request, context: RouteContext<"/live-classes/[id]/log">) {
  const { id } = await context.params;
  const session = await requirePermission("live_classes.manage");
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("live_class_log", { p_id: id });
  if (!data?.length) return new Response("Not found", { status: 404 });
  const time = (value: string | null) => (value ? formatDateTime(value, session.timeZone) : "");
  const csv = toCsv([
    [
      "Admission number",
      "Student",
      "Joined",
      "Left",
      "Times joined",
      "Minutes",
      "Minutes in front",
    ],
    ...data.map((row) => [
      row.admission_no,
      row.student_name,
      time(row.first_joined_at),
      time(row.last_left_at),
      row.stays,
      Number(row.minutes),
      Number(row.active_minutes),
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="live-class-log.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
