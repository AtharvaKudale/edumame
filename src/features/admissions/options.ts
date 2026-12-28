import "server-only";

import type { Option } from "@/components/forms/fields";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function getOwnerOptions(instituteId: string): Promise<Option[]> {
  const supabase = await createClient();
  const rows = unwrap(await supabase.rpc("list_admission_owners", { p_institute_id: instituteId }));
  return rows.map(({ user_id, full_name }) => ({ value: user_id, label: full_name }));
}
