import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { markRead, savePreferences } from "@/features/communication/actions";
import { KINDS, NOTIFICATION_KINDS } from "@/features/communication/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const session = await requirePermission("notifications.read");
  const params = await searchParams;
  const { page, from, to } = readListParams(params);
  const supabase = await createClient();
  const [result, preferences] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, link, read_at, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to),
    supabase.from("notification_preferences").select("kind, is_enabled").then(unwrap),
  ]);
  const rows = unwrap(result);
  const muted = new Set(preferences.filter((row) => !row.is_enabled).map((row) => row.kind));

  return (
    <>
      <PageHeader
        title="Notifications"
        actions={
          rows.some((row) => !row.read_at) && (
            <ActionButton action={markRead} values={{}} label="Mark all as read" size="default" />
          )
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1 text-sm">
                <p className={cn(!row.read_at && "font-semibold")}>
                  {!row.read_at && <span className="sr-only">Unread: </span>}
                  {row.link ? (
                    <Link href={row.link as Route} className="hover:underline">
                      {row.title}
                    </Link>
                  ) : (
                    row.title
                  )}
                </p>
                {row.body && <p className="text-muted-foreground">{row.body}</p>}
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(row.created_at, session.timeZone)}
                </p>
              </div>
              {!row.read_at && (
                <ActionButton action={markRead} values={{ id: row.id }} label="Mark as read" />
              )}
            </li>
          ))}
        </ul>
      )}
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/notifications", params)}
      />
      <Section title="What to notify me about">
        <ActionForm
          action={savePreferences}
          submitLabel="Save"
          fields={KINDS.map((kind) => ({
            type: "checkbox" as const,
            name: kind,
            label: NOTIFICATION_KINDS[kind],
            defaultChecked: !muted.has(kind),
          }))}
        />
      </Section>
    </>
  );
}
