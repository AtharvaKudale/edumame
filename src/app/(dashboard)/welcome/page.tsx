import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm } from "@/components/forms/action-form";
import type { Field } from "@/components/forms/fields";
import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { ROLE_LABELS } from "@/config/roles";
import { finishWelcome } from "@/features/onboarding/actions";
import { firstSteps } from "@/features/onboarding/guide";
import { requireSession } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const session = await requireSession();
  const isStaff = session.roles.some((role) => role !== "student" && role !== "parent");
  const supabase = await createClient();
  const profile = unwrap(
    await supabase.from("profiles").select("full_name, phone").eq("id", session.userId).single(),
  );
  const fields: Field[] = isStaff
    ? [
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
      ]
    : [];

  return (
    <>
      <PageHeader
        title={`Welcome to ${session.instituteName}`}
        description={`You are signed in as ${session.roles.map((role) => ROLE_LABELS[role].toLowerCase()).join(" and ")}.`}
      />
      <Section title="Where to start">
        <ul className="grid gap-3 sm:grid-cols-2">
          {firstSteps(session.roles).map(({ title, text, href }) => (
            <li key={href} className="rounded-md border p-3 text-sm">
              <Link href={href} className="font-medium text-primary hover:underline">
                {title}
              </Link>
              <p className="text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={isStaff ? "Your details" : "Your account"}>
        {!isStaff && (
          <p className="mb-4 text-sm">
            Your name and contact details are in{" "}
            <Link href="/profile" className="text-primary underline">
              My profile
            </Link>
            . If something is wrong, tell the office through the{" "}
            <Link href="/helpdesk" className="text-primary underline">
              helpdesk
            </Link>
            .
          </p>
        )}
        <ActionForm action={finishWelcome} submitLabel="Go to my home page" fields={fields} />
      </Section>
    </>
  );
}
