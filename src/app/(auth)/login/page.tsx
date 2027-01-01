import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm } from "@/components/forms/action-form";
import { AuthCard } from "@/components/layout/auth-card";
import { siteConfig } from "@/config/site";
import { signIn } from "@/features/auth/actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <AuthCard
      title={`Sign in to ${siteConfig.name}`}
      description="Use the account your institute gave you."
    >
      <ActionForm
        action={signIn}
        submitLabel="Sign in"
        columns={1}
        fields={[
          {
            type: "email",
            name: "email",
            label: "Email",
            required: true,
            autoComplete: "username",
          },
          {
            type: "password",
            name: "password",
            label: "Password",
            required: true,
            autoComplete: "current-password",
          },
          { type: "hidden", name: "next", value: typeof next === "string" ? next : "" },
        ]}
      />
      <Link href="/forgot-password" className="text-sm text-primary hover:underline">
        Forgot your password?
      </Link>
      <p className="text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/join" className="text-primary underline">
          Ask to join
        </Link>
      </p>
    </AuthCard>
  );
}
