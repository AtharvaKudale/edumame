import { cookies } from "next/headers";

import { AppShell } from "@/components/layout/app-shell";
import { signOut } from "@/features/auth/actions";
import { requireSession } from "@/lib/auth/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const isSidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <AppShell
      user={{ name: session.name, roles: session.roles }}
      signOutAction={signOut}
      defaultSidebarOpen={isSidebarOpen}
    >
      {children}
    </AppShell>
  );
}
