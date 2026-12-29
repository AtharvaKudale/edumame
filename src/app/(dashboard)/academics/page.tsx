import type { Metadata } from "next";

import { ActionButton } from "@/components/forms/action-button";
import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  saveCourse,
  saveCourseSubjects,
  saveSubject,
  saveTerm,
  saveYear,
  setCurrentYear,
} from "@/features/academics/actions";
import { getSubjectOptions } from "@/features/academics/options";
import { getDepartmentOptions } from "@/features/institute/options";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { oneOf, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Courses and subjects" };

const TABS = ["courses", "subjects", "years"] as const;

type Period = { id: string; name: string; starts_on: string; ends_on: string };
const periodFields = (period?: Period): Field[] => [
  ...(period ? [{ type: "hidden", name: "id", value: period.id } as const] : []),
  {
    type: "text",
    name: "name",
    label: "Name",
    required: true,
    wide: true,
    defaultValue: period?.name,
  },
  {
    type: "date",
    name: "starts_on",
    label: "Starts on",
    required: true,
    defaultValue: period?.starts_on,
  },
  {
    type: "date",
    name: "ends_on",
    label: "Ends on",
    required: true,
    defaultValue: period?.ends_on,
  },
];

type Master = { id: string; code: string; name: string; archived_at: string | null };
const masterFields = (record?: Master): Field[] => [
  ...(record ? [{ type: "hidden", name: "id", value: record.id } as const] : []),
  { type: "text", name: "code", label: "Code", required: true, defaultValue: record?.code },
  { type: "text", name: "name", label: "Name", required: true, defaultValue: record?.name },
];
const archiveField = (record: Master): Field => ({
  type: "checkbox",
  name: "is_archived",
  label: "Archived",
  hint: "Archived records stay in history but cannot be chosen.",
  defaultChecked: record.archived_at !== null,
});

export default async function AcademicsPage({ searchParams }: PageProps<"/academics">) {
  await requirePermission("academics.manage");
  const { get } = readListParams(await searchParams);
  const tab = oneOf(get("tab"), TABS) ?? "courses";

  return (
    <>
      <PageHeader
        title="Courses and subjects"
        description="The master records that admissions, attendance, fees and exams use."
      />
      <LinkTabs
        label="Academic setup"
        current={tab}
        tabs={[
          { value: "courses", label: "Courses", href: "/academics" },
          { value: "subjects", label: "Subjects", href: "/academics?tab=subjects" },
          { value: "years", label: "Years and terms", href: "/academics?tab=years" },
        ]}
      />
      {tab === "courses" && <Courses />}
      {tab === "subjects" && <Subjects />}
      {tab === "years" && <Years />}
    </>
  );
}

async function Courses() {
  const supabase = await createClient();
  const [result, subjects, departments] = await Promise.all([
    supabase
      .from("courses")
      .select(
        "id, code, name, description, archived_at, department_id, course_subjects(subject_id, subjects(name))",
      )
      .order("name"),
    getSubjectOptions(),
    getDepartmentOptions(),
  ]);
  type Row = { description: string | null; department_id: string | null };
  const details = (row?: Row): Field[] => [
    {
      type: "select",
      name: "department_id",
      label: "Department",
      options: departments,
      defaultValue: row?.department_id,
    },
    {
      type: "textarea",
      name: "description",
      label: "Description",
      defaultValue: row?.description,
    },
  ];

  return (
    <>
      <div className="flex justify-end">
        <FormDialog
          trigger="Add course"
          title="Add a course"
          action={saveCourse}
          fields={[...masterFields(), ...details()]}
        />
      </div>
      <DataTable
        caption="Courses"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No courses yet" description="Add the first course." />}
        columns={[
          { id: "code", header: "Code", cell: (row) => row.code },
          { id: "name", header: "Name", cell: (row) => row.name },
          {
            id: "department",
            header: "Department",
            cell: (row) =>
              departments.find(({ value }) => value === row.department_id)?.label ?? "–",
          },
          {
            id: "subjects",
            header: "Subjects",
            cell: (row) => (
              <span className="whitespace-normal">
                {row.course_subjects.map(({ subjects }) => subjects?.name).join(", ") || "–"}
              </span>
            ),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.archived_at ? "archived" : "active"} />,
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                <FormDialog
                  trigger="Subjects"
                  size="sm"
                  variant="outline"
                  title={`Subjects of ${row.name}`}
                  action={saveCourseSubjects}
                  fields={[
                    { type: "hidden", name: "course_id", value: row.id },
                    {
                      type: "checkboxes",
                      name: "subject_ids",
                      label: "Subjects",
                      options: subjects,
                      defaultValues: row.course_subjects.map(({ subject_id }) => subject_id),
                    },
                  ]}
                />
                <FormDialog
                  trigger="Edit"
                  size="sm"
                  variant="outline"
                  title="Edit course"
                  action={saveCourse}
                  fields={[...masterFields(row), ...details(row), archiveField(row)]}
                />
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

async function Subjects() {
  const supabase = await createClient();
  const result = await supabase
    .from("subjects")
    .select("id, code, name, archived_at")
    .order("name");
  return (
    <>
      <div className="flex justify-end">
        <FormDialog
          trigger="Add subject"
          title="Add a subject"
          action={saveSubject}
          fields={masterFields()}
        />
      </div>
      <DataTable
        caption="Subjects"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No subjects yet" description="Add the first subject." />}
        columns={[
          { id: "code", header: "Code", cell: (row) => row.code },
          { id: "name", header: "Name", cell: (row) => row.name },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.archived_at ? "archived" : "active"} />,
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
                title="Edit subject"
                action={saveSubject}
                fields={[...masterFields(row), archiveField(row)]}
              />
            ),
          },
        ]}
      />
    </>
  );
}

async function Years() {
  const supabase = await createClient();
  const years = unwrap(
    await supabase
      .from("academic_years")
      .select(
        "id, name, starts_on, ends_on, is_current, academic_terms(id, name, starts_on, ends_on)",
      )
      .order("starts_on", { ascending: false })
      .order("starts_on", { referencedTable: "academic_terms" }),
  );
  return (
    <>
      <div className="flex justify-end">
        <FormDialog
          trigger="Add year"
          title="Add an academic year"
          action={saveYear}
          fields={periodFields()}
        />
      </div>
      {years.length === 0 && (
        <EmptyState title="No academic years yet" description="Add the current year first." />
      )}
      {years.map((year) => (
        <Section
          key={year.id}
          title={`${year.name}: ${formatDate(year.starts_on)} to ${formatDate(year.ends_on)}`}
          actions={
            <>
              {year.is_current ? (
                <StatusBadge status="current" />
              ) : (
                <ActionButton
                  action={setCurrentYear}
                  values={{ id: year.id }}
                  label="Make current"
                />
              )}
              <FormDialog
                trigger="Edit"
                size="sm"
                variant="outline"
                title="Edit academic year"
                action={saveYear}
                fields={periodFields(year)}
              />
              <FormDialog
                trigger="Add term"
                size="sm"
                variant="outline"
                title={`Add a term to ${year.name}`}
                action={saveTerm}
                fields={[
                  { type: "hidden", name: "academic_year_id", value: year.id },
                  ...periodFields(),
                ]}
              />
            </>
          }
        >
          <DataTable
            caption={`Terms of ${year.name}`}
            rows={year.academic_terms}
            getRowKey={(term) => term.id}
            emptyState={<p className="p-4 text-center text-muted-foreground">No terms</p>}
            columns={[
              { id: "name", header: "Term", cell: (term) => term.name },
              { id: "start", header: "Starts", cell: (term) => formatDate(term.starts_on) },
              { id: "end", header: "Ends", cell: (term) => formatDate(term.ends_on) },
              {
                id: "actions",
                header: "Actions",
                align: "end",
                cell: (term) => (
                  <FormDialog
                    trigger="Edit"
                    size="sm"
                    variant="outline"
                    title="Edit term"
                    action={saveTerm}
                    fields={[
                      { type: "hidden", name: "academic_year_id", value: year.id },
                      ...periodFields(term),
                    ]}
                  />
                ),
              },
            ]}
          />
        </Section>
      ))}
    </>
  );
}
