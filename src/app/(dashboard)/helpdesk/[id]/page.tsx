import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { FormDialog } from "@/components/forms/form-dialog";
import { DetailList, Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { replyToTicket, solveOwnTicket, updateTicket } from "@/features/helpdesk/actions";
import {
  PRIORITIES,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  type TicketCategory,
} from "@/features/helpdesk/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ticket" };

export default async function TicketPage({ params }: PageProps<"/helpdesk/[id]">) {
  const session = await requirePermission("helpdesk.use");
  const isOffice = can(session.roles, "helpdesk.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: ticket }, replies, staff] = await Promise.all([
    supabase.from("help_tickets").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("help_replies")
      .select("id, body, author_name, is_office, is_internal, created_at")
      .eq("ticket_id", id)
      // The newest, when there are very many. They are shown from old to new.
      .order("created_at", { ascending: false })
      .limit(500)
      .then(unwrap),
    isOffice
      ? supabase.rpc("list_helpdesk_staff", { p_institute_id: session.instituteId }).then(unwrap)
      : [],
  ]);
  if (!ticket) notFound();
  const isAuthor = ticket.author_id === session.userId;

  return (
    <>
      <PageHeader
        title={ticket.title}
        description={ticket.ticket_no}
        actions={
          <>
            <StatusBadge status={ticket.status} />
            {isAuthor && !isOffice && ticket.status !== "solved" && (
              <ActionButton
                action={solveOwnTicket}
                values={{ id }}
                label="My problem is solved"
                size="default"
              />
            )}
            {isOffice && (
              <FormDialog
                trigger="Change ticket"
                title="Change ticket"
                action={updateTicket}
                fields={[
                  { type: "hidden", name: "id", value: id },
                  {
                    type: "select",
                    name: "status",
                    label: "Status",
                    required: true,
                    options: TICKET_STATUSES.map((value) => ({ value, label: humanize(value) })),
                    defaultValue: ticket.status,
                  },
                  {
                    type: "select",
                    name: "priority",
                    label: "Priority",
                    required: true,
                    options: PRIORITIES.map((value) => ({ value, label: humanize(value) })),
                    defaultValue: ticket.priority,
                  },
                  {
                    type: "select",
                    name: "assigned_to",
                    label: "Answered by",
                    emptyLabel: "Nobody yet",
                    options: staff.map(({ user_id, full_name }) => ({
                      value: user_id,
                      label: full_name,
                    })),
                    defaultValue: ticket.assigned_to,
                  },
                ]}
              />
            )}
          </>
        }
      />
      <Link href={"/helpdesk" as Route} className="text-sm text-primary hover:underline">
        Helpdesk
      </Link>
      <Section title="Details">
        <DetailList
          items={[
            ["About", TICKET_CATEGORIES[ticket.category as TicketCategory]],
            ["From", ticket.author_name],
            ["Answered by", ticket.assigned_name ?? "Nobody yet"],
            ...(isOffice ? ([["Priority", humanize(ticket.priority)]] as [string, string][]) : []),
            ["Opened", formatDateTime(ticket.created_at, session.timeZone)],
          ]}
        />
      </Section>
      <ol className="space-y-4">
        {[{ ...ticket, is_office: false, is_internal: false }, ...replies.toReversed()].map(
          (post) => (
            <li key={post.id}>
              <Card className={post.is_internal ? "border-dashed" : undefined}>
                <CardContent className="space-y-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{post.author_name}</span>
                    {post.is_office && <StatusBadge status="office" />}
                    {post.is_internal && <StatusBadge status="office_only" />}
                    <span className="text-muted-foreground">
                      {formatDateTime(post.created_at, session.timeZone)}
                    </span>
                  </p>
                  <p className="max-w-prose break-words whitespace-pre-line">{post.body}</p>
                </CardContent>
              </Card>
            </li>
          ),
        )}
      </ol>
      <Section title="Reply">
        <ActionForm
          action={replyToTicket}
          submitLabel="Send"
          resetOnSuccess
          columns={1}
          fields={[
            { type: "hidden", name: "ticket_id", value: id },
            {
              type: "textarea",
              name: "body",
              label: "Text",
              required: true,
              rows: 4,
              hint:
                ticket.status === "solved" && isAuthor
                  ? "Your reply opens the ticket again."
                  : undefined,
            },
            ...(isOffice
              ? [
                  {
                    type: "checkbox",
                    name: "is_internal",
                    label: "Note for the office only",
                  } as const,
                ]
              : []),
          ]}
        />
      </Section>
    </>
  );
}
