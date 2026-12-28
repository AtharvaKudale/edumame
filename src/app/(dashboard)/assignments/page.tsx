import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getBatchOptions, getClassOptions, getSubjectOptions } from "@/features/academics/options";
import { saveAssignment } from "@/features/assignments/actions";
import { assignmentFields } from "@/features/assignments/forms";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Assignments" };

export default async function AssignmentsPage({ searchParams }: PageProps<"/assignments">) {
  const session = await requirePermission("assignments.read");
  const isStudent = can(session.roles, "submissions.create");
  const canManage = can(session.roles, "assignments.manage");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const batch = get("batch");
  const [batches, subjects, classes] = await Promise.all([
    getBatchOptions(),
    getSubjectOptions(),
    canManage ? getClassOptions(false) : [],
  ]);
  const supabase = await createClient();
  let query = supabase
    .from("assignments")
    .select(
      "id, title, due_at, published_at, batch_id, subject_id, assignment_submissions(enrollment_id)",
      {
        count: "exact",
      },
    );
  if (isUuid(batch)) query = query.eq("batch_id", batch);
  const result = await query.order("due_at", { ascending: false }).range(from, to);
  const names = new Map([...batches, ...subjects].map(({ value, label }) => [value, label]));

  return (
    <>
      <PageHeader
        title="Assignments"
        actions={
          canManage && (
            <FormDialog
              trigger="Add assignment"
              title="Add an assignment"
              action={saveAssignment}
              submitLabel="Create"
              fields={assignmentFields(session.timeZone, { classes })}
            />
          )
        }
      />
      <ListToolbar
        action="/assignments"
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
        ]}
      />
      <DataTable
        caption="Assignments"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No assignments" />}
        columns={[
          {
            id: "title",
            header: "Assignment",
            cell: (row) => (
              <Link
                href={`/assignments/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          { id: "subject", header: "Subject", cell: (row) => names.get(row.subject_id) },
          { id: "batch", header: "Batch", cell: (row) => names.get(row.batch_id) },
          {
            id: "due",
            header: "Due",
            cell: (row) => formatDateTime(row.due_at, session.timeZone),
          },
          {
            id: "status",
            header: isStudent ? "My work" : "Status",
            cell: (row) => {
              const handedIn = new Set(
                row.assignment_submissions.map(({ enrollment_id }) => enrollment_id),
              ).size;
              if (isStudent) return <StatusBadge status={handedIn ? "handed_in" : "not_done"} />;
              return row.published_at ? `${handedIn} handed in` : <StatusBadge status="draft" />;
            },
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/assignments", params)}
      />
    </>
  );
}
