import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/forms/action-form";
import { AuthCard } from "@/components/layout/auth-card";
import { LinkTabs } from "@/components/shared/link-tabs";
import { submitJoinRequest } from "@/features/onboarding/actions";
import { joinFields } from "@/features/onboarding/forms";
import { JOIN_KIND_LABELS, JOIN_KINDS } from "@/features/onboarding/values";
import { isSupabaseConfigured } from "@/lib/env";
import { unwrap } from "@/lib/errors";
import { oneOf } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ask to join" };

const pageSchema = z
  .object({ name: z.string(), courses: z.array(z.object({ id: z.string(), name: z.string() })) })
  .nullable();

export default async function JoinInstitutePage({
  params,
  searchParams,
}: PageProps<"/join/[slug]">) {
  const [{ slug }, { as }] = await Promise.all([params, searchParams]);
  if (!isSupabaseConfigured()) notFound();
  const supabase = await createClient();
  const institute = pageSchema.parse(unwrap(await supabase.rpc("get_join_page", { p_slug: slug })));
  if (!institute) notFound();
  const kind = oneOf(typeof as === "string" ? as : undefined, JOIN_KINDS) ?? "student";
  const courses = institute.courses.map(({ id, name }) => ({ value: id, label: name }));

  return (
    <AuthCard
      isWide
      title={`Join ${institute.name}`}
      description="Fill in the form. The office checks it and then sends an invitation by email."
    >
      <LinkTabs
        label="Who are you?"
        current={kind}
        tabs={JOIN_KINDS.map((value) => ({
          value,
          label: JOIN_KIND_LABELS[value],
          href: `/join/${slug}?as=${value}` as Route,
        }))}
      />
      {/* The key gives each kind of person an empty form. */}
      <ActionForm
        key={kind}
        action={submitJoinRequest}
        submitLabel="Send request"
        fields={joinFields(kind, slug, institute.name, courses)}
      />
      <Link href="/login" className="text-sm text-primary hover:underline">
        I have an account
      </Link>
    </AuthCard>
  );
}
