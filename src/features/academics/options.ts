import "server-only";

import type { Option } from "@/components/forms/fields";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Choices for forms and filters. RLS limits them to what the user may see. */
export async function getCourseOptions(): Promise<Option[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("courses").select("id, name, code").is("archived_at", null).order("name"),
  );
  return rows.map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }));
}

export async function getSubjectOptions(): Promise<Option[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("subjects").select("id, name, code").is("archived_at", null).order("name"),
  );
  return rows.map(({ id, name, code }) => ({ value: id, label: `${name} (${code})` }));
}

export async function getYearOptions() {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("academic_years")
      .select("id, name, is_current")
      .order("starts_on", { ascending: false }),
  );
  return {
    options: rows.map(({ id, name }): Option => ({ value: id, label: name })),
    currentId: rows.find(({ is_current }) => is_current)?.id,
  };
}

type BatchFilter = { courseId?: string; yearId?: string };

export async function getBatchOptions({ courseId, yearId }: BatchFilter = {}): Promise<Option[]> {
  const supabase = await createClient();
  let query = supabase
    .from("batches")
    .select("id, name, courses(name), academic_years(name)")
    .eq("status", "active");
  if (courseId) query = query.eq("course_id", courseId);
  if (yearId) query = query.eq("academic_year_id", yearId);
  const rows = unwrap(await query.order("name"));
  return rows.map(({ id, name, courses, academic_years }) => ({
    value: id,
    label: `${courses?.name ?? ""} ${name} (${academic_years?.name ?? ""})`.trim(),
  }));
}

/** Batch and subject pairs as "batch id|subject id": every pair, or only the teacher's own. */
export async function getClassOptions(isEverything: boolean): Promise<Option[]> {
  const supabase = await createClient();
  if (!isEverything) {
    return unwrap(await supabase.rpc("list_my_classes")).map((row) => ({
      value: `${row.batch_id}|${row.subject_id}`,
      label: `${row.batch_name}: ${row.subject_name}`,
    }));
  }
  const batches = unwrap(
    await supabase
      .from("batches")
      .select("id, name, courses(name, course_subjects(subjects(id, name)))")
      .eq("status", "active")
      .order("name"),
  );
  return batches.flatMap((batch) =>
    (batch.courses?.course_subjects ?? []).flatMap(({ subjects }) =>
      subjects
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

/** Subjects the user may set questions and exams for. */
export async function getTaughtSubjectOptions(isEverything: boolean): Promise<Option[]> {
  if (isEverything) return getSubjectOptions();
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("list_my_classes"));
  const subjects = new Map(rows.map((row) => [row.subject_id, row.subject_name]));
  return [...subjects].map(([value, label]) => ({ value, label }));
}
