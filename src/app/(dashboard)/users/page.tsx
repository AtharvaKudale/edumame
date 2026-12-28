import type { Metadata } from "next";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { ROLE_LABELS, ROLES, isRole } from "@/config/roles";
import { inviteMember, setMemberRoles, setMemberStatus } from "@/features/users/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { likePattern, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Users and roles" };

const roleOptions = ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));
const invitable = roleOptions.filter(({ value }) => value !== "student" && value !== "parent");

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const session = await requirePermission("users.read");
  const isManager = can(session.roles, "users.manage");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const supabase = await createClient();

  let query = supabase
    .from("institute_memberships")
    .select("id, status, profiles!inner(full_name, email), membership_roles!inner(role_key)", {
      count: "exact",
    })
    .eq("institute_id", session.instituteId);
  if (q) {
    query = query.or(`full_name.ilike.${likePattern(q)},email.ilike.${likePattern(q)}`, {
      referencedTable: "profiles",
    });
  }
  const role = get("role");
  if (role && isRole(role)) query = query.eq("membership_roles.role_key", role);
  const result = await query.order("created_at", { ascending: false }).range(from, to);
  const rows = unwrap(result);

  return (
    <>
      <PageHeader
        title="Users and roles"
        description="Who can sign in, and what they may do. Students and parents are invited from the student record."
        actions={
          isManager && (
            <FormDialog
              trigger="Invite user"
              title="Invite a user"
              description="They receive an email to choose a password."
              action={inviteMember}
              submitLabel="Send invitation"
              fields={[
                { type: "text", name: "full_name", label: "Full name", required: true },
                { type: "email", name: "email", label: "Email", required: true },
                { type: "checkboxes", name: "role_keys", label: "Roles", options: invitable },
              ]}
            />
          )
        }
      />
      <ListToolbar
        action="/users"
        search={{ value: q, label: "Search name or email" }}
        filters={[
          { type: "select", name: "role", label: "Role", value: role, options: roleOptions },
        ]}
      />
      <DataTable
        caption="Users"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No users found" />}
        columns={[
          { id: "name", header: "Name", cell: (row) => row.profiles.full_name || "–" },
          { id: "email", header: "Email", cell: (row) => row.profiles.email },
          {
            id: "roles",
            header: "Roles",
            cell: (row) =>
              row.membership_roles
                .map(({ role_key }) => (isRole(role_key) ? ROLE_LABELS[role_key] : role_key))
                .join(", "),
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              isManager && (
                <div className="flex justify-end gap-2">
                  {/* A role filter hides the other roles, so editing needs the full list. */}
                  {!role && (
                    <FormDialog
                      trigger="Roles"
                      size="sm"
                      variant="outline"
                      title={`Roles of ${row.profiles.full_name}`}
                      action={setMemberRoles}
                      fields={[
                        { type: "hidden", name: "membership_id", value: row.id },
                        {
                          type: "checkboxes",
                          name: "role_keys",
                          label: "Roles",
                          options: roleOptions,
                          defaultValues: row.membership_roles.map(({ role_key }) => role_key),
                        },
                      ]}
                    />
                  )}
                  {row.status === "active" ? (
                    <ActionButton
                      action={setMemberStatus}
                      values={{ membership_id: row.id, status: "disabled" }}
                      label="Disable"
                      variant="destructive"
                      confirm={{
                        title: "Disable access?",
                        description: `${row.profiles.full_name} loses access at once. You can enable it again.`,
                      }}
                    />
                  ) : (
                    <ActionButton
                      action={setMemberStatus}
                      values={{ membership_id: row.id, status: "active" }}
                      label="Enable"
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
        getHref={pageHref("/users", params)}
      />
    </>
  );
}
