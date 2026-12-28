import type { Metadata, Route } from "next";

import { ActionButton } from "@/components/forms/action-button";
import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { removeAffair, saveAffair } from "@/features/current-affairs/actions";
import {
  AFFAIR_CATEGORIES,
  AFFAIR_KEYS,
  type AffairCategory,
} from "@/features/current-affairs/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMonth } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { recentMonths } from "@/lib/months";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Current affairs" };

export default async function CurrentAffairsPage({ searchParams }: PageProps<"/current-affairs">) {
  const session = await requirePermission("current_affairs.read");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const category = oneOf(get("category"), AFFAIR_KEYS);
  const months = recentMonths(session.today);
  const month = oneOf(get("month"), months);
  const canManage = can(session.roles, "current_affairs.manage");
  const supabase = await createClient();
  let query = supabase
    .from("current_affairs")
    .select("id, title, body, category, happened_on, source_url", { count: "exact" });
  if (category) query = query.eq("category", category);
  if (month) {
    const next = months[months.indexOf(month) - 1];
    query = query.gte("happened_on", month);
    if (next) query = query.lt("happened_on", next);
  }
  if (q) query = query.or(`title.ilike.${likePattern(q)},body.ilike.${likePattern(q)}`);
  const result = await query.order("happened_on", { ascending: false }).order("id").range(from, to);
  const rows = unwrap(result);
  const options = AFFAIR_KEYS.map((value) => ({ value, label: AFFAIR_CATEGORIES[value] }));
  const fields = (row?: (typeof rows)[number]): Field[] => [
    ...(row ? [{ type: "hidden", name: "id", value: row.id } as const] : []),
    {
      type: "text",
      name: "title",
      label: "Title",
      required: true,
      wide: true,
      defaultValue: row?.title,
    },
    {
      type: "select",
      name: "category",
      label: "Category",
      required: true,
      options,
      defaultValue: row?.category,
    },
    {
      type: "date",
      name: "happened_on",
      label: "Date",
      required: true,
      defaultValue: row?.happened_on ?? session.today,
    },
    {
      type: "textarea",
      name: "body",
      label: "Text",
      required: true,
      rows: 6,
      defaultValue: row?.body,
    },
    {
      type: "url",
      name: "source_url",
      label: "Link to the source",
      wide: true,
      defaultValue: row?.source_url,
    },
  ];

  return (
    <>
      <PageHeader
        title="Current affairs"
        actions={
          canManage && (
            <FormDialog trigger="Add news" title="Add news" action={saveAffair} fields={fields()} />
          )
        }
      />
      <ListToolbar
        action={"/current-affairs" as Route}
        search={{ value: q, label: "Search" }}
        filters={[
          { type: "select", name: "category", label: "Category", value: category, options },
          {
            type: "select",
            name: "month",
            label: "Month",
            value: month,
            options: months.map((value) => ({ value, label: formatMonth(value) })),
          },
        ]}
      />
      {rows.length === 0 && <EmptyState title="Nothing here yet" />}
      {rows.map((row) => (
        <Section
          key={row.id}
          title={row.title}
          actions={
            canManage && (
              <>
                <FormDialog
                  trigger="Edit"
                  size="sm"
                  variant="outline"
                  title="Edit news"
                  action={saveAffair}
                  fields={fields(row)}
                />
                <ActionButton
                  action={removeAffair}
                  values={{ id: row.id }}
                  label="Remove"
                  confirm={{ title: "Remove this news?", description: "This cannot be undone." }}
                />
              </>
            )
          }
        >
          <div className="space-y-3 text-sm">
            <p className="text-xs text-muted-foreground">
              {AFFAIR_CATEGORIES[row.category as AffairCategory]}, {formatDate(row.happened_on)}
            </p>
            <p className="max-w-prose break-words whitespace-pre-line">{row.body}</p>
            {row.source_url && (
              <a
                href={row.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Read the source
              </a>
            )}
          </div>
        </Section>
      ))}
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/current-affairs", params)}
      />
    </>
  );
}
