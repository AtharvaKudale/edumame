import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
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
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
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
      `id, title, batch_id, subject_id, starts_at, ends_at, status, recording_url,
       batches(name, courses(name)), subjects(name)`,
    )
    .eq("id", id)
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
  const joins = canManage
    ? unwrap(
        await supabase
          .from("live_class_joins")
          .select("enrollment_id, joined_at, removed_at, enrollments(students(full_name))")
          .eq("live_class_id", id)
          .order("joined_at")
          .limit(1000),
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
      {row.status === "scheduled" && (row.recording_url || (canManage && row.starts_at <= now)) && (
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
            <VideoFrame src={embed} title={`Recording of ${row.title}`} />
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
      {canManage && (row.starts_at <= now || joins.length > 0) && (
        <Section title={`Joined: ${joins.length}`}>
          <ul className="divide-y text-sm">
            {joins.map((join) => (
              <li key={join.enrollment_id} className="flex justify-between gap-2 py-2">
                <span>{join.enrollments?.students?.full_name}</span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  {formatDateTime(join.joined_at, session.timeZone)}
                  {join.removed_at && isOpen && (
                    <ActionButton
                      action={controlStudent}
                      values={{ id, student: join.enrollment_id, what: "readmit" }}
                      label="Let in again"
                    />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
