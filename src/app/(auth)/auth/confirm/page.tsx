import type { Metadata } from "next";

import { ActionForm } from "@/components/forms/action-form";
import { AuthCard } from "@/components/layout/auth-card";
import { confirmEmailLink } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Confirm", referrer: "no-referrer" };

export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const read = (name: string) => (typeof params[name] === "string" ? params[name] : "");
  const isInvite = read("type") === "invite";

  return (
    <AuthCard
      title={isInvite ? "Activate your account" : "Reset your password"}
      description="Continue to choose a password."
    >
      <ActionForm
        action={confirmEmailLink}
        submitLabel="Continue"
        fields={[
          { type: "hidden", name: "token_hash", value: read("token_hash") },
          { type: "hidden", name: "type", value: read("type") },
        ]}
      />
    </AuthCard>
  );
}
