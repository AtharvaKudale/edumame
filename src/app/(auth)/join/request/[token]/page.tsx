import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AuthCard } from "@/components/layout/auth-card";
import { DetailList } from "@/components/shared/details";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { JOIN_STATUSES } from "@/features/onboarding/values";
import { isSupabaseConfigured } from "@/lib/env";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

// The address is private, so it must not reach other sites or search engines.
export const metadata: Metadata = {
  title: "Your request",
  referrer: "no-referrer",
  robots: { index: false },
};

const requestSchema = z
  .object({
    institute: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    time_zone: z.string(),
    created_at: z.string(),
    status: z.enum(JOIN_STATUSES),
    reason: z.string().nullable(),
  })
  .nullable();

const TEXT: Record<(typeof JOIN_STATUSES)[number], string> = {
  pending:
    "The office has your request and will look at it. Save the address of this page to see the answer here.",
  in_admission: "The office is preparing your admission. Come back to this page to see the answer.",
  approved:
    "You are accepted. Open the invitation in your email and choose a password. Look in the spam folder too.",
  rejected: "The office did not accept this request.",
};

export default async function JoinStatusPage({ params }: PageProps<"/join/request/[token]">) {
  const { token } = await params;
  if (!isUuid(token) || !isSupabaseConfigured()) notFound();
  const supabase = await createClient();
  const request = requestSchema.parse(
    unwrap(await supabase.rpc("get_join_request", { p_token: token })),
  );
  if (!request) notFound();
  const contact = [request.phone, request.email].filter(Boolean).join(", ");

  return (
    <AuthCard title={`Your request to ${request.institute}`} description={TEXT[request.status]}>
      <DetailList
        items={[
          ["Status", <StatusBadge key="status" status={request.status} />],
          ["Sent", formatDateTime(request.created_at, request.time_zone)],
          ...(request.reason ? [["Reason", request.reason] as [string, string]] : []),
          ...(contact ? [["Contact", contact] as [string, string]] : []),
        ]}
      />
      {request.status === "approved" && (
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild>
            <Link href="/login">Sign in</Link>
          </Button>
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">
            Link expired? Get a new one
          </Link>
        </div>
      )}
    </AuthCard>
  );
}
