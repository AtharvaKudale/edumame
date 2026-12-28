import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { requireSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const session = await requireSession();
  return <PageHeader title={`Welcome, ${session.name}`} description={session.instituteName} />;
}
