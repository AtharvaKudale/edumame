import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { VideoStage } from "@/components/shared/video-stage";
import { Button } from "@/components/ui/button";
import { getClassOptions } from "@/features/academics/options";
import { VideoFrame } from "@/features/learning/video-frame";
import {
  cancelLiveClass,
  changeLiveClass,
  controlStudent,
  setRecording,
} from "@/features/live-classes/actions";
import { liveClassFields } from "@/features/live-classes/forms";
import { embedUrl } from "@/features/learning/video";
import { setRecordingModule } from "@/features/videos/actions";
import { getChat } from "@/features/videos/chat";
import { getVideoHost } from "@/features/videos/host";
import { VideoTools } from "@/features/videos/video-tools";
import { WatchVideo } from "@/features/videos/watch-video";
import { requirePermission, viewerMark } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, isoToZoned } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Live class" };

export default async function LiveClassPage({ params }: PageProps<"/live-classes/[id]">) {
  const session = await requirePermission("live_classes.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("live_classes")
    .select(
      `id, title, batch_id, subject_id, starts_at, ends_at, status, recording_url, module_id,
       batches(name, courses(name)), subjects(name),
       hosted_videos(id, title, uploaded_at, live_class_id, recorded_at, duration_seconds, trim_start, trim_end)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "hosted_videos" })
    .maybeSingle();
  if (!row) notFound();

  const now = new Date().toISOString();
  const isOver = row.ends_at <= now;
  const isOpen = row.status === "scheduled" && !isOver;
  const canManage =
    can(session.roles, "live_classes.manage") &&
    (session.roles.includes("administrator") ||
      (await getClassOptions(false)).some(
        ({ value }) => value === `${row.batch_id}|${row.subject_id}`,
      ));
  const isStudent = can(session.roles, "submissions.create");
  const log = canManage ? unwrap(await supabase.rpc("live_class_log", { p_id: id })) : [];
  const joined = log.filter((entry) => entry.first_joined_at).length;
  const recordings = await Promise.all(
    row.hosted_videos
      .filter((video) => video.uploaded_at)
      .map(async (video) => ({ ...video, chat: await getChat(supabase, video) })),
  );
  const modules =
    canManage && getVideoHost()
      ? unwrap(
          await supabase
            .from("learning_modules")
            .select(
              "id, title, module_batches!module_batches_institute_id_module_id_fkey!inner(batch_id)",
            )
            .eq("subject_id", row.subject_id)
            .eq("module_batches.batch_id", row.batch_id)
            .is("archived_at", null)
            .order("position"),
        )
      : [];
  const embed = row.recording_url && embedUrl(row.recording_url);

  return (
    <>
      <PageHeader
        title={row.title}
        actions={
          <>
            {row.status === "cancelled" && <StatusBadge status="cancelled" />}
            {isOpen && (canManage || isStudent) && (
              <Button asChild>
                <Link href={`/live-classes/${id}/room` as Route}>
                  {canManage ? "Start class" : "Join class"}
                </Link>
              </Button>
            )}
            {isOpen && canManage && (
              <>
                <FormDialog
                  trigger="Edit"
                  variant="outline"
                  title="Edit live class"
                  action={changeLiveClass}
                  fields={liveClassFields(session.timeZone, { row })}
                />
                <ActionButton
                  action={cancelLiveClass}
                  values={{ id }}
                  label="Cancel class"
                  size="default"
                  confirm={{
                    title: "Cancel this class?",
                    description: "Students and parents are told. This cannot be undone.",
                  }}
                />
              </>
            )}
          </>
        }
      />
      <Section title="Details">
        <DetailList
          items={[
            ["Batch", `${row.batches?.courses?.name ?? ""} ${row.batches?.name ?? ""}`.trim()],
            ["Subject", row.subjects?.name],
            ["Starts at", formatDateTime(row.starts_at, session.timeZone)],
            ["Ends at", formatDateTime(row.ends_at, session.timeZone)],
          ]}
        />
      </Section>
      {row.status === "scheduled" && canManage && getVideoHost() && (
        <Section
          title="Lesson for the recording"
          actions={
            modules.length > 0 && (
              <FormDialog
                trigger="Choose module"
                size="sm"
                variant="outline"
                title="Lesson for the recording"
                description="A recording becomes a new lesson at the end of this module as soon as it is uploaded."
                action={setRecordingModule}
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "select",
                    name: "module_id",
                    label: "Module",
                    wide: true,
                    defaultValue: row.module_id,
                    options: modules.map(({ id: value, title: label }) => ({ value, label })),
                  },
                ]}
              />
            )
          }
        >
          <p className="text-sm text-muted-foreground">
            {modules.find((module) => module.id === row.module_id)?.title ??
              (modules.length > 0
                ? "Not chosen. The recording stays on this page."
                : "No module of this subject is published to this batch yet. The recording stays on this page.")}
          </p>
        </Section>
      )}
      {row.status === "scheduled" &&
        recordings.map((video) => (
          <Section
            key={video.id}
            title="Recording"
            actions={canManage && <VideoTools video={video} />}
          >
            <WatchVideo
              videoId={video.id}
              title={`Recording of ${video.title}`}
              mark={viewerMark(session)}
              chat={video.chat}
            />
          </Section>
        ))}
      {row.status === "scheduled" &&
        (row.recording_url || (canManage && row.starts_at <= now && recordings.length === 0)) && (
          <Section
            title="Recording"
            actions={
              canManage && (
                <FormDialog
                  trigger={row.recording_url ? "Change" : "Add recording"}
                  size="sm"
                  variant="outline"
                  title="Recording"
                  action={setRecording}
                  fields={[
                    { type: "hidden", name: "id", value: id },
                    {
                      type: "url",
                      name: "url",
                      label: "Address",
                      wide: true,
                      defaultValue: row.recording_url,
                      hint: "YouTube and Vimeo play here. Anyone who has the address can also open it outside EduMame. Leave it empty to remove the recording.",
                    },
                  ]}
                />
              )
            }
          >
            {embed ? (
              <VideoStage mark={viewerMark(session)} className="max-w-3xl">
                <VideoFrame src={embed} title={`Recording of ${row.title}`} />
              </VideoStage>
            ) : row.recording_url ? (
              <a
                href={row.recording_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary hover:underline"
              >
                Open the recording
              </a>
            ) : (
              <p className="text-sm text-muted-foreground">No recording yet</p>
            )}
          </Section>
        )}
      {canManage && (row.starts_at <= now || joined > 0) && (
        <Section
          title={`Joined: ${joined}`}
          actions={
            <>
              <Button asChild size="sm" variant="outline">
                <a href={`/live-classes/${id}/log`} download>
                  Download log
                </a>
              </Button>
              {isOver && can(session.roles, "attendance.record") && (
                <Button asChild size="sm">
                  <Link
                    href={
                      `/attendance/take?batch=${row.batch_id}&subject=${row.subject_id}&date=${isoToZoned(row.starts_at, session.timeZone).slice(0, 10)}` as Route
                    }
                  >
                    Take attendance
                  </Link>
                </Button>
              )}
            </>
          }
        >
          <DataTable
            caption="Time in the class"
            rows={log}
            getRowKey={(entry) => entry.enrollment_id}
            emptyState={null}
            columns={[
              { id: "student", header: "Student", cell: (entry) => entry.student_name },
              {
                id: "joined",
                header: "Joined",
                cell: (entry) => formatDateTime(entry.first_joined_at, session.timeZone),
              },
              {
                id: "left",
                header: "Last seen",
                cell: (entry) => formatDateTime(entry.last_left_at, session.timeZone),
              },
              {
                id: "minutes",
                header: "Minutes",
                align: "end",
                cell: (entry) => Math.round(entry.minutes),
              },
              {
                id: "active",
                header: "Class in front",
                align: "end",
                cell: (entry) =>
                  entry.minutes > 0
                    ? `${Math.min(100, Math.round((entry.active_minutes / entry.minutes) * 100))}%`
                    : "–",
              },
              {
                id: "actions",
                header: "Actions",
                align: "end",
                cell: (entry) =>
                  entry.removed_at &&
                  isOpen && (
                    <ActionButton
                      action={controlStudent}
                      values={{ id, student: entry.enrollment_id, what: "readmit" }}
                      label="Let in again"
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
