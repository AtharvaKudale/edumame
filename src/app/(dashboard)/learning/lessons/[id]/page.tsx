import { FileIcon, LinkIcon, VideoIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  addFileResource,
  addLinkResource,
  removeResource,
  saveLesson,
  setLessonDone,
} from "@/features/learning/actions";
import { LEARNING_FILE_TYPES, lessonFields } from "@/features/learning/forms";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lesson" };

const ICONS = { file: FileIcon, video: VideoIcon, link: LinkIcon };

export default async function LessonPage({ params }: PageProps<"/learning/lessons/[id]">) {
  const session = await requirePermission("content.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select(
      `id, title, body, position, status, learning_modules(id, title, course_id, subject_id),
       learning_resources(id, kind, title, url), learning_progress(enrollment_id)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "learning_resources" })
    .maybeSingle();
  const parent = lesson?.learning_modules;
  if (!lesson || !parent) notFound();

  const isStudent = can(session.roles, "submissions.create");
  const canManage =
    can(session.roles, "content.manage") &&
    unwrap(await supabase.rpc("list_my_classes")).some(
      (row) => row.course_id === parent.course_id && row.subject_id === parent.subject_id,
    );
  const isDone = isStudent && lesson.learning_progress.length > 0;

  return (
    <>
      <PageHeader
        title={lesson.title}
        actions={
          <>
            {isStudent && (
              <ActionButton
                action={setLessonDone}
                values={{ id, done: isDone ? "no" : "yes" }}
                label={isDone ? "Mark as not done" : "Mark as done"}
                variant={isDone ? "outline" : "default"}
                size="default"
              />
            )}
            {canManage && (
              <>
                <StatusBadge status={lesson.status} />
                <FormDialog
                  trigger="Edit"
                  variant="outline"
                  title="Edit lesson"
                  action={saveLesson}
                  fields={lessonFields(parent.id, lesson)}
                />
              </>
            )}
          </>
        }
      />
      <Link
        href={`/learning/${parent.id}` as Route}
        className="text-sm text-primary hover:underline"
      >
        {parent.title}
      </Link>
      {lesson.body && (
        <Card>
          <CardContent className="max-w-prose text-sm leading-relaxed whitespace-pre-wrap">
            {lesson.body}
          </CardContent>
        </Card>
      )}
      <Section
        title="Resources"
        actions={
          canManage && (
            <>
              <FormDialog
                trigger="Add file"
                size="sm"
                title="Add a file"
                action={addFileResource}
                submitLabel="Upload"
                fields={[
                  { type: "hidden", name: "lesson_id", value: id },
                  { type: "text", name: "title", label: "Title", required: true, wide: true },
                  {
                    type: "file",
                    name: "file",
                    label: "File",
                    required: true,
                    bucket: "learning",
                    folder: `${session.instituteId}/${id}`,
                    accept: LEARNING_FILE_TYPES,
                    maxMegabytes: 25,
                    hint: "PDF, image, Word, PowerPoint or Excel, up to 25 MB.",
                  },
                ]}
              />
              <FormDialog
                trigger="Add link"
                size="sm"
                variant="outline"
                title="Add a video or link"
                description="Anyone who has the address can open it outside EduMame."
                action={addLinkResource}
                submitLabel="Add"
                fields={[
                  { type: "hidden", name: "lesson_id", value: id },
                  { type: "text", name: "title", label: "Title", required: true },
                  {
                    type: "select",
                    name: "kind",
                    label: "Type",
                    required: true,
                    defaultValue: "video",
                    options: [
                      { value: "video", label: "Recorded video" },
                      { value: "link", label: "Link" },
                    ],
                  },
                  { type: "url", name: "url", label: "Address", required: true, wide: true },
                ]}
              />
            </>
          )
        }
      >
        {lesson.learning_resources.length === 0 ? (
          <EmptyState title="No resources" />
        ) : (
          <ul className="divide-y">
            {lesson.learning_resources.map((resource) => {
              const Icon = ICONS[resource.kind as keyof typeof ICONS] ?? LinkIcon;
              return (
                <li key={resource.id} className="flex items-center gap-3 py-2 text-sm">
                  <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  <a
                    href={resource.url ?? `/files/resource/${resource.id}`}
                    {...(resource.url ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="min-w-0 flex-1 break-words text-primary hover:underline"
                  >
                    {resource.title}
                  </a>
                  {canManage && (
                    <ActionButton
                      action={removeResource}
                      values={{ id: resource.id }}
                      label="Remove"
                      confirm={{
                        title: "Remove this resource?",
                        description: "Students can no longer open it here.",
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
