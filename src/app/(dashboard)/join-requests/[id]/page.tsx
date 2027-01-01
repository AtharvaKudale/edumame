import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FormDialog } from "@/components/forms/form-dialog";
import type { Field, Option } from "@/components/forms/fields";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS, STAFF_ROLES } from "@/config/roles";
import { getBatchOptions, getCourseOptions, getYearOptions } from "@/features/academics/options";
import {
  admitRequest,
  approveParent,
  approveStaff,
  forwardRequest,
  rejectRequest,
} from "@/features/onboarding/actions";
import { JOIN_KIND_LABELS, type JoinKind } from "@/features/onboarding/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import { isUuid, likePattern } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Request to join" };

async function loadRequest(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("join_requests")
    .select(
      `id, kind, status, full_name, email, phone, message, date_of_birth, gender, address, course_id, guardian_name,
      guardian_phone, guardian_email, relationship, child_name, child_date_of_birth, child_admission_no, position_wanted,
      decision_reason, decided_at, application_id, student_id, created_at, courses(name)`,
    )
    .eq("id", id)
    .maybeSingle();
  return data;
}
type Detail = [label: string, value: React.ReactNode];
type Request = NonNullable<Awaited<ReturnType<typeof loadRequest>>>;

export default async function JoinRequestPage({ params }: PageProps<"/join-requests/[id]">) {
  const session = await requirePermission("join_requests.manage");
  const { id } = await params;
  const request = isUuid(id) ? await loadRequest(id) : null;
  if (!request) notFound();
  const kind = request.kind as JoinKind;

  return (
    <>
      <PageHeader
        title={request.full_name}
        description={`${JOIN_KIND_LABELS[kind]}, sent ${formatDateTime(request.created_at, session.timeZone)}`}
        actions={
          <>
            {request.status === "pending" && (
              <>
                <FormDialog
                  trigger="Reject"
                  variant="destructive"
                  title="Reject the request"
                  action={rejectRequest}
                  submitLabel="Reject"
                  fields={[
                    { type: "hidden", name: "id", value: id },
                    {
                      type: "textarea",
                      name: "reason",
                      label: "Reason",
                      required: true,
                      hint: "The person reads this on the page of the request.",
                    },
                  ]}
                />
                {kind === "student" && <StudentActions request={request} session={session} />}
                {kind === "parent" && <ParentAction request={request} session={session} />}
                {kind === "staff" && <StaffAction request={request} />}
              </>
            )}
            {request.student_id && (
              <Button asChild>
                <Link href={`/students/${request.student_id}` as Route}>Open student</Link>
              </Button>
            )}
            {request.status === "in_admission" && (
              <Button asChild>
                <Link href={`/applications/${request.application_id}` as Route}>
                  Open application
                </Link>
              </Button>
            )}
          </>
        }
      />
      <Section title="Request">
        <DetailList
          items={[
            ["Status", <StatusBadge key="status" status={request.status} />],
            ["Email", request.email],
            ["Phone", request.phone],
            ...(kind === "student"
              ? ([
                  ["Course", request.courses?.name],
                  ["Date of birth", formatDate(request.date_of_birth)],
                  ["Gender", request.gender && humanize(request.gender)],
                  ["Address", request.address],
                ] satisfies Detail[])
              : []),
            ...(kind === "staff" ? ([["Work", request.position_wanted]] satisfies Detail[]) : []),
            ["Message", request.message],
          ]}
        />
      </Section>
      {kind === "student" && (
        <Section title="Guardian">
          <DetailList
            items={[
              ["Name", request.guardian_name],
              ["Relationship", request.relationship && humanize(request.relationship)],
              ["Phone", request.guardian_phone],
              ["Email", request.guardian_email],
            ]}
          />
        </Section>
      )}
      {kind === "parent" && (
        <Section title="Student named in the request">
          <DetailList
            items={[
              ["Name", request.child_name],
              ["Date of birth", formatDate(request.child_date_of_birth)],
              ["Admission number", request.child_admission_no],
              ["Relationship", request.relationship && humanize(request.relationship)],
            ]}
          />
        </Section>
      )}
      {request.decided_at && (
        <Section title="Decision">
          <DetailList
            items={[
              ["Decided", formatDateTime(request.decided_at, session.timeZone)],
              ["Reason", request.decision_reason],
            ]}
          />
        </Section>
      )}
    </>
  );
}

type PartProps = { request: Request; session: Session };

/** An administrator admits in one step. Admission staff prepare an application, which needs approval. */
async function StudentActions({ request, session }: PartProps) {
  if (!can(session.roles, "applications.approve")) {
    const [courses, years] = await Promise.all([getCourseOptions(), getYearOptions()]);
    return (
      <FormDialog
        trigger="Create application"
        title="Create an application"
        description="An administrator approves it, and then you can admit the student."
        action={forwardRequest}
        submitLabel="Create"
        fields={[
          { type: "hidden", name: "id", value: request.id },
          {
            type: "select",
            name: "course_id",
            label: "Course",
            required: true,
            options: courses,
            defaultValue: request.course_id,
          },
          {
            type: "select",
            name: "academic_year_id",
            label: "Academic year",
            required: true,
            options: years.options,
            defaultValue: years.currentId,
          },
        ]}
      />
    );
  }

  const supabase = await createClient();
  const [allBatches, courseBatches, lookalikes] = await Promise.all([
    getBatchOptions(),
    request.course_id ? getBatchOptions({ courseId: request.course_id }) : [],
    supabase
      .from("students")
      .select("id, full_name, admission_no")
      .eq("date_of_birth", request.date_of_birth!)
      .limit(20)
      .then(unwrap),
  ]);
  // The batches of the wanted course come first.
  const wanted = new Set(courseBatches.map(({ value }) => value));
  const batches = [...courseBatches, ...allBatches.filter(({ value }) => !wanted.has(value))];
  const lookalikeFields: Field[] =
    lookalikes.length > 0
      ? [
          {
            type: "select",
            name: "existing_student_id",
            label: "Existing student",
            wide: true,
            hint: "These students have the same birth date. Choose one if it is the same person.",
            options: lookalikes.map(toStudentOption),
          },
          {
            type: "checkbox",
            name: "confirm_new",
            label: "This is a different person, create a new student",
          },
        ]
      : [];
  return (
    <FormDialog
      trigger="Admit student"
      title="Admit the student"
      description="Approves the admission, creates the student and the guardian, enrolls in the batch and sends the invitations."
      action={admitRequest}
      submitLabel="Admit"
      fields={[
        { type: "hidden", name: "id", value: request.id },
        {
          type: "select",
          name: "batch_id",
          label: "Batch",
          required: true,
          wide: true,
          options: batches,
        },
        ...lookalikeFields,
      ]}
    />
  );
}

async function ParentAction({ request }: PartProps) {
  const supabase = await createClient();
  const columns = "id, full_name, admission_no";
  const byDetails = supabase
    .from("students")
    .select(columns)
    .or(
      `date_of_birth.eq.${request.child_date_of_birth},full_name.ilike.${likePattern(request.child_name ?? "")}`,
    )
    .limit(50);
  const byNumber = supabase
    .from("students")
    .select(columns)
    .eq("admission_no", request.child_admission_no ?? "");
  const found = (await Promise.all([byNumber.then(unwrap), byDetails.then(unwrap)])).flat();
  const students = [...new Map(found.map((student) => [student.id, student])).values()];
  if (students.length === 0) {
    return (
      <p className="max-w-xs text-sm text-muted-foreground">
        No student has this name, birth date or admission number. Admit the student first, or check
        the details with the parent.
      </p>
    );
  }
  return (
    <FormDialog
      trigger="Approve"
      title="Link the parent to the student"
      description="The parent then sees the attendance, fees and results of this student. Make sure that this is the right family."
      action={approveParent}
      submitLabel="Approve and invite"
      fields={[
        { type: "hidden", name: "id", value: request.id },
        {
          type: "select",
          name: "student_id",
          label: "Student",
          required: true,
          wide: true,
          options: students.map(toStudentOption),
          hint: "Students with the same name, birth date or admission number.",
        },
      ]}
    />
  );
}

function StaffAction({ request }: { request: Request }) {
  return (
    <FormDialog
      trigger="Approve"
      title="Invite as staff"
      description={`${request.full_name} receives an email to choose a password. Add the staff record afterwards on the Staff page.`}
      action={approveStaff}
      submitLabel="Approve and invite"
      fields={[
        { type: "hidden", name: "id", value: request.id },
        {
          type: "checkboxes",
          name: "role_keys",
          label: "Roles",
          options: STAFF_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] })),
        },
      ]}
    />
  );
}

const toStudentOption = (student: {
  id: string;
  full_name: string;
  admission_no: string;
}): Option => ({ value: student.id, label: `${student.full_name} (${student.admission_no})` });
