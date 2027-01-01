import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionButton } from "@/components/forms/action-button";
import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { WEEKDAYS } from "@/config/weekdays";
import { getSubjectOptions } from "@/features/academics/options";
import { addTask, removeTask, setTaskDone, updateTask } from "@/features/planner/actions";
import { addDays, startOfWeek } from "@/features/planner/week";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, isoToZoned, zonedToIso } from "@/lib/format";
import { isIsoDate, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Study planner" };

export default async function PlannerPage({ searchParams }: PageProps<"/planner">) {
  const session = await requirePermission("planner.read");
  const { get } = readListParams(await searchParams);
  const day = get("week");
  const monday = startOfWeek(isIsoDate(day) ? day : session.today);
  const sunday = addDays(monday, 6);
  const canWrite = can(session.roles, "planner.write");
  const supabase = await createClient();
  const from = zonedToIso(`${monday}T00:00`, session.timeZone);
  const until = zonedToIso(`${addDays(monday, 7)}T00:00`, session.timeZone);
  const students = unwrap(
    await supabase
      .from("students")
      .select("id, full_name, enrollments(batch_id, status)")
      .order("full_name"),
  );
  const student = students.find(({ id }) => id === get("student")) ?? students[0];
  if (!student) {
    return (
      <>
        <PageHeader title="Study planner" />
        <EmptyState
          title="No student is linked to your account"
          description="Ask the institute to link it."
        />
      </>
    );
  }
  const batches = student.enrollments
    .filter(({ status }) => status === "active")
    .map(({ batch_id }) => batch_id);
  const [tasks, assignments, exams, subjects] = await Promise.all([
    supabase
      .from("study_tasks")
      .select("id, title, subject_id, planned_on, minutes, done_at")
      .eq("student_id", student.id)
      .gte("planned_on", monday)
      .lte("planned_on", sunday)
      .order("created_at")
      .then(unwrap),
    supabase
      .from("assignments")
      .select("id, title, due_at")
      .in("batch_id", batches)
      .gte("due_at", from)
      .lt("due_at", until)
      .order("due_at")
      .then(unwrap),
    supabase
      .from("exams")
      .select("id, title, opens_at, exam_batches(batch_id)")
      .eq("status", "published")
      .gte("opens_at", from)
      .lt("opens_at", until)
      .order("opens_at")
      .then(unwrap),
    getSubjectOptions(),
  ]);
  const names = new Map(subjects.map(({ value, label }) => [value, label]));
  const dayOf = (time: string) => isoToZoned(time, session.timeZone).slice(0, 10);
  const deadlines = [
    ...assignments.map((row) => ({
      day: dayOf(row.due_at),
      text: `Due: ${row.title}`,
      href: `/assignments/${row.id}`,
    })),
    // A parent sees the exams of every child, so each child gets only those of its own batches.
    ...exams
      .filter((row) => row.exam_batches.some(({ batch_id }) => batches.includes(batch_id)))
      .map((row) => ({
        day: dayOf(row.opens_at),
        text: `Exam: ${row.title}`,
        href: `/exams/${row.id}`,
      })),
  ];
  const fields = (task: {
    title?: string;
    subject_id?: string | null;
    planned_on: string;
    minutes?: number | null;
  }): Field[] => [
    {
      type: "text",
      name: "title",
      label: "What to study",
      required: true,
      wide: true,
      defaultValue: task.title,
    },
    {
      type: "select",
      name: "subject_id",
      label: "Subject",
      options: subjects,
      defaultValue: task.subject_id,
    },
    {
      type: "date",
      name: "planned_on",
      label: "Day",
      required: true,
      defaultValue: task.planned_on,
    },
    {
      type: "number",
      name: "minutes",
      label: "Minutes",
      min: 5,
      max: 720,
      defaultValue: task.minutes,
    },
  ];
  const done = tasks.filter(({ done_at }) => done_at).length;
  const weekHref = (start: string) =>
    `/planner?week=${start}${students.length > 1 ? `&student=${student.id}` : ""}` as Route;

  return (
    <>
      <PageHeader
        title="Study planner"
        description={`${formatDate(monday)} to ${formatDate(sunday)}: ${done} of ${tasks.length} done`}
        actions={
          canWrite && (
            <FormDialog
              trigger="Add to plan"
              title="Add to the plan"
              action={addTask}
              submitLabel="Add"
              fields={fields({
                planned_on:
                  session.today >= monday && session.today <= sunday ? session.today : monday,
              })}
            />
          )
        }
      />
      {students.length > 1 && (
        <ListToolbar
          action="/planner"
          hidden={{ week: monday }}
          filters={[
            {
              type: "select",
              name: "student",
              label: "Student",
              value: student.id,
              options: students.map(({ id, full_name }) => ({ value: id, label: full_name })),
            },
          ]}
        />
      )}
      <nav aria-label="Weeks" className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href={weekHref(addDays(monday, -7))}>Week before</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={weekHref(session.today)}>This week</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href={weekHref(addDays(monday, 7))}>Next week</Link>
        </Button>
      </nav>
      <div className="grid gap-4 *:min-w-0 sm:grid-cols-2 xl:grid-cols-3">
        {WEEKDAYS.map((weekday, index) => {
          const date = addDays(monday, index);
          const own = tasks.filter(({ planned_on }) => planned_on === date);
          const due = deadlines.filter((item) => item.day === date);
          return (
            <Section
              key={date}
              title={`${weekday}, ${formatDate(date)}${date === session.today ? " (today)" : ""}`}
            >
              <ul className="divide-y text-sm">
                {due.map((item) => (
                  <li key={item.href} className="py-2">
                    <Link href={item.href as Route} className="text-primary hover:underline">
                      {item.text}
                    </Link>
                  </li>
                ))}
                {own.map((task) => (
                  <li key={task.id} className="space-y-2 py-2">
                    <p>
                      <span className={task.done_at ? "line-through" : "font-medium"}>
                        {task.title}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {[
                          names.get(task.subject_id ?? ""),
                          task.minutes && `${task.minutes} minutes`,
                          task.done_at && "done",
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </p>
                    {canWrite && (
                      <div className="flex flex-wrap gap-2">
                        <ActionButton
                          action={setTaskDone}
                          values={{ id: task.id, done: task.done_at ? "no" : "yes" }}
                          label={task.done_at ? "Not done" : "Done"}
                        />
                        <FormDialog
                          trigger="Edit"
                          size="sm"
                          variant="outline"
                          title="Change the plan"
                          action={updateTask}
                          fields={[{ type: "hidden", name: "id", value: task.id }, ...fields(task)]}
                        />
                        <ActionButton action={removeTask} values={{ id: task.id }} label="Remove" />
                      </div>
                    )}
                  </li>
                ))}
                {own.length + due.length === 0 && (
                  <li className="py-2 text-muted-foreground">Nothing planned</li>
                )}
              </ul>
            </Section>
          );
        })}
      </div>
    </>
  );
}
