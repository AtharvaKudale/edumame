import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Classroom } from "@/features/live-classes/classroom";
import { getVideoHost } from "@/features/videos/host";
import { requirePermission, viewerMark } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Classroom" };

export default async function ClassroomPage({ params }: PageProps<"/live-classes/[id]/room">) {
  const session = await requirePermission("live_classes.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: row }, isHost] = await Promise.all([
    supabase.from("live_classes").select("title").eq("id", id).maybeSingle(),
    supabase.rpc("runs_live_class", { p_id: id }).then(unwrap),
  ]);
  // Parents see the schedule, but only students and teachers go in.
  if (!row || !(isHost || can(session.roles, "submissions.create"))) notFound();
  return (
    <>
      <PageHeader title={row.title} />
      <Classroom
        id={id}
        title={row.title}
        isHost={isHost}
        hasVideoHost={Boolean(getVideoHost())}
        mark={isHost ? undefined : viewerMark(session)}
      />
    </>
  );
}
