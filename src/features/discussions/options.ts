import "server-only";

import type { Option } from "@/components/forms/fields";
import { getClassOptions } from "@/features/academics/options";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Batch and subject pairs in which the user may write. */
export async function getDiscussionClasses(session: Session): Promise<Option[]> {
  if (!session.roles.includes("student")) {
    return getClassOptions(session.roles.includes("administrator"));
  }
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("enrollments")
      .select("batches(id, name, courses(name, course_subjects(subjects(id, name))))")
      .eq("status", "active"),
  );
  return rows.flatMap(({ batches: batch }) =>
    (batch?.courses?.course_subjects ?? []).flatMap(({ subjects }) =>
      batch && subjects
        ? [
            {
              value: `${batch.id}|${subjects.id}`,
              label: `${batch.courses?.name} ${batch.name}: ${subjects.name}`,
            },
          ]
        : [],
    ),
  );
}
