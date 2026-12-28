import type { Metadata } from "next";

import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { saveBranch, saveDepartment } from "@/features/institute/unit-actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { oneOf, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Branches and departments" };

type Unit = { id: string; code: string; name: string; archived_at: string | null };
const unitFields = (unit: Unit | undefined, extra: readonly Field[]): Field[] => [
  ...(unit ? [{ type: "hidden", name: "id", value: unit.id } as const] : []),
  { type: "text", name: "code", label: "Code", required: true, defaultValue: unit?.code },
  { type: "text", name: "name", label: "Name", required: true, defaultValue: unit?.name },
  ...extra,
  ...(unit
    ? [
        {
          type: "checkbox",
          name: "is_closed",
          label: "Closed",
          hint: "Existing records keep it.",
          defaultChecked: unit.archived_at !== null,
        } as const,
      ]
    : []),
];

export default async function BranchesPage({ searchParams }: PageProps<"/branches">) {
  const session = await requirePermission("institute.manage");
  const { get } = readListParams(await searchParams);
  const tab = oneOf(get("tab"), ["departments"]) ?? "branches";

  return (
    <>
      <PageHeader
        title="Branches and departments"
        description="Give batches and staff a branch, and courses and staff a department. This does not change who may see a record."
      />
      <LinkTabs
        label="Institute structure"
        current={tab}
        tabs={[
          { value: "branches", label: "Branches", href: "/branches" },
          { value: "departments", label: "Departments", href: "/branches?tab=departments" },
        ]}
      />
      {tab === "branches" ? <Branches /> : <Departments instituteId={session.instituteId} />}
    </>
  );
}

async function Branches() {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("branches")
      .select("id, code, name, phone, address, archived_at, batches(count), staff_profiles(count)")
      .eq("batches.status", "active")
      .eq("staff_profiles.employment_status", "active")
      .order("name"),
  );
  const fields = (row?: (typeof rows)[number]) =>
    unitFields(row, [
      { type: "tel", name: "phone", label: "Phone", defaultValue: row?.phone },
      { type: "textarea", name: "address", label: "Address", defaultValue: row?.address },
    ]);

  return (
    <>
      <div className="flex justify-end">
        <FormDialog
          trigger="Add branch"
          title="Add a branch"
          action={saveBranch}
          fields={fields()}
        />
      </div>
      <DataTable
        caption="Branches"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState title="No branches yet" description="One location needs no branch." />
        }
        columns={[
          { id: "code", header: "Code", cell: (row) => row.code },
          { id: "name", header: "Name", cell: (row) => row.name },
          { id: "phone", header: "Phone", cell: (row) => row.phone ?? "–" },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.archived_at ? "closed" : "active"} />,
          },
          {
            id: "batches",
            header: "Active batches",
            align: "end",
            cell: (row) => row.batches[0]?.count ?? 0,
          },
          {
            id: "staff",
            header: "Staff",
            align: "end",
            cell: (row) => row.staff_profiles[0]?.count ?? 0,
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <FormDialog
                trigger="Edit"
                size="sm"
                variant="outline"
                title="Edit branch"
                action={saveBranch}
                fields={fields(row)}
              />
            ),
          },
        ]}
      />
    </>
  );
}

async function Departments({ instituteId }: { instituteId: string }) {
  const supabase = await createClient();
  const [departments, courses, staff] = await Promise.all([
    supabase
      .from("departments")
      .select("id, code, name, head_staff_id, archived_at")
      .order("name")
      .then(unwrap),
    supabase.from("courses").select("department_id").is("archived_at", null).then(unwrap),
    supabase
      .from("institute_memberships")
      .select("profiles!inner(full_name, email), staff_profiles!inner(id, department_id)")
      .eq("institute_id", instituteId)
      .eq("staff_profiles.employment_status", "active")
      .then(unwrap),
  ]);
  const people = staff
    .flatMap(({ profiles, staff_profiles }) =>
      staff_profiles
        ? [
            {
              value: staff_profiles.id,
              label: profiles.full_name || profiles.email || "–",
              department: staff_profiles.department_id,
            },
          ]
        : [],
    )
    .sort((a, b) => a.label.localeCompare(b.label));
  const fields = (row?: (typeof departments)[number]) =>
    unitFields(row, [
      {
        type: "select",
        name: "head_staff_id",
        label: "Head of department",
        options: people.map(({ value, label }) => ({ value, label })),
        defaultValue: row?.head_staff_id,
      },
    ]);

  return (
    <>
      <div className="flex justify-end">
        <FormDialog
          trigger="Add department"
          title="Add a department"
          action={saveDepartment}
          fields={fields()}
        />
      </div>
      <DataTable
        caption="Departments"
        rows={departments}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No departments yet" />}
        columns={[
          { id: "code", header: "Code", cell: (row) => row.code },
          { id: "name", header: "Name", cell: (row) => row.name },
          {
            id: "head",
            header: "Head",
            cell: (row) => people.find(({ value }) => value === row.head_staff_id)?.label ?? "–",
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.archived_at ? "closed" : "active"} />,
          },
          {
            id: "courses",
            header: "Courses",
            align: "end",
            cell: (row) => courses.filter(({ department_id }) => department_id === row.id).length,
          },
          {
            id: "staff",
            header: "Staff",
            align: "end",
            cell: (row) => people.filter(({ department }) => department === row.id).length,
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <FormDialog
                trigger="Edit"
                size="sm"
                variant="outline"
                title="Edit department"
                action={saveDepartment}
                fields={fields(row)}
              />
            ),
          },
        ]}
      />
    </>
  );
}
