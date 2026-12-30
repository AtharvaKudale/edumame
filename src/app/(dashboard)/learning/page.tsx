import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { Progress } from "@/components/ui/progress";
import { getBatchOptions, getSubjectOptions } from "@/features/academics/options";
import { createModule } from "@/features/learning/actions";
import { ContinueWatching } from "@/features/learning/continue-watching";
import { MyCourses } from "@/features/learning/my-courses";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import {
  isUuid,
  oneOf,
  PAGE_SIZE,
  pageHref,
  readListParams,
  type SearchParams,
} from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Learning content" };

export default async function LearningPage({ searchParams }: PageProps<"/learning">) {
  const session = await requirePermission("content.read");
  const params = await searchParams;
  const { get } = readListParams(params);
  const tab = oneOf(get("tab"), ["progress"]) ?? "modules";
  const canManage = can(session.roles, "content.manage");
  const supabase = await createClient();
  const classes = canManage ? unwrap(await supabase.rpc("list_my_classes")) : [];
  const courseSubjects = new Map(
    classes.map((row) => [
      `${row.course_id}|${row.subject_id}`,
      `${row.course_name}: ${row.subject_name}`,
    ]),
  );

  return (
    <>
      <PageHeader
        title="Learning content"
        actions={
          canManage && (
            <FormDialog
              trigger="Add module"
              title="Add a module"
              description="Students see it once you publish it to a batch."
              action={createModule}
              submitLabel="Create"
              fields={[
                {
                  type: "select",
                  name: "course_subject",
                  label: "Course and subject",
                  required: true,
                  wide: true,
                  options: [...courseSubjects].map(([value, label]) => ({ value, label })),
                },
                { type: "text", name: "title", label: "Title", required: true },
                {
                  type: "number",
                  name: "position",
                  label: "Position",
                  required: true,
                  min: 1,
                  defaultValue: 1,
                },
              ]}
            />
          )
        }
      />
      <LinkTabs
        label="Learning views"
        current={tab}
        tabs={[
          { value: "modules", label: "Modules", href: "/learning" },
          { value: "progress", label: "Progress", href: "/learning?tab=progress" },
        ]}
      />
      {tab === "progress" ? (
        <BatchProgress params={params} />
      ) : (
        <>
          <ContinueWatching />
          {can(session.roles, "submissions.create") ? (
            <MyCourses
              subjects={
                new Map((await getSubjectOptions()).map(({ value, label }) => [value, label]))
              }
            />
          ) : (
            <Modules params={params} />
          )}
        </>
      )}
    </>
  );
}

async function Modules({ params }: { params: SearchParams }) {
  const { page, from, to, get } = readListParams(params);
  const subject = get("subject");
  const subjects = await getSubjectOptions();
  const supabase = await createClient();
  let query = supabase
    .from("learning_modules")
    .select("id, title, position, courses(name), subject_id, lessons(count)", { count: "exact" })
    .is("archived_at", null);
  if (isUuid(subject)) query = query.eq("subject_id", subject);
  const result = await query.order("subject_id").order("position").range(from, to);
  const subjectNames = new Map(subjects.map(({ value, label }) => [value, label]));

  return (
    <>
      <ListToolbar
        action="/learning"
        filters={[
          { type: "select", name: "subject", label: "Subject", value: subject, options: subjects },
        ]}
      />
      <DataTable
        caption="Modules"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No modules yet" />}
        columns={[
          {
            id: "title",
            header: "Module",
            cell: (row) => (
              <Link
                href={`/learning/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.position}. {row.title}
              </Link>
            ),
          },
          { id: "course", header: "Course", cell: (row) => row.courses?.name },
          { id: "subject", header: "Subject", cell: (row) => subjectNames.get(row.subject_id) },
          {
            id: "lessons",
            header: "Lessons",
            align: "end",
            cell: (row) => row.lessons[0]?.count ?? 0,
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/learning", params)}
      />
    </>
  );
}

async function BatchProgress({ params }: { params: SearchParams }) {
  const { get } = readListParams(params);
  const batches = await getBatchOptions();
  const chosen = get("batch");
  const batch = isUuid(chosen) ? chosen : batches[0]?.value;
  const supabase = await createClient();
  const rows = batch ? unwrap(await supabase.rpc("batch_progress", { p_batch_id: batch })) : [];
  return (
    <>
      <ListToolbar
        action="/learning"
        hidden={{ tab: "progress" }}
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
        ]}
      />
      <DataTable
        caption="Progress"
        rows={rows}
        getRowKey={(row) => `${row.enrollment_id}|${row.subject_id}`}
        emptyState={<EmptyState title="No published lessons yet" />}
        columns={[
          { id: "student", header: "Student", cell: (row) => row.student_name },
          { id: "subject", header: "Subject", cell: (row) => row.subject_name },
          {
            id: "progress",
            header: "Lessons done",
            cell: (row) => (
              <div className="flex min-w-48 items-center gap-3">
                <Progress
                  value={(row.completed / Math.max(row.lessons, 1)) * 100}
                  aria-label={`${row.student_name}, ${row.subject_name}`}
                />
                <span className="text-xs whitespace-nowrap tabular-nums">
                  {row.completed} of {row.lessons}
                </span>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
