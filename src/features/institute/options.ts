import "server-only";

import type { Option } from "@/components/forms/fields";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Closed ones stay in the list, so editing an old record does not clear its value. */
async function load(table: "branches" | "departments"): Promise<Option[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.from(table).select("id, name, archived_at").order("name"));
  return rows.map(({ id, name, archived_at }) => ({
    value: id,
    label: archived_at ? `${name} (closed)` : name,
  }));
}

export const getBranchOptions = () => load("branches");
export const getDepartmentOptions = () => load("departments");
