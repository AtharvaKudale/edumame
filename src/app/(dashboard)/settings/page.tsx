import type { Metadata } from "next";

import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { saveInstitute, uploadLogo } from "@/features/institute/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Institute settings" };

export default async function SettingsPage() {
  const session = await requirePermission("institute.manage");
  const supabase = await createClient();
  const settings = unwrap(
    await supabase
      .from("institute_settings")
      .select("*")
      .eq("institute_id", session.instituteId)
      .single(),
  );
  const timeZones = Intl.supportedValuesOf("timeZone");
  // Browsers and databases use both names for the same zone.
  const zones = timeZones.includes(settings.time_zone)
    ? timeZones
    : [settings.time_zone, ...timeZones];

  return (
    <>
      <PageHeader title="Institute settings" />
      <Section title="Profile">
        <ActionForm
          action={saveInstitute}
          submitLabel="Save settings"
          fields={[
            {
              type: "text",
              name: "name",
              label: "Institute name",
              required: true,
              wide: true,
              defaultValue: session.instituteName,
            },
            { type: "email", name: "email", label: "Email", defaultValue: settings.email },
            { type: "tel", name: "phone", label: "Phone", defaultValue: settings.phone },
            { type: "url", name: "website", label: "Website", defaultValue: settings.website },
            {
              type: "select",
              name: "time_zone",
              label: "Time zone",
              required: true,
              defaultValue: settings.time_zone,
              options: zones.map((zone) => ({ value: zone, label: zone })),
            },
            {
              type: "text",
              name: "currency",
              label: "Currency",
              required: true,
              hint: "Three-letter code. Do not change it after invoices exist.",
              defaultValue: settings.currency,
            },
            {
              type: "number",
              name: "attendance_edit_hours",
              label: "Attendance edit window (hours)",
              required: true,
              min: 0,
              max: 720,
              hint: "How long teachers can change submitted attendance.",
              defaultValue: settings.attendance_edit_hours,
            },
            { type: "textarea", name: "address", label: "Address", defaultValue: settings.address },
          ]}
        />
      </Section>
      <Section title="Logo">
        {session.logoPath && (
          // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
          <img
            src={`/files/logo/${session.instituteId}`}
            alt="Current logo"
            className="mb-4 h-16 w-auto"
          />
        )}
        <ActionForm
          action={uploadLogo}
          submitLabel="Upload logo"
          fields={[
            {
              type: "file",
              name: "logo",
              label: "Image",
              required: true,
              bucket: "institute-assets",
              folder: `${session.instituteId}/logo`,
              accept: ["image/png", "image/jpeg", "image/webp"],
              maxMegabytes: 1,
              hint: "PNG, JPEG or WebP, up to 1 MB.",
            },
          ]}
        />
      </Section>
    </>
  );
}
