import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { weekdayOptions } from "@/config/weekdays";
import {
  addEntry,
  copyTimetable,
  publishTimetable,
  removeEntry,
} from "@/features/timetable/actions";
import { WeekView } from "@/features/timetable/week-view";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit timetable" };

export default async function TimetableEditorPage({ params }: PageProps<"/timetable/[id]">) {
  const session = await requirePermission("timetable.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: timetable } = await supabase
    .from("timetables")
    .select(
      `id, status, effective_from, effective_to, batch_id, batches(name, courses(name)),
       timetable_entries(id, weekday, starts_at, ends_at, room, staff_id, subjects(name))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!timetable) notFound();

  const teachers = unwrap(
    await supabase.rpc("list_batch_teachers", { p_batch_ids: [timetable.batch_id] }),
  );
  const teacherNames = new Map(teachers.map((row) => [row.staff_id, row.full_name]));
  const isDraft = timetable.status === "draft";

  return (
    <>
      <PageHeader
        title={`${timetable.batches?.courses?.name ?? ""} ${timetable.batches?.name ?? ""} timetable`}
        description={`From ${formatDate(timetable.effective_from)}${
          timetable.effective_to ? ` until ${formatDate(timetable.effective_to)}` : ""
        }`}
        actions={
          isDraft ? (
            <>
              <FormDialog
                trigger="Add class"
                variant="outline"
                title="Add a class"
                action={addEntry}
                submitLabel="Add"
                fields={[
                  { type: "hidden", name: "timetable_id", value: id },
                  {
                    type: "select",
                    name: "allocation",
                    label: "Subject and teacher",
                    required: true,
                    wide: true,
                    hint: "Lists the teachers allocated to this batch.",
                    options: teachers.map((row) => ({
                      value: `${row.subject_id}|${row.staff_id}`,
                      label: `${row.subject_name}: ${row.full_name}`,
                    })),
                  },
                  {
                    type: "select",
                    name: "weekday",
                    label: "Day",
                    required: true,
                    options: weekdayOptions,
                  },
                  { type: "text", name: "room", label: "Room" },
                  { type: "time", name: "starts_at", label: "Starts at", required: true },
                  { type: "time", name: "ends_at", label: "Ends at", required: true },
                ]}
              />
              <ActionButton
                action={publishTimetable}
                values={{ id }}
                label="Publish"
                variant="default"
                size="default"
                confirm={{
                  title: "Publish this timetable?",
                  description:
                    "Teachers, students and parents see it at once. It replaces the batch's current timetable from its first day.",
                }}
              />
            </>
          ) : (
            <>
              <StatusBadge status={timetable.status} />
              <FormDialog
                trigger="Copy to a new draft"
                variant="outline"
                title="Copy to a new draft"
                action={copyTimetable}
                submitLabel="Copy"
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "date",
                    name: "effective_from",
                    label: "New version starts on",
                    required: true,
                    defaultValue: session.today,
                  },
                ]}
              />
            </>
          )
        }
      />
      <WeekView
        entries={timetable.timetable_entries.map((entry) => ({
          id: entry.id,
          weekday: entry.weekday,
          startsAt: entry.starts_at,
          endsAt: entry.ends_at,
          title: entry.subjects?.name ?? "",
          details: [teacherNames.get(entry.staff_id), entry.room],
          action: isDraft && (
            <ActionButton action={removeEntry} values={{ id: entry.id }} label="Remove" />
          ),
        }))}
      />
    </>
  );
}
