import type { Metadata } from "next";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_LABELS, ROLES, isRole } from "@/config/roles";
import { getBatchOptions, getClassOptions } from "@/features/academics/options";
import { publishAnnouncement, withdrawAnnouncement } from "@/features/communication/actions";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can, getScopes } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Announcements" };

/** Teachers address the families of the batches they teach. */
async function getTaughtBatches() {
  const classes = await getClassOptions(false);
  const batches = new Map(
    classes.map(({ value, label }) => [value.split("|")[0]!, label.split(": ")[0]!]),
  );
  return [...batches].map(([value, label]) => ({ value, label }));
}

export default async function AnnouncementsPage({ searchParams }: PageProps<"/announcements">) {
  const session = await requirePermission("announcements.read");
  const params = await searchParams;
  const { page, from, to } = readListParams(params);
  const canPublish = can(session.roles, "announcements.publish");
  const isForAll = getScopes(session.roles, "announcements.publish").includes("institute");
  const supabase = await createClient();
  const [result, batches] = await Promise.all([
    supabase
      .from("announcements")
      .select(
        "id, title, body, audience_roles, expires_on, withdrawn_at, created_by, created_at, announcement_batches(batch_id)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to),
    !canPublish ? [] : isForAll ? getBatchOptions() : getTaughtBatches(),
  ]);
  const rows = unwrap(result);
  const names = new Map(batches.map(({ value, label }) => [value, label]));
  const roles = isForAll ? ROLES : (["student", "parent"] as const);

  return (
    <>
      <PageHeader
        title="Announcements"
        actions={
          canPublish && (
            <FormDialog
              trigger="New announcement"
              title="New announcement"
              description="It is published at once, and everyone addressed gets a notification."
              action={publishAnnouncement}
              submitLabel="Publish"
              fields={[
                { type: "text", name: "title", label: "Title", required: true, wide: true },
                { type: "textarea", name: "body", label: "Text", required: true, rows: 6 },
                {
                  type: "checkboxes",
                  name: "roles",
                  label: "For",
                  hint: isForAll ? "Choose none to address everyone." : undefined,
                  options: roles.map((value) => ({ value, label: ROLE_LABELS[value] })),
                },
                {
                  type: "checkboxes",
                  name: "batch_ids",
                  label: "Batches",
                  hint: isForAll ? "Choose none for the whole institute." : undefined,
                  options: batches,
                },
                { type: "date", name: "expires_on", label: "Show until", min: session.today },
              ]}
            />
          )
        }
      />
      {rows.length === 0 && <EmptyState title="No announcements" />}
      {rows.map((row) => {
        const audience = [
          row.audience_roles.length === 0
            ? "Everyone"
            : row.audience_roles
                .map((role) => (isRole(role) ? ROLE_LABELS[role] : role))
                .join(", "),
          ...row.announcement_batches.map(({ batch_id }) => names.get(batch_id)),
        ].filter(Boolean);
        const mayWithdraw = isForAll || row.created_by === session.userId;
        return (
          <Card key={row.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-start justify-between gap-3 text-base">
                <h2>{row.title}</h2>
                {row.withdrawn_at ? (
                  <StatusBadge status="withdrawn" />
                ) : (
                  canPublish &&
                  mayWithdraw && (
                    <ActionButton
                      action={withdrawAnnouncement}
                      values={{ id: row.id }}
                      label="Withdraw"
                      confirm={{
                        title: "Withdraw this announcement?",
                        description: "Nobody it was addressed to sees it any more.",
                      }}
                    />
                  )
                )}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(row.created_at, session.timeZone)}
                {canPublish && `, for ${audience.join(", ")}`}
                {row.expires_on && `, until ${formatDate(row.expires_on)}`}
              </p>
            </CardHeader>
            <CardContent className="max-w-prose text-sm whitespace-pre-wrap">
              {row.body}
            </CardContent>
          </Card>
        );
      })}
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/announcements", params)}
      />
    </>
  );
}
