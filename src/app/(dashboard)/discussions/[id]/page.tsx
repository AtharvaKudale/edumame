import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { hidePost, replyToTopic, setTopicSolved } from "@/features/discussions/actions";
import { getDiscussionClasses } from "@/features/discussions/options";
import { DISCUSSION_FILE_TYPES } from "@/features/discussions/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Discussion" };

export default async function TopicPage({ params }: PageProps<"/discussions/[id]">) {
  const session = await requirePermission("discussions.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: topic }, replies, classes] = await Promise.all([
    supabase
      .from("discussion_topics")
      .select("*, batches(name, courses(name)), subjects(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("discussion_replies")
      .select("id, body, storage_path, author_name, is_staff_author, hidden_at, created_at")
      .eq("topic_id", id)
      // The newest, when there are very many. They are shown from old to new.
      .order("created_at", { ascending: false })
      .limit(500)
      .then(unwrap),
    getDiscussionClasses(session),
  ]);
  if (!topic) notFound();

  const canWrite = classes.some(({ value }) => value === `${topic.batch_id}|${topic.subject_id}`);
  const canModerate = can(session.roles, "discussions.moderate");
  const isSolved = topic.status === "solved";

  return (
    <>
      <PageHeader
        title={topic.title}
        description={`${topic.batches?.courses?.name ?? ""} ${topic.batches?.name ?? ""}: ${topic.subjects?.name ?? ""}`}
        actions={
          <>
            <StatusBadge status={topic.hidden_at ? "hidden" : topic.status} />
            {canWrite && (canModerate || topic.author_id === session.userId) && (
              <ActionButton
                action={setTopicSolved}
                values={{ id, solved: isSolved ? "no" : "yes" }}
                label={isSolved ? "Open again" : "Mark as solved"}
                size="default"
              />
            )}
          </>
        }
      />
      <Link href={"/discussions" as Route} className="text-sm text-primary hover:underline">
        Doubts and discussions
      </Link>
      <ol className="space-y-4">
        {[
          { ...topic, replyId: undefined },
          ...replies.toReversed().map((row) => ({ ...row, replyId: row.id })),
        ].map((post) => (
          <li key={post.id}>
            <Card className={post.hidden_at ? "opacity-70" : undefined}>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{post.author_name}</span>
                  {post.is_staff_author && <StatusBadge status="teacher" />}
                  {post.hidden_at && <StatusBadge status="hidden" />}
                  <span className="text-muted-foreground">
                    {formatDateTime(post.created_at, session.timeZone)}
                  </span>
                  {canModerate && canWrite && (
                    <span className="ml-auto">
                      <ActionButton
                        action={hidePost}
                        values={{
                          topic_id: id,
                          reply_id: post.replyId ?? "",
                          hide: post.hidden_at ? "no" : "yes",
                        }}
                        label={post.hidden_at ? "Show" : "Hide"}
                      />
                    </span>
                  )}
                </div>
                <p className="max-w-prose break-words whitespace-pre-line">{post.body}</p>
                {post.storage_path && (
                  <a
                    href={`/files/${post.replyId ? "reply" : "topic"}/${post.id}`}
                    className="text-primary hover:underline"
                  >
                    Download the file
                  </a>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
      {canWrite && (
        <Section title="Reply">
          <ActionForm
            action={replyToTopic}
            submitLabel="Send"
            resetOnSuccess
            columns={1}
            fields={[
              { type: "hidden", name: "topic_id", value: id },
              { type: "textarea", name: "body", label: "Text", required: true, rows: 4 },
              {
                type: "file",
                name: "file",
                label: "Photo or PDF",
                bucket: "discussions",
                folder: `${session.instituteId}/${session.userId}`,
                accept: DISCUSSION_FILE_TYPES,
                maxMegabytes: 10,
              },
            ]}
          />
        </Section>
      )}
    </>
  );
}
