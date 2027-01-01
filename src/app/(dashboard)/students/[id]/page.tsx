import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { getBatchOptions } from "@/features/academics/options";
import { GENDERS, RELATIONSHIPS, toOptions } from "@/features/admissions/values";
import {
  addGuardian,
  archiveDocument,
  changeEnrollment,
  enrollStudent,
  inviteGuardian,
  inviteStudent,
  linkGuardian,
  saveStudent,
  unlinkGuardian,
  updateGuardian,
  uploadDocument,
  verifyDocument,
} from "@/features/students/actions";
import { DOCUMENT_KINDS, DOCUMENT_TYPES } from "@/features/students/values";
import { MentorSection } from "@/features/discussions/mentor-section";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDay, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Student" };

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  const session = await requirePermission("students.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("*").eq("id", id).maybeSingle();
  if (!student) notFound();

  const canManage = can(session.roles, "students.manage");

  return (
    <>
      <PageHeader
        title={student.full_name}
        description={`Admission no. ${student.admission_no}`}
        actions={
          canManage && (
            <>
              {!student.user_id && (
                <ActionButton
                  action={inviteStudent}
                  values={{ id }}
                  label="Invite to portal"
                  size="default"
                />
              )}
              <FormDialog
                trigger="Edit"
                variant="outline"
                title="Edit student"
                action={saveStudent}
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "text",
                    name: "full_name",
                    label: "Full name",
                    required: true,
                    defaultValue: student.full_name,
                  },
                  {
                    type: "date",
                    name: "date_of_birth",
                    label: "Date of birth",
                    required: true,
                    defaultValue: student.date_of_birth,
                  },
                  {
                    type: "select",
                    name: "gender",
                    label: "Gender",
                    options: toOptions(GENDERS),
                    defaultValue: student.gender,
                  },
                  { type: "tel", name: "phone", label: "Phone", defaultValue: student.phone },
                  { type: "email", name: "email", label: "Email", defaultValue: student.email },
                  {
                    type: "select",
                    name: "status",
                    label: "Status",
                    required: true,
                    options: toOptions(["active", "alumni", "withdrawn"]),
                    defaultValue: student.status,
                  },
                  {
                    type: "textarea",
                    name: "address",
                    label: "Address",
                    defaultValue: student.address,
                  },
                ]}
              />
            </>
          )
        }
      />
      <Section title="Profile">
        <DetailList
          items={[
            ["Status", <StatusBadge key="status" status={student.status} />],
            ["Date of birth", formatDate(student.date_of_birth)],
            ["Gender", student.gender && humanize(student.gender)],
            ["Phone", student.phone],
            ["Email", student.email],
            ["Address", student.address],
            ["Portal access", student.user_id ? "Yes" : "Not yet"],
          ]}
        />
      </Section>
      <Enrollments
        studentId={id}
        timeZone={session.timeZone}
        canManage={can(session.roles, "enrollments.manage")}
      />
      {can(session.roles, "mentoring.read") && <MentorSection session={session} studentId={id} />}
      {can(session.roles, "guardians.read") && (
        <Guardians studentId={id} canManage={can(session.roles, "guardians.manage")} />
      )}
      {can(session.roles, "student_documents.read") && (
        <Documents studentId={id} instituteId={session.instituteId} timeZone={session.timeZone} />
      )}
    </>
  );
}

type PartProps = { studentId: string; canManage: boolean };

async function Enrollments({ studentId, canManage, timeZone }: PartProps & { timeZone: string }) {
  const supabase = await createClient();
  const [enrollments, batches] = await Promise.all([
    supabase
      .from("enrollments")
      .select(
        `id, status, enrolled_on, ended_on, batches(name, courses(name), academic_years(name)),
         enrollment_history(id, reason, created_at)`,
      )
      .eq("student_id", studentId)
      .order("enrolled_on", { ascending: false })
      .then(unwrap),
    canManage ? getBatchOptions() : [],
  ]);
  return (
    <Section
      title="Enrollments"
      actions={
        canManage && (
          <FormDialog
            trigger="Enroll"
            size="sm"
            title="Enroll in a batch"
            action={enrollStudent}
            submitLabel="Enroll"
            fields={[
              { type: "hidden", name: "student_id", value: studentId },
              {
                type: "select",
                name: "batch_id",
                label: "Batch",
                required: true,
                wide: true,
                options: batches,
              },
              { type: "text", name: "reason", label: "Reason", required: true, wide: true },
            ]}
          />
        )
      }
    >
      <DataTable
        caption="Enrollments"
        rows={enrollments}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No enrollments" />}
        columns={[
          {
            id: "batch",
            header: "Batch",
            cell: (row) => `${row.batches?.courses?.name ?? ""} ${row.batches?.name ?? ""}`,
          },
          { id: "year", header: "Year", cell: (row) => row.batches?.academic_years?.name },
          { id: "from", header: "From", cell: (row) => formatDate(row.enrolled_on) },
          { id: "until", header: "Until", cell: (row) => formatDate(row.ended_on) },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "history",
            header: "History",
            cell: (row) => (
              <span className="block max-w-xs text-xs whitespace-normal">
                {row.enrollment_history
                  .map((entry) => `${formatDay(entry.created_at, timeZone)}: ${entry.reason}`)
                  .join("; ") || "–"}
              </span>
            ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              canManage &&
              row.status === "active" && (
                <FormDialog
                  trigger="Change"
                  size="sm"
                  variant="outline"
                  title="Change the enrollment"
                  description="Move to another batch of the same course and year, or end the enrollment."
                  action={changeEnrollment}
                  fields={[
                    { type: "hidden", name: "id", value: row.id },
                    {
                      type: "select",
                      name: "batch_id",
                      label: "New batch",
                      emptyLabel: "Keep the batch",
                      options: batches,
                    },
                    {
                      type: "select",
                      name: "status",
                      label: "Status",
                      required: true,
                      defaultValue: "active",
                      options: toOptions(["active", "completed", "withdrawn"]),
                    },
                    { type: "text", name: "reason", label: "Reason", required: true, wide: true },
                  ]}
                />
              ),
          },
        ]}
      />
    </Section>
  );
}

async function Guardians({ studentId, canManage }: PartProps) {
  const supabase = await createClient();
  const [links, siblings] = await Promise.all([
    supabase
      .from("student_guardians")
      .select(
        "guardian_id, relationship, is_primary, has_portal_access, guardians(id, full_name, phone, email, user_id)",
      )
      .eq("student_id", studentId)
      .then(unwrap),
    canManage
      ? supabase
          .from("guardians")
          .select("id, full_name, phone")
          .order("full_name")
          .limit(500)
          .then(unwrap)
      : [],
  ]);
  const linked = new Set(links.map(({ guardian_id }) => guardian_id));
  const relationship = {
    type: "select",
    name: "relationship",
    label: "Relationship",
    required: true,
    options: toOptions(RELATIONSHIPS),
    defaultValue: "parent",
  } as const;

  return (
    <Section
      title="Guardians"
      actions={
        canManage && (
          <>
            <FormDialog
              trigger="Link existing"
              size="sm"
              variant="outline"
              title="Link an existing guardian"
              description="Use this for brothers and sisters."
              action={linkGuardian}
              submitLabel="Link"
              fields={[
                { type: "hidden", name: "student_id", value: studentId },
                {
                  type: "select",
                  name: "guardian_id",
                  label: "Guardian",
                  required: true,
                  options: siblings
                    .filter((guardian) => !linked.has(guardian.id))
                    .map((guardian) => ({
                      value: guardian.id,
                      label: `${guardian.full_name} (${guardian.phone})`,
                    })),
                },
                relationship,
              ]}
            />
            <FormDialog
              trigger="Add guardian"
              size="sm"
              title="Add a guardian"
              action={addGuardian}
              submitLabel="Add"
              fields={[
                { type: "hidden", name: "student_id", value: studentId },
                { type: "text", name: "full_name", label: "Full name", required: true },
                relationship,
                { type: "tel", name: "phone", label: "Phone", required: true },
                { type: "email", name: "email", label: "Email" },
              ]}
            />
          </>
        )
      }
    >
      <DataTable
        caption="Guardians"
        rows={links}
        getRowKey={(row) => row.guardian_id}
        emptyState={<EmptyState title="No guardians linked" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => `${row.guardians?.full_name}${row.is_primary ? " (primary)" : ""}`,
          },
          { id: "relationship", header: "Relationship", cell: (row) => humanize(row.relationship) },
          { id: "phone", header: "Phone", cell: (row) => row.guardians?.phone },
          { id: "email", header: "Email", cell: (row) => row.guardians?.email ?? "–" },
          {
            id: "portal",
            header: "Portal",
            cell: (row) =>
              !row.has_portal_access ? "Blocked" : row.guardians?.user_id ? "Yes" : "Not invited",
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              canManage &&
              row.guardians && (
                <div className="flex justify-end gap-2">
                  {!row.guardians.user_id && row.has_portal_access && (
                    <ActionButton
                      action={inviteGuardian}
                      values={{ id: row.guardian_id }}
                      label="Invite"
                    />
                  )}
                  <FormDialog
                    trigger="Edit"
                    size="sm"
                    variant="outline"
                    title="Edit guardian"
                    action={updateGuardian}
                    fields={[
                      { type: "hidden", name: "id", value: row.guardian_id },
                      { type: "hidden", name: "student_id", value: studentId },
                      {
                        type: "text",
                        name: "full_name",
                        label: "Full name",
                        required: true,
                        defaultValue: row.guardians.full_name,
                      },
                      {
                        type: "tel",
                        name: "phone",
                        label: "Phone",
                        required: true,
                        defaultValue: row.guardians.phone,
                      },
                      {
                        type: "email",
                        name: "email",
                        label: "Email",
                        defaultValue: row.guardians.email,
                      },
                      {
                        type: "checkbox",
                        name: "has_portal_access",
                        label: "May see this student in the parent portal",
                        defaultChecked: row.has_portal_access,
                      },
                    ]}
                  />
                  <ActionButton
                    action={unlinkGuardian}
                    values={{ student_id: studentId, guardian_id: row.guardian_id }}
                    label="Remove"
                    variant="destructive"
                    confirm={{
                      title: "Remove this guardian?",
                      description: `${row.guardians.full_name} loses access to this student at once.`,
                    }}
                  />
                </div>
              ),
          },
        ]}
      />
    </Section>
  );
}

async function Documents({
  studentId,
  instituteId,
  timeZone,
}: {
  studentId: string;
  instituteId: string;
  timeZone: string;
}) {
  const supabase = await createClient();
  const documents = unwrap(
    await supabase
      .from("student_documents")
      .select("id, kind, title, size_bytes, verified_at, created_at")
      .eq("student_id", studentId)
      .is("archived_at", null)
      .order("created_at", { ascending: false }),
  );
  return (
    <Section
      title="Documents"
      actions={
        <FormDialog
          trigger="Upload"
          size="sm"
          title="Upload a document"
          action={uploadDocument}
          submitLabel="Upload"
          fields={[
            { type: "hidden", name: "student_id", value: studentId },
            { type: "text", name: "title", label: "Title", required: true },
            {
              type: "select",
              name: "kind",
              label: "Type",
              required: true,
              options: toOptions(DOCUMENT_KINDS),
            },
            {
              type: "file",
              name: "file",
              label: "File",
              required: true,
              bucket: "student-documents",
              folder: `${instituteId}/${studentId}`,
              accept: DOCUMENT_TYPES,
              maxMegabytes: 10,
              hint: "PDF or image, up to 10 MB.",
            },
          ]}
        />
      }
    >
      <DataTable
        caption="Documents"
        rows={documents}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No documents" />}
        columns={[
          { id: "title", header: "Title", cell: (row) => row.title },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          { id: "added", header: "Added", cell: (row) => formatDay(row.created_at, timeZone) },
          { id: "verified", header: "Verified", cell: (row) => (row.verified_at ? "Yes" : "No") },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                <Button asChild size="sm" variant="outline">
                  <a href={`/files/student-document/${row.id}`}>Download</a>
                </Button>
                {!row.verified_at && (
                  <ActionButton action={verifyDocument} values={{ id: row.id }} label="Verify" />
                )}
                <ActionButton
                  action={archiveDocument}
                  values={{ id: row.id }}
                  label="Archive"
                  confirm={{
                    title: "Archive this document?",
                    description: "It leaves this list. The file is kept.",
                  }}
                />
              </div>
            ),
          },
        ]}
      />
    </Section>
  );
}
