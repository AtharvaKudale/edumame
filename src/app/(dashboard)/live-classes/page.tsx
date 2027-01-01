import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getBatchOptions, getClassOptions, getSubjectOptions } from "@/features/academics/options";
import { scheduleLiveClass } from "@/features/live-classes/actions";
import { liveClassFields } from "@/features/live-classes/forms";
import { getVideoServer } from "@/features/live-classes/video-server";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Live classes" };

export default async function LiveClassesPage({ searchParams }: PageProps<"/live-classes">) {
  const session = await requirePermission("live_classes.read");
  const canManage = can(session.roles, "live_classes.manage");
  const params = await searchParams;
  const { page, from, to, get } = readListParams(params);
  const tab = oneOf(get("tab"), ["past"]) ?? "upcoming";
  const batch = get("batch");
  const [batches, subjects, classes] = await Promise.all([
    getBatchOptions(),
    getSubjectOptions(),
    canManage ? getClassOptions(session.roles.includes("administrator")) : [],
  ]);
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase
    .from("live_classes")
    .select(
      "id, title, batch_id, subject_id, starts_at, ends_at, status, recording_url, hosted_videos(uploaded_at)",
      {
        count: "exact",
      },
    );
  query = tab === "past" ? query.lte("ends_at", now) : query.gt("ends_at", now);
  if (isUuid(batch)) query = query.eq("batch_id", batch);
  const result = await query.order("starts_at", { ascending: tab === "upcoming" }).range(from, to);
  const names = new Map([...batches, ...subjects].map(({ value, label }) => [value, label]));

  return (
    <>
      <PageHeader
        title="Live classes"
        actions={
          canManage && (
            <FormDialog
              trigger="Schedule class"
              title="Schedule a live class"
              description="The class runs inside EduMame. Students can join from 10 minutes before the start until the end."
              action={scheduleLiveClass}
              submitLabel="Schedule"
              fields={liveClassFields(session.timeZone, { classes })}
            />
          )
        }
      />
      {canManage && !getVideoServer() && (
        <Alert>
          <AlertDescription>
            The video server is not connected yet, so classes cannot start. An administrator sets it
            up once.
          </AlertDescription>
        </Alert>
      )}
      <LinkTabs
        label="Live classes"
        current={tab}
        tabs={[
          { value: "upcoming", label: "Upcoming", href: "/live-classes" as Route },
          { value: "past", label: "Past", href: "/live-classes?tab=past" as Route },
        ]}
      />
      <ListToolbar
        action={"/live-classes" as Route}
        hidden={tab === "past" ? { tab } : undefined}
        filters={[
          { type: "select", name: "batch", label: "Batch", value: batch, options: batches },
        ]}
      />
      <DataTable
        caption="Live classes"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState title={tab === "past" ? "No past classes" : "No class is scheduled"} />
        }
        columns={[
          {
            id: "title",
            header: "Topic",
            cell: (row) => (
              <Link
                href={`/live-classes/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          { id: "batch", header: "Batch", cell: (row) => names.get(row.batch_id) ?? "–" },
          { id: "subject", header: "Subject", cell: (row) => names.get(row.subject_id) ?? "–" },
          {
            id: "starts",
            header: "Starts at",
            cell: (row) => formatDateTime(row.starts_at, session.timeZone),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => (
              <StatusBadge
                status={
                  row.status === "cancelled"
                    ? "cancelled"
                    : row.recording_url || row.hosted_videos.some((video) => video.uploaded_at)
                      ? "recorded"
                      : row.ends_at <= now
                        ? "completed"
                        : "scheduled"
                }
              />
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/live-classes", params)}
      />
    </>
  );
}
