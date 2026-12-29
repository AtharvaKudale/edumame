import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { toOptions } from "@/features/admissions/values";
import { issueCertificate } from "@/features/services/actions";
import { CERTIFICATE_KINDS, certificateDraft } from "@/features/services/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { isUuid, likePattern, oneOf, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Issue certificate" };

export default async function NewCertificatePage({ searchParams }: PageProps<"/certificates/new">) {
  const session = await requirePermission("certificates.manage");
  const { q, get } = readListParams(await searchParams);
  const kind = oneOf(get("kind"), CERTIFICATE_KINDS) ?? "bonafide";
  const studentId = get("student");
  const supabase = await createClient();
  const { data: student } = isUuid(studentId)
    ? await supabase
        .from("students")
        .select(
          `id, full_name, admission_no, date_of_birth,
           enrollments(enrolled_on, batches(name, courses(name), academic_years(name)))`,
        )
        .eq("id", studentId)
        .order("enrolled_on", { referencedTable: "enrollments", ascending: false })
        .maybeSingle()
    : { data: null };

  if (!student) {
    const matches = q
      ? unwrap(
          await supabase
            .from("students")
            .select("id, full_name, admission_no")
            .or(`full_name.ilike.${likePattern(q)},admission_no.ilike.${likePattern(q)}`)
            .order("full_name")
            .limit(20),
        )
      : [];
    return (
      <>
        <PageHeader title="Issue certificate" description="Find the student first." />
        <ListToolbar
          action={"/certificates/new" as Route}
          search={{ value: q, label: "Search name or admission no." }}
        />
        {matches.length > 0 ? (
          <ul className="divide-y rounded-md border">
            {matches.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/certificates/new?student=${row.id}` as Route}
                  className="flex justify-between gap-4 p-3 text-sm hover:bg-accent"
                >
                  <span className="font-medium">{row.full_name}</span>
                  <span className="text-muted-foreground">{row.admission_no}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          q && <EmptyState title="No student found" />
        )}
      </>
    );
  }

  const batch = student.enrollments[0]?.batches;
  const draft = certificateDraft(kind, {
    name: student.full_name,
    admissionNo: student.admission_no,
    birth: formatDate(student.date_of_birth),
    course: batch?.courses?.name ?? "…",
    year: batch?.academic_years?.name ?? "…",
    institute: session.instituteName,
  });
  return (
    <>
      <PageHeader title="Issue certificate" description={student.full_name} />
      <ListToolbar
        action={"/certificates/new" as Route}
        hidden={{ student: student.id }}
        filters={[
          {
            type: "select",
            name: "kind",
            label: "Type",
            value: kind,
            options: toOptions(CERTIFICATE_KINDS),
          },
        ]}
      />
      <Section title="Text">
        <ActionForm
          key={kind}
          action={issueCertificate}
          submitLabel="Issue certificate"
          columns={1}
          fields={[
            { type: "hidden", name: "student_id", value: student.id },
            { type: "hidden", name: "kind", value: kind },
            {
              type: "text",
              name: "title",
              label: "Title",
              required: true,
              defaultValue: draft.title,
            },
            {
              type: "textarea",
              name: "body",
              label: "Text",
              required: true,
              rows: 8,
              hint: "Check every word. An issued certificate cannot be edited, only revoked.",
              defaultValue: draft.body,
            },
          ]}
        />
      </Section>
    </>
  );
}
