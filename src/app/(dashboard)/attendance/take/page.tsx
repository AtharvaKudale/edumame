import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionForm } from "@/components/forms/action-form";
import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { saveAttendance } from "@/features/attendance/actions";
import { CardScanner } from "@/features/attendance/card-scanner";
import { MarkAllPresent } from "@/features/attendance/mark-all";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import { isIsoDate, isUuid, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Take attendance" };

const STATUSES = ["present", "absent", "late", "excused"] as const;

export default async function TakeAttendancePage({ searchParams }: PageProps<"/attendance/take">) {
  const session = await requirePermission("attendance.record");
  const { get } = readListParams(await searchParams);
  const [chosenBatch, chosenSubject] = (get("class") ?? "").split("|");
  const batchId = get("batch") ?? chosenBatch;
  const subjectId = get("subject") ?? chosenSubject;
  const date = get("date");
  const entryId = get("entry");
  if (!isUuid(batchId) || !isUuid(subjectId) || !isIsoDate(date)) notFound();
  if (entryId !== undefined && !isUuid(entryId)) notFound();

  const supabase = await createClient();
  const sessionQuery = supabase
    .from("attendance_sessions")
    .select("id, status, submitted_at, attendance_records(id, enrollment_id, status, remarks)")
    .eq("batch_id", batchId)
    .eq("subject_id", subjectId)
    .eq("held_on", date);
  const [
    { data: batch },
    { data: subject },
    { data: taken },
    enrollments,
    leave,
    arrivals,
    online,
  ] = await Promise.all([
    supabase.from("batches").select("name, courses(name)").eq("id", batchId).maybeSingle(),
    supabase.from("subjects").select("name").eq("id", subjectId).maybeSingle(),
    (entryId
      ? sessionQuery.eq("timetable_entry_id", entryId)
      : sessionQuery.is("timetable_entry_id", null)
    ).maybeSingle(),
    supabase
      .from("enrollments")
      .select("id, student_id, students(full_name, admission_no)")
      .eq("batch_id", batchId)
      .lte("enrolled_on", date)
      .or(`ended_on.is.null,ended_on.gte.${date}`)
      .then(unwrap),
    supabase
      .from("leave_requests")
      .select("student_id")
      .eq("status", "approved")
      .lte("starts_on", date)
      .gte("ends_on", date)
      .then(unwrap),
    supabase
      .from("student_check_ins")
      .select("student_id, created_at")
      .eq("held_on", date)
      .then(unwrap),
    supabase
      .rpc("live_class_attendance", {
        p_batch_id: batchId,
        p_subject_id: subjectId,
        p_on: date,
      })
      .then(unwrap),
  ]);
  if (!batch || !subject) notFound();

  const records = new Map(taken?.attendance_records.map((row) => [row.enrollment_id, row]));
  const corrections = taken
    ? unwrap(
        await supabase
          .from("attendance_corrections")
          .select("id, from_status, to_status, reason, created_at, record_id")
          .in(
            "record_id",
            taken.attendance_records.map(({ id }) => id),
          )
          .order("created_at", { ascending: false }),
      )
    : [];
  const onLeave = new Set(leave.map(({ student_id }) => student_id));
  const arrivedAt = new Map(arrivals.map((row) => [row.student_id, row.created_at]));
  const inLiveClass = new Map(online.map((row) => [row.enrollment_id, row]));
  const students = enrollments
    .map((row) => ({
      id: row.id,
      name: row.students?.full_name ?? "",
      number: row.students?.admission_no ?? "",
      isOnLeave: onLeave.has(row.student_id),
      arrivedAt: arrivedAt.get(row.student_id),
      liveClass: inLiveClass.get(row.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const nameOfRecord = new Map(
    taken?.attendance_records.map((row) => [
      row.id,
      students.find(({ id }) => id === row.enrollment_id)?.name ?? "Former student",
    ]),
  );
  const isSubmitted = taken?.status === "submitted";

  return (
    <>
      <PageHeader
        title={`${batch.courses?.name ?? ""} ${batch.name}: ${subject.name}`}
        description={formatDate(date)}
      />
      {isSubmitted && (
        <Alert>
          <AlertDescription>
            Submitted {formatDateTime(taken.submitted_at, session.timeZone)}. A change needs a
            reason and is recorded.
          </AlertDescription>
        </Alert>
      )}
      {students.length === 0 ? (
        <EmptyState title="No student was enrolled on this date" />
      ) : (
        <ActionForm
          action={saveAttendance}
          submitLabel={isSubmitted ? "Save changes" : "Submit attendance"}
          fields={[
            { type: "hidden", name: "batch_id", value: batchId },
            { type: "hidden", name: "subject_id", value: subjectId },
            { type: "hidden", name: "held_on", value: date },
            { type: "hidden", name: "entry_id", value: entryId ?? "" },
          ]}
        >
          <div className="flex flex-wrap items-start gap-3">
            <MarkAllPresent />
            <CardScanner
              batchId={batchId}
              subjectId={subjectId}
              heldOn={date}
              names={Object.fromEntries(students.map(({ id, name }) => [id, name]))}
            />
          </div>
          <ul className="divide-y rounded-md border">
            {students.map((student) => {
              const record = records.get(student.id);
              return (
                <li
                  key={student.id}
                  className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center"
                >
                  <fieldset className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                    <legend className="contents">
                      <span className="block min-w-48 text-sm sm:float-left">
                        <span className="block font-medium">{student.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {student.number}
                          {student.isOnLeave && ", on approved leave"}
                          {student.arrivedAt &&
                            `, checked in ${formatDateTime(student.arrivedAt, session.timeZone)}`}
                          {student.liveClass &&
                            `, ${student.liveClass.minutes} min in the live class`}
                        </span>
                      </span>
                    </legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-2">
                      {STATUSES.map((status) => (
                        <label key={status} className="flex items-center gap-1.5 text-sm">
                          <input
                            type="radio"
                            name={`status:${student.id}`}
                            value={status}
                            defaultChecked={
                              (record?.status ??
                                student.liveClass?.suggested ??
                                (student.isOnLeave ? "excused" : undefined)) === status
                            }
                            required
                            className="size-4 accent-primary"
                          />
                          {humanize(status)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <Input
                    name={`remarks:${student.id}`}
                    defaultValue={record?.remarks ?? ""}
                    maxLength={300}
                    aria-label={`Remarks for ${student.name}`}
                    placeholder="Remarks"
                    className="lg:w-56"
                  />
                </li>
              );
            })}
          </ul>
          {isSubmitted && (
            <label className="block space-y-1.5 text-sm font-medium">
              Reason for the change
              <Input name="reason" maxLength={500} />
            </label>
          )}
        </ActionForm>
      )}
      {corrections.length > 0 && (
        <Section title="Changes">
          <DataTable
            caption="Changes"
            rows={corrections}
            getRowKey={(row) => row.id}
            emptyState={null}
            columns={[
              {
                id: "time",
                header: "Time",
                cell: (row) => formatDateTime(row.created_at, session.timeZone),
              },
              { id: "student", header: "Student", cell: (row) => nameOfRecord.get(row.record_id) },
              {
                id: "change",
                header: "Change",
                cell: (row) => `${humanize(row.from_status)} to ${humanize(row.to_status)}`,
              },
              { id: "reason", header: "Reason", cell: (row) => row.reason },
            ]}
          />
        </Section>
      )}
    </>
  );
}
