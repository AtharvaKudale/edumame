import type { Metadata } from "next";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { toOptions } from "@/features/admissions/values";
import { cancelLeave, decideLeave, requestLeave } from "@/features/services/actions";
import { LEAVE_STATUSES } from "@/features/services/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Leave" };

export default async function LeavePage({ searchParams }: PageProps<"/leave">) {
  const session = await requirePermission("leave.read");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const canDecide = can(session.roles, "leave.decide");
  const canRequest = can(session.roles, "leave.request");
  const status = oneOf(get("status"), LEAVE_STATUSES);
  const supabase = await createClient();
  let query = supabase
    .from("leave_requests")
    .select("id, starts_on, ends_on, reason, status, decision_note, students(full_name)", {
      count: "exact",
    });
  if (status) query = query.eq("status", status);
  const [result, children] = await Promise.all([
    query.order("starts_on", { ascending: false }).order("id").range(from, to),
    canRequest
      ? supabase
          .from("students")
          .select("id, full_name")
          .eq("status", "active")
          .order("full_name")
          .then(unwrap)
      : [],
  ]);

  return (
    <>
      <PageHeader
        title="Leave"
        description={
          canDecide
            ? "Students on approved leave are preselected as excused when you take attendance."
            : "The teacher or the office decides about each application."
        }
        actions={
          canRequest &&
          children.length > 0 && (
            <FormDialog
              trigger="Apply for leave"
              title="Apply for leave"
              action={requestLeave}
              submitLabel="Send"
              fields={[
                {
                  type: "select",
                  name: "student_id",
                  label: "Student",
                  required: true,
                  wide: true,
                  options: children.map(({ id, full_name }) => ({ value: id, label: full_name })),
                  defaultValue: children.length === 1 ? children[0]!.id : undefined,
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
      <ListToolbar
        action="/leave"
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
          { id: "student", header: "Student", cell: (row) => row.students?.full_name },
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
                      action={decideLeave}
                      values={{ id: row.id, decision: "approved" }}
                      label="Approve"
                      variant="default"
                    />
                    <FormDialog
                      trigger="Reject"
                      size="sm"
                      variant="outline"
                      title="Reject the application"
                      action={decideLeave}
                      submitLabel="Reject"
                      fields={[
                        { type: "hidden", name: "id", value: row.id },
                        { type: "hidden", name: "decision", value: "rejected" },
                        { type: "textarea", name: "note", label: "Reason", required: true },
                      ]}
                    />
                  </>
                )}
                {canRequest &&
                  (row.status === "pending" ||
                    (row.status === "approved" && row.starts_on > session.today)) && (
                    <ActionButton
                      action={cancelLeave}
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
        getHref={pageHref("/leave", params)}
      />
    </>
  );
}
