import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ActionForm } from "@/components/forms/action-form";
import { AuthCard } from "@/components/layout/auth-card";
import { setPassword } from "@/features/auth/actions";
import { getSignedInUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a password" };

export default async function SetPasswordPage() {
  if (!(await getSignedInUser())) redirect("/login");

  return (
    <AuthCard
      title="Choose a password"
      description="Use at least 10 characters, with letters and numbers."
    >
      <ActionForm
        action={setPassword}
        submitLabel="Save password"
        columns={1}
        fields={[
          {
            type: "password",
            name: "password",
            label: "New password",
            required: true,
            autoComplete: "new-password",
          },
          {
            type: "password",
            name: "confirmation",
            label: "Repeat the password",
            required: true,
            autoComplete: "new-password",
          },
        ]}
      />
    </AuthCard>
  );
}
