import { InfoIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FormDialog } from "@/components/forms/form-dialog";
import { DetailList, Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getCourseOptions, getYearOptions } from "@/features/academics/options";
import { addFollowup, saveApplication, saveEnquiry } from "@/features/admissions/actions";
import { applicationFields, enquiryFields } from "@/features/admissions/forms";
import { getOwnerOptions } from "@/features/admissions/options";
import { FOLLOWUP_CHANNELS, FOLLOWUP_OUTCOMES, toOptions } from "@/features/admissions/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params }: PageProps<"/enquiries/[id]">) {
  const session = await requirePermission("enquiries.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: enquiry } = await supabase
    .from("enquiries")
    .select(
      `*, courses(name), enquiry_followups(id, channel, notes, outcome, next_follow_up_on, completed_at, created_at),
       admission_applications(id, application_no, status)`,
    )
    .eq("id", id)
    .order("created_at", { referencedTable: "enquiry_followups", ascending: false })
    .maybeSingle();
  if (!enquiry) notFound();

  const [courses, years, owners, matches] = await Promise.all([
    getCourseOptions(),
    getYearOptions(),
    getOwnerOptions(session.instituteId),
    supabase
      .rpc("find_enquiry_matches", {
        p_institute_id: session.instituteId,
        p_phone: enquiry.phone,
        p_except: enquiry.id,
      })
      .then(unwrap),
  ]);
  const canManage = can(session.roles, "enquiries.manage");
  const openApplication = enquiry.admission_applications.find(
    ({ status }) => status !== "rejected" && status !== "withdrawn",
  );

  return (
    <>
      <PageHeader
        title={enquiry.prospect_name}
        actions={
          canManage && (
            <>
              <FormDialog
                trigger="Edit"
                variant="outline"
                title="Edit enquiry"
                action={saveEnquiry}
                fields={enquiryFields(courses, owners, enquiry)}
              />
              {openApplication ? (
                <Button asChild>
                  <Link href={`/applications/${openApplication.id}` as Route}>
                    Open application
                  </Link>
                </Button>
              ) : (
                can(session.roles, "applications.manage") && (
                  <FormDialog
                    trigger="Create application"
                    title="Create an application"
                    action={saveApplication}
                    submitLabel="Create"
                    fields={applicationFields(courses, years.options, {
                      enquiry_id: enquiry.id,
                      applicant_name: enquiry.prospect_name,
                      guardian_phone: enquiry.phone,
                      email: enquiry.email,
                      course_id: enquiry.course_id ?? undefined,
                      academic_year_id: years.currentId,
                    })}
                  />
                )
              )}
            </>
          )
        }
      />
      {matches.length > 0 && (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>Other enquiries use this phone number</AlertTitle>
          <AlertDescription>
            <ul>
              {matches.map((match) => (
                <li key={match.id}>
                  <Link href={`/enquiries/${match.id}` as Route} className="underline">
                    {match.prospect_name}
                  </Link>{" "}
                  ({humanize(match.status)})
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <Section title="Overview">
        <DetailList
          items={[
            ["Status", <StatusBadge key="status" status={enquiry.status} />],
            ["Phone", enquiry.phone],
            ["Email", enquiry.email],
            ["Course of interest", enquiry.courses?.name],
            ["Source", humanize(enquiry.source)],
            ["Owner", owners.find(({ value }) => value === enquiry.owner_id)?.label],
            ["Received", formatDateTime(enquiry.created_at, session.timeZone)],
            ["Notes", enquiry.notes],
          ]}
        />
      </Section>
      <Section
        title="Follow-ups"
        actions={
          canManage && (
            <FormDialog
              trigger="Add follow-up"
              size="sm"
              title="Add a follow-up"
              description="Saving it closes the reminders that were open."
              action={addFollowup}
              fields={[
                { type: "hidden", name: "enquiry_id", value: enquiry.id },
                {
                  type: "select",
                  name: "channel",
                  label: "Channel",
                  required: true,
                  options: toOptions(FOLLOWUP_CHANNELS),
                  defaultValue: "call",
                },
                {
                  type: "select",
                  name: "outcome",
                  label: "Outcome",
                  options: toOptions(FOLLOWUP_OUTCOMES),
                },
                { type: "textarea", name: "notes", label: "Notes", required: true },
                {
                  type: "date",
                  name: "next_follow_up_on",
                  label: "Next follow-up",
                  min: session.today,
                },
              ]}
            />
          )
        }
      >
        {enquiry.enquiry_followups.length === 0 ? (
          <EmptyState title="No follow-ups yet" />
        ) : (
          <ol className="divide-y">
            {enquiry.enquiry_followups.map((followup) => (
              <li key={followup.id} className="space-y-1 py-3 text-sm first:pt-0 last:pb-0">
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(followup.created_at, session.timeZone)} ·{" "}
                  {humanize(followup.channel)}
                  {followup.outcome && ` · ${humanize(followup.outcome)}`}
                </p>
                <p className="whitespace-pre-wrap">{followup.notes}</p>
                {followup.next_follow_up_on && (
                  <p className="text-xs">
                    Next: {formatDate(followup.next_follow_up_on)}
                    {followup.completed_at && " (done)"}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
}
