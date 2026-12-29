import "server-only";

import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

/** Everyone with a staff record. RLS limits the names to what the user may see. */
export async function loadStaff(session: Session) {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("institute_memberships")
      .select(
        `profiles!inner(full_name, email),
         staff_profiles!inner(id, employee_no, designation, joined_on, left_on, employment_status)`,
      )
      .eq("institute_id", session.instituteId)
      .limit(1000),
  );
  return rows
    .flatMap(({ profiles, staff_profiles: record }) =>
      record ? [{ ...record, name: profiles.full_name || profiles.email || "–" }] : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}
