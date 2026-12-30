import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { inOrder, nextLesson } from "@/features/learning/order";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** What a student can study: each subject with its modules, the progress and the next lesson. */
export async function MyCourses({ subjects }: { subjects: ReadonlyMap<string, string> }) {
  const supabase = await createClient();
  const modules = inOrder(
    unwrap(
      await supabase
        .from("learning_modules")
        .select(
          "id, title, position, created_at, subject_id, lessons(id, title, position, created_at, learning_progress(enrollment_id))",
        )
        .is("archived_at", null)
        .limit(500),
    ),
  ).map((row) => ({ ...row, lessons: inOrder(row.lessons) }));
  const groups = Map.groupBy(modules, (row) => row.subject_id);
  if (groups.size === 0) {
    return (
      <EmptyState
        title="No lessons yet"
        description="They appear here when your teacher publishes them."
      />
    );
  }

  return [...groups]
    .map(([id, rows]) => ({ id, rows, name: subjects.get(id) ?? "Other" }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ id, rows, name }) => {
      const lessons = rows.flatMap((row) => row.lessons);
      const done = lessons.filter((lesson) => lesson.learning_progress.length > 0).length;
      const next = nextLesson(lessons);
      return (
        <Section
          key={id}
          title={name}
          actions={
            next && (
              <Button asChild size="sm">
                <Link
                  href={`/learning/lessons/${next.id}` as Route}
                  aria-label={`${done > 0 ? "Continue" : "Start"} ${name}: ${next.title}`}
                >
                  {done > 0 ? "Continue" : "Start"}
                </Link>
              </Button>
            )
          }
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {done} of {lessons.length} lessons done{next && `. Next: ${next.title}`}
              </p>
              <Progress
                value={(done / Math.max(lessons.length, 1)) * 100}
                aria-label={`Progress in ${name}`}
              />
            </div>
            <ul className="divide-y text-sm">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link
                    href={`/learning/${row.id}` as Route}
                    className="font-medium text-primary hover:underline"
                  >
                    {row.title}
                  </Link>
                  <span className="text-muted-foreground tabular-nums">
                    {row.lessons.filter((lesson) => lesson.learning_progress.length > 0).length} of{" "}
                    {row.lessons.length} done
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      );
    });
}
