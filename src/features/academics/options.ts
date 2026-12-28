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
