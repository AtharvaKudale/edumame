import type { Metadata, Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { FamilyOverview } from "@/features/dashboard/family";
import { OfficeOverview } from "@/features/dashboard/office";
import { Shortcuts } from "@/features/dashboard/shortcuts";
import { TeacherOverview } from "@/features/dashboard/teacher";
import { ContinueWatching } from "@/features/learning/continue-watching";
import { UpcomingLiveClasses } from "@/features/live-classes/upcoming";
import { requireSession } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const session = await requireSession();
  const has = (...roles: string[]) => session.roles.some((role) => roles.includes(role));

  return (
    <>
      <PageHeader
        title={`Welcome, ${session.name}`}
        description={`${formatDate(session.today)}, ${session.instituteName}`}
      />
      <WelcomeReminder userId={session.userId} />
      {has("administrator", "branch_manager", "admission_staff", "receptionist", "accountant") && (
        <OfficeOverview session={session} />
      )}
      {has("teacher") && <TeacherOverview session={session} />}
      {has("student", "parent") && <FamilyOverview session={session} />}
      {session.roles.every((role) => role === "librarian") && <Shortcuts roles={session.roles} />}
      {has("student", "parent", "teacher") && <UpcomingLiveClasses timeZone={session.timeZone} />}
      {has("student") && <ContinueWatching />}
      <LatestAnnouncements timeZone={session.timeZone} />
    </>
  );
}

/** For someone who left the introduction after choosing a password. */
async function WelcomeReminder({ userId }: { userId: string }) {
  const supabase = await createClient();
  const profile = unwrap(
    await supabase.from("profiles").select("onboarded_at").eq("id", userId).single(),
  );
  if (profile.onboarded_at) return null;
  return (
    <Section title="New here?">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p>A short introduction shows you where to start.</p>
        <Button asChild>
          <Link href={"/welcome" as Route}>Start</Link>
        </Button>
      </div>
    </Section>
  );
}

async function LatestAnnouncements({ timeZone }: { timeZone: string }) {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("announcements")
      .select("id, title, created_at")
      .is("withdrawn_at", null)
      .order("created_at", { ascending: false })
      .limit(5),
  );
  if (rows.length === 0) return null;
  return (
    <Section title="Announcements">
      <ul className="divide-y text-sm">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
            <Link href={"/announcements" as Route} className="text-primary hover:underline">
              {row.title}
            </Link>
            <span className="text-muted-foreground">
              {formatDateTime(row.created_at, timeZone)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
