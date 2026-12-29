"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import {
  checkbox,
  id,
  optionalId,
  optionalPhone,
  optionalText,
  text,
} from "@/lib/validations/fields";

const shared = { id: id.optional(), code: text(30), name: text(), is_closed: checkbox };
const closedAt = (isClosed: boolean) => (isClosed ? new Date().toISOString() : null);

export const saveBranch = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({ ...shared, phone: optionalPhone, address: optionalText(500) }),
  },
  async ({ input: { id, is_closed, ...rest }, session, supabase }) => {
    const values = { ...rest, archived_at: closedAt(is_closed) };
    if (id) {
      unwrapChanged(await supabase.from("branches").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("branches")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Branch saved";
  },
);

export const saveDepartment = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({ ...shared, head_staff_id: optionalId }),
  },
  async ({ input: { id, is_closed, ...rest }, session, supabase }) => {
    const values = { ...rest, archived_at: closedAt(is_closed) };
    if (id) {
      unwrapChanged(await supabase.from("departments").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("departments")
          .insert({ ...values, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Department saved";
  },
);
