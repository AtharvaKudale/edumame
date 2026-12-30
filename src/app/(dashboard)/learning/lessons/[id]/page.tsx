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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  addFileResource,
  addLinkResource,
  removeResource,
  saveLesson,
  setLessonDone,
} from "@/features/learning/actions";
import { LEARNING_FILE_TYPES, lessonFields } from "@/features/learning/forms";
import { inOrder, neighbours } from "@/features/learning/order";
import { LessonParticipation } from "@/features/learning/participation";
import { PracticeSection } from "@/features/learning/practice-section";
import { VideoStage } from "@/components/shared/video-stage";
import { StudyPlayer } from "@/features/learning/study-player";
import { embedUrl } from "@/features/learning/video";
import { VIDEO_FRAME, VideoFrame } from "@/features/learning/video-frame";
import { AddVideo } from "@/features/videos/add-video";
import { getChat } from "@/features/videos/chat";
import type { ReplayMessage } from "@/features/videos/chat-replay";
import { getVideoHost } from "@/features/videos/host";
import { VideoTools } from "@/features/videos/video-tools";
import { WatchVideo } from "@/features/videos/watch-video";
import { requirePermission, viewerMark } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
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
      `id, title, body, position, status, available_from, learning_modules(id, title, course_id, subject_id),
       learning_resources(id, kind, title, url, mime_type,
         hosted_videos(id, live_class_id, recorded_at, duration_seconds, trim_start, trim_end)), learning_progress(enrollment_id)`,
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
  const [positions, notes] = isStudent
    ? await Promise.all([
        supabase
          .from("video_positions")
          .select("resource_id, position_seconds, is_finished, learning_resources!inner(lesson_id)")
          .eq("learning_resources.lesson_id", id)
          .then(unwrap),
        supabase
          .from("video_notes")
          .select("id, resource_id, at_seconds, body, learning_resources!inner(lesson_id)")
          .eq("learning_resources.lesson_id", id)
          .order("at_seconds")
          .then(unwrap),
      ])
    : [[], []];
  const { previous, next } = neighbours(
    inOrder(
      unwrap(
        await supabase
          .from("lessons")
          .select("id, title, position, created_at")
          .eq("module_id", parent.id)
          .neq("status", "archived"),
      ),
    ),
    id,
  );
  const chats = Object.fromEntries(
    await Promise.all(
      lesson.learning_resources.map(
        async ({ id, hosted_videos: video }) =>
          [id, video ? await getChat(supabase, video) : []] as const,
      ),
    ),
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
                  fields={lessonFields(parent.id, lesson, session.timeZone)}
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
      {!isStudent && lesson.available_from && (
        <p className="text-sm text-muted-foreground">
          Students can open it from {formatDateTime(lesson.available_from, session.timeZone)}.
        </p>
      )}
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
              {getVideoHost() && <AddVideo lessonId={id} />}
              <FormDialog
                trigger="Add file"
                size="sm"
                variant={getVideoHost() ? "outline" : "default"}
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
                    maxMegabytes: 50,
                    hint: "PDF, image, Word, PowerPoint, Excel or video (MP4, WebM), up to 50 MB.",
                  },
                ]}
              />
              <FormDialog
                trigger="Add link"
                size="sm"
                variant="outline"
                title="Add a video or link"
                description="YouTube and Vimeo videos play inside the lesson. Anyone who has the address can also open it outside EduMame."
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
                <li key={resource.id} className="space-y-3 py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    {resource.hosted_videos ? (
                      <span className="min-w-0 flex-1 break-words">{resource.title}</span>
                    ) : (
                      <a
                        href={resource.url ?? `/files/resource/${resource.id}`}
                        {...(resource.url ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className="min-w-0 flex-1 break-words text-primary hover:underline"
                      >
                        {resource.title}
                      </a>
                    )}
                    {canManage && resource.hosted_videos && (
                      <VideoTools video={resource.hosted_videos} />
                    )}
                    {/* A video of this lesson has no other place, so it can only be deleted. */}
                    {canManage &&
                      (!resource.hosted_videos || resource.hosted_videos.live_class_id) && (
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
                  </div>
                  <ResourcePlayer
                    mark={viewerMark(session)}
                    resource={resource}
                    chat={chats[resource.id] ?? []}
                    study={
                      isStudent
                        ? {
                            // A finished video starts again from the beginning.
                            startSeconds:
                              positions.find(
                                (row) => row.resource_id === resource.id && !row.is_finished,
                              )?.position_seconds ?? 0,
                            notes: notes.filter((row) => row.resource_id === resource.id),
                          }
                        : undefined
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
      <PracticeSection lessonId={id} isStudent={isStudent} canManage={canManage} />
      {!isStudent && can(session.roles, "progress.read") && (
        <LessonParticipation lessonId={id} timeZone={session.timeZone} />
      )}
      {(previous || next) && (
        <nav aria-label="Lessons of this module" className="flex flex-wrap justify-between gap-3">
          {previous && <LessonLink lesson={previous} label="Previous" />}
          {next && <LessonLink lesson={next} label="Next" />}
        </nav>
      )}
    </>
  );
}

type LessonLinkProps = { lesson: { id: string; title: string }; label: "Previous" | "Next" };

function LessonLink({ lesson, label }: LessonLinkProps) {
  return (
    <Button
      asChild
      variant="outline"
      className={`h-auto max-w-full whitespace-normal ${label === "Next" ? "ml-auto" : ""}`}
    >
      <Link href={`/learning/lessons/${lesson.id}` as Route}>
        {label}: {lesson.title}
      </Link>
    </Button>
  );
}

type PlayerProps = {
  resource: {
    id: string;
    kind: string;
    title: string;
    url: string | null;
    mime_type: string | null;
    hosted_videos: { id: string } | null;
  };
  chat: readonly ReplayMessage[];
  /** Given for students, who get notes and continue where they stopped. */
  study?: Pick<React.ComponentProps<typeof StudyPlayer>, "startSeconds" | "notes">;
  mark: string | undefined;
};

/** Plays an uploaded video, or a YouTube or Vimeo one. Other resources open as a link. */
function ResourcePlayer({ resource, chat, study, mark }: PlayerProps) {
  const isUpload = resource.mime_type?.startsWith("video/");
  const embed = resource.kind === "video" && resource.url ? embedUrl(resource.url) : null;
  const hosted = resource.hosted_videos ? { id: resource.hosted_videos.id, chat } : undefined;
  if (study && (isUpload || embed || hosted)) {
    return (
      <StudyPlayer
        resourceId={resource.id}
        title={resource.title}
        embed={embed}
        hosted={hosted}
        mark={mark}
        {...study}
      />
    );
  }
  if (hosted) {
    return <WatchVideo videoId={hosted.id} title={resource.title} mark={mark} chat={chat} />;
  }
  if (isUpload) {
    return (
      <VideoStage mark={mark} className="max-w-3xl">
        <video
          controls
          controlsList="nofullscreen"
          preload="metadata"
          aria-label={resource.title}
          src={`/files/resource/${resource.id}?play`}
          className={VIDEO_FRAME}
        />
      </VideoStage>
    );
  }
  if (!embed) return null;
  return (
    <VideoStage mark={mark} className="max-w-3xl">
      <VideoFrame src={embed} title={resource.title} />
    </VideoStage>
  );
}
