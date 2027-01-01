import type { Metadata } from "next";

import { ActionForm } from "@/components/forms/action-form";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { MarkAllPresent } from "@/features/attendance/mark-all";
import { saveStaffAttendance } from "@/features/staff/actions";
import { loadStaff } from "@/features/staff/load-staff";
import { monthOf, STAFF_ATTENDANCE } from "@/features/staff/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, humanize } from "@/lib/format";
import { isIsoDate, oneOf, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff attendance" };

export default async function StaffAttendancePage({
  searchParams,
}: PageProps<"/staff-attendance">) {
  const session = await requirePermission("staff_attendance.manage");
  const { get } = readListParams(await searchParams);
  const requested = get("date");
  const date = isIsoDate(requested) && requested <= session.today ? requested : session.today;
  const tab = oneOf(get("tab"), ["month"]) ?? "day";

  return (
    <>
      <PageHeader title="Staff attendance" description={formatDate(date)} />
      <LinkTabs
        label="Staff attendance"
        current={tab}
        tabs={[
          { value: "day", label: "Day", href: `/staff-attendance?date=${date}` },
          { value: "month", label: "Month", href: `/staff-attendance?tab=month&date=${date}` },
        ]}
      />
      <ListToolbar
        action="/staff-attendance"
        hidden={tab === "month" ? { tab } : undefined}
        filters={[{ type: "date", name: "date", label: "Date", value: date }]}
      />
      {tab === "day" ? (
        <Day session={session} date={date} />
      ) : (
        <Month session={session} date={date} />
      )}
    </>
  );
}

type Props = { session: Session; date: string };

async function Day({ session, date }: Props) {
  const supabase = await createClient();
  const [people, marked, leave] = await Promise.all([
    loadStaff(session),
    supabase
      .from("staff_attendance")
      .select("staff_id, status, remarks")
      .eq("held_on", date)
      .then(unwrap),
    supabase
      .from("staff_leave_requests")
      .select("staff_id, kind")
      .eq("status", "approved")
      .lte("starts_on", date)
      .gte("ends_on", date)
      .then(unwrap),
  ]);
  const records = new Map(marked.map((row) => [row.staff_id, row]));
  const onLeave = new Map(leave.map((row) => [row.staff_id, row.kind]));
  const staff = people.filter(
    (person) =>
      (person.joined_on ?? date) <= date &&
      (person.left_on ? person.left_on >= date : person.employment_status === "active"),
  );
  if (staff.length === 0) {
    return (
      <EmptyState
        title="No staff records"
        description="Add a record for each person on the Staff page first."
      />
    );
  }
  return (
    <ActionForm
      key={date}
      action={saveStaffAttendance}
      submitLabel="Save attendance"
      fields={[{ type: "hidden", name: "held_on", value: date }]}
    >
      <MarkAllPresent />
      <ul className="divide-y rounded-xl border bg-card">
        {staff.map((person) => {
          const record = records.get(person.id);
          const kind = onLeave.get(person.id);
          const current = record?.status ?? (kind ? "leave" : undefined);
          return (
            <li key={person.id} className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
              <fieldset className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                <legend className="contents">
                  <span className="block min-w-56 text-sm sm:float-left">
                    <span className="block font-medium">{person.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[person.employee_no, person.designation, kind && `on approved ${kind} leave`]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </span>
                </legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {STAFF_ATTENDANCE.map((status) => (
                    <label key={status} className="flex items-center gap-1.5 text-sm">
                      <input
                        type="radio"
                        name={`status:${person.id}`}
                        value={status}
                        defaultChecked={current === status}
                        className="size-4 accent-primary"
                      />
                      {humanize(status)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Input
                name={`remarks:${person.id}`}
                defaultValue={record?.remarks ?? ""}
                maxLength={300}
                aria-label={`Remarks for ${person.name}`}
                placeholder="Remarks"
                className="lg:w-56"
              />
            </li>
          );
        })}
      </ul>
    </ActionForm>
  );
}

async function Month({ session, date }: Props) {
  const supabase = await createClient();
  const { from, to } = monthOf(date);
  const [staff, summary] = await Promise.all([
    loadStaff(session),
    supabase
      .rpc("staff_attendance_summary", {
        p_institute_id: session.instituteId,
        p_from: from,
        p_to: to,
      })
      .then(unwrap),
  ]);
  const totals = new Map(summary.map((row) => [row.staff_id, row]));
  const rows = staff
    .map((person) => ({ ...person, days: totals.get(person.id) }))
    .filter((row) => row.employment_status === "active" || row.days);
  return (
    <DataTable
      caption={`Attendance from ${formatDate(from)} to ${formatDate(to)}`}
      rows={rows}
      getRowKey={(row) => row.id}
      emptyState={<EmptyState title="No staff records" />}
      columns={[
        { id: "name", header: "Name", cell: (row) => row.name },
        { id: "number", header: "Employee no.", cell: (row) => row.employee_no },
        ...(["present", "half_day", "absent", "on_leave"] as const).map(
          (status) =>
            ({
              id: status,
              header: humanize(status),
              align: "end",
              cell: (row: (typeof rows)[number]) => row.days?.[status] ?? 0,
            }) as const,
        ),
      ]}
    />
  );
}
