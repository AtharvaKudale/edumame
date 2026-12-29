import type { Metadata } from "next";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { toOptions } from "@/features/admissions/values";
import { LEAVE_STATUSES } from "@/features/services/values";
import { cancelStaffLeave, decideStaffLeave, requestStaffLeave } from "@/features/staff/actions";
import { loadStaff } from "@/features/staff/load-staff";
import { monthOf, STAFF_LEAVE_KINDS } from "@/features/staff/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, humanize } from "@/lib/format";
import { oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff leave" };

export default async function StaffLeavePage({ searchParams }: PageProps<"/staff-leave">) {
  const session = await requirePermission("staff_leave.request");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const canDecide = can(session.roles, "staff_leave.decide");
  const status = oneOf(get("status"), LEAVE_STATUSES);
  const month = monthOf(session.today);
  const supabase = await createClient();
  let query = supabase
    .from("staff_leave_requests")
    .select("id, staff_id, kind, starts_on, ends_on, reason, status, decision_note", {
      count: "exact",
    });
  if (status) query = query.eq("status", status);
  const [result, own, summary, staff] = await Promise.all([
    query.order("starts_on", { ascending: false }).order("id").range(from, to),
    supabase
      .from("staff_profiles")
      .select("id")
      .eq("institute_id", session.instituteId)
      .eq("user_id", session.userId)
      .eq("employment_status", "active")
      .maybeSingle()
      .then(({ data }) => data),
    supabase
      .rpc("staff_attendance_summary", {
        p_institute_id: session.instituteId,
        p_from: month.from,
        p_to: month.to,
      })
      .then(unwrap),
    canDecide ? loadStaff(session) : [],
  ]);
  const names = new Map(staff.map(({ id, name }) => [id, name]));
  const mine = summary.find((row) => row.staff_id === own?.id);

  return (
    <>
      <PageHeader
        title="Staff leave"
        description={
          own
            ? "An administrator decides about each application."
            : "You can apply for leave after an administrator adds your staff record."
        }
        actions={
          own && (
            <FormDialog
              trigger="Apply for leave"
              title="Apply for leave"
              action={requestStaffLeave}
              submitLabel="Send"
              fields={[
                {
                  type: "select",
                  name: "kind",
                  label: "Type",
                  required: true,
                  wide: true,
                  options: toOptions(STAFF_LEAVE_KINDS),
                },
                {
                  type: "date",
                  name: "starts_on",
                  label: "First day",
                  required: true,
                  defaultValue: session.today,
                },
                {
                  type: "date",
                  name: "ends_on",
                  label: "Last day",
                  required: true,
                  defaultValue: session.today,
                },
                { type: "textarea", name: "reason", label: "Reason", required: true },
              ]}
            />
          )
        }
      />
      {own && (
        <Section title="My attendance this month">
          <DetailList
            items={[
              ["Present", String(mine?.present ?? 0)],
              ["Half day", String(mine?.half_day ?? 0)],
              ["Absent", String(mine?.absent ?? 0)],
              ["On leave", String(mine?.on_leave ?? 0)],
            ]}
          />
        </Section>
      )}
      <ListToolbar
        action="/staff-leave"
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: toOptions(LEAVE_STATUSES),
          },
        ]}
      />
      <DataTable
        caption="Leave applications"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No leave applications" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => names.get(row.staff_id) ?? (row.staff_id === own?.id ? "Me" : "–"),
          },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          { id: "from", header: "First day", cell: (row) => formatDate(row.starts_on) },
          { id: "to", header: "Last day", cell: (row) => formatDate(row.ends_on) },
          {
            id: "reason",
            header: "Reason",
            cell: (row) => (
              <span className="block max-w-xs break-words whitespace-normal">{row.reason}</span>
            ),
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "note",
            header: "Answer",
            cell: (row) => (
              <span className="block max-w-xs break-words whitespace-normal">
                {row.decision_note ?? "–"}
              </span>
            ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                {canDecide && row.status === "pending" && (
                  <>
                    <ActionButton
                      action={decideStaffLeave}
                      values={{ id: row.id, decision: "approved" }}
                      label="Approve"
                      variant="default"
                    />
                    <FormDialog
                      trigger="Reject"
                      size="sm"
                      variant="outline"
                      title="Reject the application"
                      action={decideStaffLeave}
                      submitLabel="Reject"
                      fields={[
                        { type: "hidden", name: "id", value: row.id },
                        { type: "hidden", name: "decision", value: "rejected" },
                        { type: "textarea", name: "note", label: "Reason", required: true },
                      ]}
                    />
                  </>
                )}
                {row.staff_id === own?.id &&
                  (row.status === "pending" ||
                    (row.status === "approved" && row.starts_on > session.today)) && (
                    <ActionButton
                      action={cancelStaffLeave}
                      values={{ id: row.id }}
                      label="Cancel"
                      confirm={{
                        title: "Cancel this application?",
                        description: "You can send a new one for the same days.",
                      }}
                    />
                  )}
              </div>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/staff-leave", params)}
      />
    </>
  );
}
