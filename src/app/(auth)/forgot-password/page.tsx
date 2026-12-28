import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm } from "@/components/forms/action-form";
import { AuthCard } from "@/components/layout/auth-card";
import { requestPasswordReset } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password" description="We email you a link to choose a new one.">
      <ActionForm
        action={requestPasswordReset}
        submitLabel="Send link"
        columns={1}
        resetOnSuccess
        fields={[
          {
            type: "email",
            name: "email",
            label: "Email",
            required: true,
            autoComplete: "username",
          },
        ]}
      />
      <Link href="/login" className="text-sm text-primary hover:underline">
        Back to sign in
      </Link>
    </AuthCard>
  );
}
