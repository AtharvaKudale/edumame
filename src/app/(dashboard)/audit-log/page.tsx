import type { Metadata } from "next";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export const metadata: Metadata = { title: "Audit log" };

const HIDDEN = new Set(["id", "institute_id", "created_at", "updated_at"]);

/** Lists the changed fields of an entry, such as "status: active → disabled". */
function describeChange(before: Json, after: Json): string {
  const asRecord = (value: Json) =>
    value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const [old, now] = [asRecord(before), asRecord(after)];
  const show = (value: Json | undefined) =>
    value === null || value === undefined ? "empty" : String(value).slice(0, 60);
  return Object.keys({ ...old, ...now })
    .filter((key) => !HIDDEN.has(key) && JSON.stringify(old[key]) !== JSON.stringify(now[key]))
    .filter((key) => before || (now[key] !== null && !key.endsWith("_id")))
    .slice(0, 6)
    .map((key) =>
      before && after
        ? `${key}: ${show(old[key])} → ${show(now[key])}`
        : `${key}: ${show(now[key] ?? old[key])}`,
    )
    .join("; ");
}

export default async function AuditLogPage({ searchParams }: PageProps<"/audit-log">) {
  const session = await requirePermission("audit.read");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, action, entity_type, before, after, occurred_at, profiles(full_name, email)", {
      count: "exact",
    })
    .eq("institute_id", session.instituteId);
  const type = get("type");
  if (type) query = query.eq("entity_type", type);
  const result = await query.order("id", { ascending: false }).range(from, to);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Sensitive changes, newest first. Nobody can edit or delete an entry."
      />
      <ListToolbar
        action="/audit-log"
        filters={[
          {
            type: "select",
            name: "type",
            label: "Record",
            value: type,
            options: [
              "institutes",
              "institute_settings",
              "institute_memberships",
              "membership_roles",
              "staff_profiles",
              "students",
              "enrollments",
              "admission_applications",
              "attendance_corrections",
              "student_invoices",
              "payments",
              "fee_adjustments",
              "exams",
              "exam_results",
            ].map((value) => ({ value, label: humanize(value) })),
          },
        ]}
      />
      <DataTable
        caption="Audit entries"
        rows={unwrap(result)}
        getRowKey={(row) => String(row.id)}
        emptyState={<EmptyState title="No entries" />}
        columns={[
          {
            id: "time",
            header: "Time",
            cell: (row) => formatDateTime(row.occurred_at, session.timeZone),
          },
          {
            id: "actor",
            header: "Person",
            cell: (row) => row.profiles?.full_name || row.profiles?.email || "System",
          },
          { id: "action", header: "Action", cell: (row) => humanize(row.action) },
          { id: "record", header: "Record", cell: (row) => humanize(row.entity_type) },
          {
            id: "change",
            header: "Change",
            cell: (row) => (
              <span className="block max-w-xl text-xs whitespace-normal">
                {describeChange(row.before, row.after)}
              </span>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/audit-log", params)}
      />
    </>
  );
}
