import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { getSubjectOptions } from "@/features/academics/options";
import { toOptions } from "@/features/admissions/values";
import { startTopic } from "@/features/discussions/actions";
import { getDiscussionClasses } from "@/features/discussions/options";
import { DISCUSSION_FILE_TYPES, TOPIC_KINDS, TOPIC_STATUSES } from "@/features/discussions/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";
import { isUuid, likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Doubts and discussions" };

export default async function DiscussionsPage({ searchParams }: PageProps<"/discussions">) {
  const session = await requirePermission("discussions.read");
  const isStudent = session.roles.includes("student");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const kind = oneOf(get("kind"), TOPIC_KINDS);
  const status = oneOf(get("status"), TOPIC_STATUSES);
  const subject = get("subject");
  const supabase = await createClient();
  let query = supabase.from("discussion_topics").select(
    `id, title, kind, status, author_name, hidden_at, last_reply_at,
       batches(name, courses(name)), subjects(name), discussion_replies(count)`,
    { count: "exact" },
  );
  if (kind) query = query.eq("kind", kind);
  if (status) query = query.eq("status", status);
  if (isUuid(subject)) query = query.eq("subject_id", subject);
  if (q) query = query.ilike("title", likePattern(q));
  const [result, classes, subjects] = await Promise.all([
    query.order("last_reply_at", { ascending: false }).order("id").range(from, to),
    getDiscussionClasses(session),
    getSubjectOptions(),
  ]);

  return (
    <>
      <PageHeader
        title="Doubts and discussions"
        description={
          isStudent
            ? "Only your teachers can read your doubts. Your whole batch can read a discussion."
            : "Doubts are between a student and the teachers of the subject. A discussion is for the batch."
        }
        actions={
          classes.length > 0 && (
            <FormDialog
              trigger={isStudent ? "Ask or discuss" : "Start discussion"}
              title={isStudent ? "Ask a doubt or start a discussion" : "Start a discussion"}
              action={startTopic}
              submitLabel="Send"
              fields={[
                isStudent
                  ? {
                      type: "select",
                      name: "kind",
                      label: "Type",
                      required: true,
                      defaultValue: "doubt",
                      options: [
                        { value: "doubt", label: "Doubt, for my teachers" },
                        { value: "discussion", label: "Discussion, for my batch" },
                      ],
                    }
                  : { type: "hidden", name: "kind", value: "discussion" },
                {
                  type: "select",
                  name: "class",
                  label: "Batch and subject",
                  required: true,
                  options: classes,
                },
                { type: "text", name: "title", label: "Title", required: true, wide: true },
                { type: "textarea", name: "body", label: "Text", required: true, rows: 5 },
                {
                  type: "file",
                  name: "file",
                  label: "Photo or PDF",
                  wide: true,
                  bucket: "discussions",
                  folder: `${session.instituteId}/${session.userId}`,
                  accept: DISCUSSION_FILE_TYPES,
                  maxMegabytes: 10,
                },
              ]}
            />
          )
        }
      />
      <ListToolbar
        action={"/discussions" as Route}
        search={{ value: q, label: "Search title" }}
        filters={[
          {
            type: "select",
            name: "kind",
            label: "Type",
            value: kind,
            options: toOptions(TOPIC_KINDS),
          },
          {
            type: "select",
            name: "status",
            label: "Status",
            value: status,
            options: toOptions(TOPIC_STATUSES),
          },
          { type: "select", name: "subject", label: "Subject", value: subject, options: subjects },
        ]}
      />
      <DataTable
        caption="Topics"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="Nothing here yet" />}
        columns={[
          {
            id: "title",
            header: "Title",
            cell: (row) => (
              <Link
                href={`/discussions/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.title}
              </Link>
            ),
          },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          { id: "author", header: "From", cell: (row) => row.author_name },
          {
            id: "class",
            header: "Class",
            cell: (row) =>
              `${row.batches?.courses?.name ?? ""} ${row.batches?.name ?? ""}: ${row.subjects?.name ?? ""}`,
          },
          {
            id: "replies",
            header: "Replies",
            align: "end",
            cell: (row) => row.discussion_replies[0]?.count ?? 0,
          },
          {
            id: "last",
            header: "Last activity",
            cell: (row) => formatDateTime(row.last_reply_at, session.timeZone),
          },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.hidden_at ? "hidden" : row.status} />,
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/discussions", params)}
      />
    </>
  );
}
