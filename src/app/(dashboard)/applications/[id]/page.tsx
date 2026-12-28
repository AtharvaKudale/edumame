import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { getBatchOptions, getCourseOptions, getYearOptions } from "@/features/academics/options";
import {
  convertApplication,
  decideApplication,
  moveApplication,
  saveApplication,
} from "@/features/admissions/actions";
import { applicationFields } from "@/features/admissions/forms";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Application" };

export default async function ApplicationPage({ params }: PageProps<"/applications/[id]">) {
  const session = await requirePermission("applications.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: application } = await supabase
    .from("admission_applications")
    .select("*, courses(name), academic_years(name)")
    .eq("id", id)
    .maybeSingle();
  if (!application) notFound();

  const { status } = application;
  const isOpen = status === "submitted" || status === "under_review";
  const canManage = can(session.roles, "applications.manage");
  const canDecide = can(session.roles, "applications.approve") && status === "under_review";
  const canConvert = can(session.roles, "admissions.convert") && status === "approved";

  const [courses, years, batches, lookalikes] = await Promise.all([
    getCourseOptions(),
    getYearOptions(),
    canConvert
      ? getBatchOptions({
          courseId: application.course_id,
          yearId: application.academic_year_id,
        })
      : [],
    canConvert
      ? supabase
          .from("students")
          .select("id, full_name, admission_no")
          .eq("date_of_birth", application.date_of_birth)
          .limit(20)
          .then(unwrap)
      : [],
  ]);

  return (
    <>
      <PageHeader
        title={application.applicant_name}
        description={`Application ${application.application_no}`}
        actions={
          <>
            {canManage && isOpen && (
              <FormDialog
                trigger="Edit"
                variant="outline"
                title="Edit application"
                action={saveApplication}
                fields={applicationFields(courses, years.options, application)}
              />
            )}
            {canManage && status === "submitted" && (
              <ActionButton
                action={moveApplication}
                values={{ id, status: "under_review" }}
                label="Start review"
                variant="default"
                size="default"
              />
            )}
            {canManage && (isOpen || status === "approved") && (
              <ActionButton
                action={moveApplication}
                values={{ id, status: "withdrawn" }}
                label="Withdraw"
                size="default"
                confirm={{
                  title: "Withdraw this application?",
                  description: "It cannot be reopened. The family can apply again.",
                }}
              />
            )}
            {canDecide && (
              <>
                <FormDialog
                  trigger="Reject"
                  variant="destructive"
                  title="Reject the application"
                  action={decideApplication}
                  submitLabel="Reject"
                  fields={[
                    { type: "hidden", name: "id", value: id },
                    { type: "hidden", name: "decision", value: "rejected" },
                    { type: "textarea", name: "reason", label: "Reason", required: true },
                  ]}
                />
                <ActionButton
                  action={decideApplication}
                  values={{ id, decision: "approved" }}
                  label="Approve"
                  variant="default"
                  size="default"
                  confirm={{
                    title: "Approve this application?",
                    description: "Admission staff can then create the student.",
                  }}
                />
              </>
            )}
            {canConvert && (
              <FormDialog
                trigger="Admit student"
                title="Admit the student"
                description="Creates the student, links the guardian and enrolls in the batch, all together."
                action={convertApplication}
                submitLabel="Admit"
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "select",
                    name: "batch_id",
                    label: "Batch",
                    required: true,
                    wide: true,
                    options: batches,
                  },
                  ...(lookalikes.length > 0
                    ? [
                        {
                          type: "select",
                          name: "existing_student_id",
                          label: "Existing student",
                          wide: true,
                          hint: "These students have the same birth date. Choose one if it is the same person.",
                          options: lookalikes.map((student) => ({
                            value: student.id,
                            label: `${student.full_name} (${student.admission_no})`,
                          })),
                        } as const,
                        {
                          type: "checkbox",
                          name: "confirm_new",
                          label: "This is a different person, create a new student",
                        } as const,
                      ]
                    : []),
                ]}
              />
            )}
            {application.converted_student_id && (
              <Button asChild>
                <Link href={`/students/${application.converted_student_id}` as Route}>
                  Open student
                </Link>
              </Button>
            )}
          </>
        }
      />
      <Section title="Application">
        <DetailList
          items={[
            ["Status", <StatusBadge key="status" status={status} />],
            ["Course", application.courses?.name],
            ["Academic year", application.academic_years?.name],
            ["Date of birth", formatDate(application.date_of_birth)],
            ["Gender", application.gender && humanize(application.gender)],
            ["Phone", application.phone],
            ["Email", application.email],
            ["Address", application.address],
            ["Review notes", application.review_notes],
          ]}
        />
      </Section>
      <Section title="Guardian">
        <DetailList
          items={[
            ["Name", application.guardian_name],
            ["Relationship", humanize(application.guardian_relationship)],
            ["Phone", application.guardian_phone],
            ["Email", application.guardian_email],
          ]}
        />
      </Section>
      {application.decided_at && (
        <Section title="Decision">
          <DetailList
            items={[
              ["Decided", formatDateTime(application.decided_at, session.timeZone)],
              ["Reason", application.decision_reason],
            ]}
          />
        </Section>
      )}
    </>
  );
}
