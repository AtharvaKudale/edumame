import type { Metadata } from "next";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { ROLE_LABELS, isRole } from "@/config/roles";
import { getBranchOptions, getDepartmentOptions } from "@/features/institute/options";
import { saveStaff } from "@/features/users/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { isUuid, likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const session = await requirePermission("staff.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const branch = get("branch");
  const department = get("department");
  const [branches, departments] = await Promise.all([getBranchOptions(), getDepartmentOptions()]);
  const supabase = await createClient();
  let query = supabase
    .from("institute_memberships")
    .select(
      `id, status, profiles!inner(full_name, email, phone), membership_roles!inner(role_key),
       staff_profiles(employee_no, designation, joined_on, left_on, employment_status, branch_id, department_id)`,
      { count: "exact" },
    )
    .eq("institute_id", session.instituteId)
    .in("membership_roles.role_key", ["administrator", "admission_staff", "accountant", "teacher"]);
  if (q) {
    query = query.or(`full_name.ilike.${likePattern(q)},email.ilike.${likePattern(q)}`, {
      referencedTable: "profiles",
    });
  }
  if (isUuid(branch)) query = query.eq("staff_profiles.branch_id", branch);
  if (isUuid(department)) query = query.eq("staff_profiles.department_id", department);
  // A filter on the record alone keeps members whose record does not fit.
  if (isUuid(branch) || isUuid(department)) query = query.not("staff_profiles", "is", null);
  const result = await query.order("created_at").range(from, to);
  const rows = unwrap(result);

  return (
    <>
      <PageHeader
        title="Staff"
        description="Employment records. Invite new staff from Users and roles, then complete their record here."
      />
      <ListToolbar
        action="/staff"
        search={{ value: q, label: "Search name or email" }}
        filters={[
          { type: "select", name: "branch", label: "Branch", value: branch, options: branches },
          {
            type: "select",
            name: "department",
            label: "Department",
            value: department,
            options: departments,
          },
        ]}
      />
      <DataTable
        caption="Staff"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No staff yet" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => row.profiles.full_name || row.profiles.email,
          },
          { id: "phone", header: "Phone", cell: (row) => row.profiles.phone ?? "–" },
          {
            id: "number",
            header: "Employee no.",
            cell: (row) => row.staff_profiles?.employee_no ?? "–",
          },
          {
            id: "designation",
            header: "Designation",
            cell: (row) => row.staff_profiles?.designation ?? "–",
          },
          {
            id: "unit",
            header: "Department and branch",
            cell: (row) =>
              [
                departments.find(({ value }) => value === row.staff_profiles?.department_id),
                branches.find(({ value }) => value === row.staff_profiles?.branch_id),
              ]
                .flatMap((option) => (option ? [option.label] : []))
                .join(", ") || "–",
          },
          {
            id: "roles",
            header: "Roles",
            cell: (row) =>
              row.membership_roles
                .map(({ role_key }) => (isRole(role_key) ? ROLE_LABELS[role_key] : role_key))
                .join(", "),
          },
          {
            id: "joined",
            header: "Joined",
            cell: (row) => formatDate(row.staff_profiles?.joined_on),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => (
              <StatusBadge status={row.staff_profiles?.employment_status ?? "no_record"} />
            ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              can(session.roles, "staff.manage") && (
                <FormDialog
                  trigger={row.staff_profiles ? "Edit" : "Add record"}
                  size="sm"
                  variant="outline"
                  title={row.profiles.full_name || "Staff record"}
                  description="Marking someone as left ends their access at once."
                  action={saveStaff}
                  fields={[
                    { type: "hidden", name: "membership_id", value: row.id },
                    {
                      type: "text",
                      name: "employee_no",
                      label: "Employee number",
                      required: true,
                      defaultValue: row.staff_profiles?.employee_no,
                    },
                    {
                      type: "text",
                      name: "designation",
                      label: "Designation",
                      defaultValue: row.staff_profiles?.designation,
                    },
                    {
                      type: "select",
                      name: "department_id",
                      label: "Department",
                      options: departments,
                      defaultValue: row.staff_profiles?.department_id,
                    },
                    {
                      type: "select",
                      name: "branch_id",
                      label: "Branch",
                      options: branches,
                      defaultValue: row.staff_profiles?.branch_id,
                    },
                    {
                      type: "date",
                      name: "joined_on",
                      label: "Joined on",
                      defaultValue: row.staff_profiles?.joined_on,
                    },
                    {
                      type: "date",
                      name: "left_on",
                      label: "Left on",
                      defaultValue: row.staff_profiles?.left_on,
                    },
                    {
                      type: "select",
                      name: "employment_status",
                      label: "Status",
                      required: true,
                      defaultValue: row.staff_profiles?.employment_status ?? "active",
                      options: [
                        { value: "active", label: "Active" },
                        { value: "left", label: "Left" },
                      ],
                    },
                  ]}
                />
              ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/staff", params)}
      />
    </>
  );
}
