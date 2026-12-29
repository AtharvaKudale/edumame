import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { allocateTeacher, endAllocation, updateBatch } from "@/features/academics/actions";
import { getBranchOptions } from "@/features/institute/options";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Batch" };

export default async function BatchPage({ params }: PageProps<"/batches/[id]">) {
  const session = await requirePermission("batches.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: batch } = await supabase
    .from("batches")
    .select(
      `id, name, capacity, status, branch_id, courses(name, course_subjects(subjects(id, name))), academic_years(name)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!batch) notFound();

  const canAllocate = can(session.roles, "teacher_assignments.manage");
  const [teachers, enrollments, staff, branches] = await Promise.all([
    supabase.rpc("list_batch_teachers", { p_batch_ids: [id] }).then(unwrap),
    supabase
      .from("enrollments")
      .select("id, enrolled_on, status, students(id, full_name, admission_no)")
      .eq("batch_id", id)
      .eq("status", "active")
      .then(unwrap),
    canAllocate
      ? supabase.rpc("list_teachers", { p_institute_id: session.instituteId }).then(unwrap)
      : [],
    getBranchOptions(),
  ]);
  const students = enrollments.sort((a, b) =>
    (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? ""),
  );

  return (
    <>
      <PageHeader
        title={`${batch.courses?.name ?? ""} ${batch.name}`}
        actions={
          can(session.roles, "batches.manage") && (
            <FormDialog
              trigger="Edit batch"
              variant="outline"
              title="Edit batch"
              action={updateBatch}
              fields={[
                { type: "hidden", name: "id", value: batch.id },
                {
                  type: "text",
                  name: "name",
                  label: "Name",
                  required: true,
                  defaultValue: batch.name,
                },
                {
                  type: "number",
                  name: "capacity",
                  label: "Capacity",
                  required: true,
                  min: 1,
                  max: 1000,
                  defaultValue: batch.capacity,
                },
                {
                  type: "select",
                  name: "branch_id",
                  label: "Branch",
                  options: branches,
                  defaultValue: batch.branch_id,
                },
                {
                  type: "select",
                  name: "status",
                  label: "Status",
                  required: true,
                  defaultValue: batch.status,
                  options: [
                    { value: "active", label: "Active" },
                    { value: "completed", label: "Completed" },
                    { value: "archived", label: "Archived" },
                  ],
                },
              ]}
            />
          )
        }
      />
      <Section title="Overview">
        <DetailList
          items={[
            ["Academic year", batch.academic_years?.name],
            ["Branch", branches.find(({ value }) => value === batch.branch_id)?.label],
            ["Status", <StatusBadge key="status" status={batch.status} />],
            ["Capacity", String(batch.capacity)],
          ]}
        />
      </Section>
      <Section
        title="Teachers"
        actions={
          canAllocate && (
            <FormDialog
              trigger="Allocate teacher"
              size="sm"
              title="Allocate a teacher"
              description="The teacher gains access to this batch for the chosen subject and dates."
              action={allocateTeacher}
              fields={[
                { type: "hidden", name: "batch_id", value: batch.id },
                {
                  type: "select",
                  name: "subject_id",
                  label: "Subject",
                  required: true,
                  options: (batch.courses?.course_subjects ?? []).flatMap(({ subjects }) =>
                    subjects ? [{ value: subjects.id, label: subjects.name }] : [],
                  ),
                },
                {
                  type: "select",
                  name: "staff_id",
                  label: "Teacher",
                  required: true,
                  hint: "Lists active staff with the teacher role and a staff record.",
                  options: staff.map((row) => ({
                    value: row.staff_id,
                    label: `${row.full_name} (${row.employee_no})`,
                  })),
                },
                {
                  type: "date",
                  name: "starts_on",
                  label: "From",
                  required: true,
                  defaultValue: session.today,
                },
                { type: "date", name: "ends_on", label: "Until" },
              ]}
            />
          )
        }
      >
        <DataTable
          caption="Teachers"
          rows={teachers}
          getRowKey={(row) => row.assignment_id}
          emptyState={<EmptyState title="No teachers allocated" />}
          columns={[
            { id: "subject", header: "Subject", cell: (row) => row.subject_name },
            { id: "teacher", header: "Teacher", cell: (row) => row.full_name },
            { id: "from", header: "From", cell: (row) => formatDate(row.starts_on) },
            { id: "until", header: "Until", cell: (row) => formatDate(row.ends_on) },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) =>
                canAllocate && (
                  <FormDialog
                    trigger="Set end"
                    size="sm"
                    variant="outline"
                    title={`End the allocation of ${row.full_name}`}
                    action={endAllocation}
                    fields={[
                      { type: "hidden", name: "id", value: row.assignment_id },
                      {
                        type: "date",
                        name: "ends_on",
                        label: "Last day",
                        required: true,
                        defaultValue: row.ends_on ?? session.today,
                      },
                    ]}
                  />
                ),
            },
          ]}
        />
      </Section>
      <Section title={`Students (${students.length})`}>
        <DataTable
          caption="Students"
          rows={students}
          getRowKey={(row) => row.id}
          emptyState={<EmptyState title="No students enrolled" />}
          columns={[
            { id: "number", header: "Admission no.", cell: (row) => row.students?.admission_no },
            {
              id: "name",
              header: "Name",
              cell: (row) =>
                row.students && (
                  <Link
                    href={`/students/${row.students.id}` as Route}
                    className="text-primary hover:underline"
                  >
                    {row.students.full_name}
                  </Link>
                ),
            },
            { id: "since", header: "Enrolled on", cell: (row) => formatDate(row.enrolled_on) },
          ]}
        />
      </Section>
    </>
  );
}
