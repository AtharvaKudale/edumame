import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/layout/auth-card";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { getSignedInUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage() {
  if (!(await getSignedInUser())) redirect("/login");

  return (
    <AuthCard
      title="No access"
      description="Your account is not active at any institute. Ask your administrator for access."
    >
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </AuthCard>
  );
}
