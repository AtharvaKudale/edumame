import { cookies } from "next/headers";

import { AppShell } from "@/components/layout/app-shell";
import { signOut } from "@/features/auth/actions";
import { requireSession } from "@/lib/auth/session";
import { logoUrl } from "@/lib/files";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const isSidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  const supabase = await createClient();
  const unread = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at", { count: "exact" })
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(8);

  return (
    <AppShell
      user={{ name: session.name, roles: session.roles }}
      institute={{ name: session.instituteName, logo: logoUrl(session) }}
      signOutAction={signOut}
      notifications={{
        userId: session.userId,
        unread: unread.count ?? 0,
        latest: unread.data ?? [],
      }}
      defaultSidebarOpen={isSidebarOpen}
    >
      {children}
    </AppShell>
  );
}
