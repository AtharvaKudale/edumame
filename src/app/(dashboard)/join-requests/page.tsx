import type { Metadata, Route } from "next";
import Link from "next/link";

import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { toOptions } from "@/features/admissions/values";
import {
  JOIN_KIND_LABELS,
  JOIN_KINDS,
  JOIN_STATUSES,
  type JoinKind,
} from "@/features/onboarding/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDay } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Requests to join" };

export default async function JoinRequestsPage({ searchParams }: PageProps<"/join-requests">) {
  const session = await requirePermission("join_requests.manage");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const status = oneOf(get("status"), JOIN_STATUSES);
  const kind = oneOf(get("kind"), JOIN_KINDS);
  const supabase = await createClient();
  let query = supabase
    .from("join_requests")
    .select("id, kind, status, full_name, email, guardian_email, created_at", { count: "exact" })
    .eq("institute_id", session.instituteId);
  if (q) {
    const pattern = likePattern(q);
    query = query.or(
      `full_name.ilike.${pattern},email.ilike.${pattern},guardian_email.ilike.${pattern}`,
    );
  }
  if (status) query = query.eq("status", status);
  if (kind) query = query.eq("kind", kind);
  const [result, settings] = await Promise.all([
    query.order("created_at", { ascending: false }).range(from, to),
    supabase
      .from("institute_settings")
      .select("accepts_join_requests")
      .eq("institute_id", session.instituteId)
      .single()
      .then(unwrap),
  ]);

  return (
    <>
      <PageHeader
        title="Requests to join"
        description="New people who filled in the form on the website. They get access only after you approve."
      />
      {!settings.accepts_join_requests && (
        <p className="text-sm text-muted-foreground">
          The join page is closed, so no new requests arrive.{" "}
          {can(session.roles, "institute.manage") ? (
            <Link href="/settings" className="text-primary underline">
              Open it in the settings
            </Link>
          ) : (
            "An administrator can open it."
          )}
        </p>
      )}
      <ListToolbar
        action="/join-requests"
        search={{ value: q, label: "Search name or email" }}
        filters={[
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: toOptions(JOIN_STATUSES),
          },
          {
            type: "select",
            name: "kind",
            label: "Joins as",
            value: kind,
            options: JOIN_KINDS.map((value) => ({ value, label: JOIN_KIND_LABELS[value] })),
          },
        ]}
      />
      <DataTable
        caption="Requests to join"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No requests found" />}
        columns={[
          {
            id: "name",
            header: "Name",
            cell: (row) => (
              <Link
                href={`/join-requests/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.full_name}
              </Link>
            ),
          },
          { id: "kind", header: "Joins as", cell: (row) => JOIN_KIND_LABELS[row.kind as JoinKind] },
          { id: "email", header: "Email", cell: (row) => row.email ?? row.guardian_email },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "received",
            header: "Received",
            cell: (row) => formatDay(row.created_at, session.timeZone),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/join-requests", params)}
      />
    </>
  );
}
