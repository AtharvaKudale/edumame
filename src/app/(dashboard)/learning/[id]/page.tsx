import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  publishModule,
  saveLesson,
  updateModule,
  withdrawModule,
} from "@/features/learning/actions";
import { lessonFields } from "@/features/learning/forms";
import { inOrder } from "@/features/learning/order";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, formatDay } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Module" };

const isLater = (time: string | null) => time !== null && Date.parse(time) > new Date().getTime();

export default async function ModulePage({ params }: PageProps<"/learning/[id]">) {
  const session = await requirePermission("content.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: module_ } = await supabase
    .from("learning_modules")
    .select(
      `id, title, position, archived_at, course_id, subject_id, courses(name),
       lessons(id, title, position, created_at, status, available_from, learning_progress(enrollment_id)),
       module_batches!module_batches_institute_id_module_id_fkey(batch_id, published_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!module_) notFound();

  const isStudent = can(session.roles, "submissions.create");
  const classes = can(session.roles, "content.manage")
    ? unwrap(await supabase.rpc("list_my_classes")).filter(
        (row) => row.course_id === module_.course_id && row.subject_id === module_.subject_id,
      )
    : [];
  const canManage = classes.length > 0;
  const batches = unwrap(
    await supabase
      .from("batches")
      .select("id, name")
      .in(
        "id",
        module_.module_batches.map(({ batch_id }) => batch_id),
      ),
  );
  const published = new Set(module_.module_batches.map(({ batch_id }) => batch_id));

  return (
    <>
      <PageHeader
        title={module_.title}
        description={module_.courses?.name}
        actions={
          canManage && (
            <>
              <FormDialog
                trigger="Edit"
                variant="outline"
                title="Edit module"
                action={updateModule}
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "text",
                    name: "title",
                    label: "Title",
                    required: true,
                    defaultValue: module_.title,
                  },
                  {
                    type: "number",
                    name: "position",
                    label: "Position",
                    required: true,
                    min: 1,
                    defaultValue: module_.position,
                  },
                  {
                    type: "checkbox",
                    name: "is_archived",
                    label: "Archived",
                    hint: "Students no longer see an archived module.",
                    defaultChecked: module_.archived_at !== null,
                  },
                ]}
              />
              <FormDialog
                trigger="Add lesson"
                title="Add a lesson"
                action={saveLesson}
                fields={lessonFields(
                  id,
                  { position: module_.lessons.length + 1 },
                  session.timeZone,
                )}
              />
            </>
          )
        }
      />
      <DataTable
        caption="Lessons"
        rows={inOrder(module_.lessons)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No lessons yet" />}
        columns={[
          {
            id: "title",
            header: "Lesson",
            cell: (row) => (
              <Link
                href={`/learning/lessons/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.position}. {row.title}
              </Link>
            ),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) =>
              isStudent ? (
                <StatusBadge status={row.learning_progress.length > 0 ? "completed" : "not_done"} />
              ) : row.status === "published" && isLater(row.available_from) ? (
                <span className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="scheduled" />
                  {formatDateTime(row.available_from, session.timeZone)}
                </span>
              ) : (
                <StatusBadge status={row.status} />
              ),
          },
        ]}
      />
      {!isStudent && (
        <Section
          title="Published to"
          actions={
            canManage && (
              <FormDialog
                trigger="Publish to a batch"
                size="sm"
                title="Publish to a batch"
                action={publishModule}
                submitLabel="Publish"
                fields={[
                  { type: "hidden", name: "module_id", value: id },
                  {
                    type: "select",
                    name: "batch_id",
                    label: "Batch",
                    required: true,
                    wide: true,
                    options: classes
                      .filter((row) => !published.has(row.batch_id))
                      .map((row) => ({ value: row.batch_id, label: row.batch_name })),
                  },
                ]}
              />
            )
          }
        >
          <DataTable
            caption="Batches"
            rows={module_.module_batches}
            getRowKey={(row) => row.batch_id}
            emptyState={<EmptyState title="Not published yet" />}
            columns={[
              {
                id: "batch",
                header: "Batch",
                cell: (row) =>
                  batches.find((batch) => batch.id === row.batch_id)?.name ?? "Another batch",
              },
              {
                id: "since",
                header: "Since",
                cell: (row) => formatDay(row.published_at, session.timeZone),
              },
              {
                id: "actions",
                header: "Actions",
                align: "end",
                cell: (row) =>
                  classes.some(({ batch_id }) => batch_id === row.batch_id) && (
                    <ActionButton
                      action={withdrawModule}
                      values={{ module_id: id, batch_id: row.batch_id }}
                      label="Withdraw"
                      confirm={{
                        title: "Withdraw this module?",
                        description: "Students of the batch no longer see it. Progress is kept.",
                      }}
                    />
                  ),
              },
            ]}
          />
        </Section>
      )}
    </>
  );
}
