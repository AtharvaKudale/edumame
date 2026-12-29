import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionForm } from "@/components/forms/action-form";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { ROLE_LABELS } from "@/config/roles";
import { changePassword, saveProfile } from "@/features/auth/actions";
import { requireSession } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, humanize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My profile" };

const ASK = "To correct these details, ask the institute.";

export default async function ProfilePage() {
  const session = await requireSession();
  const supabase = await createClient();
  const [profile, staff, students, guardians] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("id", session.userId)
      .single()
      .then(unwrap),
    supabase
      .from("staff_profiles")
      .select("employee_no, designation, joined_on")
      .eq("institute_id", session.instituteId)
      .eq("user_id", session.userId)
      .then(unwrap),
    supabase
      .from("students")
      .select("id, admission_no, full_name, date_of_birth, gender, phone, email, address")
      .eq("institute_id", session.instituteId)
      .eq("user_id", session.userId)
      .then(unwrap),
    supabase
      .from("guardians")
      .select(
        "id, full_name, phone, email, student_guardians(relationship, students(id, full_name))",
      )
      .eq("institute_id", session.instituteId)
      .eq("user_id", session.userId)
      .then(unwrap),
  ]);
  const isStaff = session.roles.some((role) => role !== "student" && role !== "parent");

  return (
    <>
      <PageHeader title="My profile" />
      <Section title="Account">
        <DetailList
          items={[
            ["Name", session.name],
            ["Sign-in email", session.email],
            ["Role", session.roles.map((role) => ROLE_LABELS[role]).join(", ")],
          ]}
        />
      </Section>
      {isStaff && (
        <Section title="Contact details">
          <ActionForm
            action={saveProfile}
            submitLabel="Save details"
            fields={[
              {
                type: "text",
                name: "full_name",
                label: "Full name",
                required: true,
                defaultValue: profile.full_name,
              },
              {
                type: "tel",
                name: "phone",
                label: "Phone",
                hint: "Administrators see it in the staff list.",
                defaultValue: profile.phone,
              },
            ]}
          />
        </Section>
      )}
      {staff.map((row) => (
        <Section key={row.employee_no} title="Employment">
          <DetailList
            items={[
              ["Employee no.", row.employee_no],
              ["Designation", row.designation],
              ["Joined", formatDate(row.joined_on)],
            ]}
          />
        </Section>
      ))}
      {students.map((row) => (
        <Section key={row.id} title="Student record">
          <div className="space-y-4">
            <DetailList
              items={[
                ["Name", row.full_name],
                ["Admission no.", row.admission_no],
                ["Date of birth", formatDate(row.date_of_birth)],
                ["Gender", row.gender && humanize(row.gender)],
                ["Phone", row.phone],
                ["Email", row.email],
                ["Address", row.address],
              ]}
            />
            <p className="text-sm text-muted-foreground">
              {ASK}{" "}
              <Link href={`/students/${row.id}` as Route} className="text-primary underline">
                See my enrollments
              </Link>
            </p>
          </div>
        </Section>
      ))}
      {guardians.map((row) => (
        <Section key={row.id} title="Guardian record">
          <div className="space-y-4">
            <DetailList
              items={[
                ["Name", row.full_name],
                ["Phone", row.phone],
                ["Email", row.email],
              ]}
            />
            <ul aria-label="Children" className="divide-y border-t text-sm">
              {row.student_guardians.map(
                ({ relationship, students: child }) =>
                  child && (
                    <li key={child.id} className="flex justify-between gap-2 py-2">
                      <Link
                        href={`/students/${child.id}` as Route}
                        className="text-primary hover:underline"
                      >
                        {child.full_name}
                      </Link>
                      <span className="text-muted-foreground">
                        Your relationship: {humanize(relationship)}
                      </span>
                    </li>
                  ),
              )}
            </ul>
            <p className="text-sm text-muted-foreground">{ASK}</p>
          </div>
        </Section>
      ))}
      <Section title="Change password">
        <ActionForm
          action={changePassword}
          submitLabel="Change password"
          resetOnSuccess
          fields={[
            {
              type: "password",
              name: "current",
              label: "Current password",
              required: true,
              wide: true,
              autoComplete: "current-password",
            },
            {
              type: "password",
              name: "password",
              label: "New password",
              required: true,
              autoComplete: "new-password",
              hint: "At least 10 characters, with letters and numbers.",
            },
            {
              type: "password",
              name: "confirmation",
              label: "Repeat the password",
              required: true,
              autoComplete: "new-password",
              hint: "Your other devices are signed out.",
            },
          ]}
        />
      </Section>
    </>
  );
}
