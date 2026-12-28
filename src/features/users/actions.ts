"use server";

import { z } from "zod";

import { ROLES } from "@/config/roles";
import { sendInvitation } from "@/features/users/invite";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap } from "@/lib/errors";
import { email, id, optionalDate, optionalId, optionalText, text } from "@/lib/validations/fields";

const roleKeys = z.array(z.enum(ROLES)).min(1, "Choose at least one role");

export const inviteMember = defineAction(
  {
    permission: "users.manage",
    schema: z.object({ full_name: text(), email, role_keys: roleKeys }),
  },
  async ({ input, session }) =>
    sendInvitation({ institute_id: session.instituteId, kind: "member", ...input }),
);

export const setMemberRoles = defineAction(
  { permission: "users.manage", schema: z.object({ membership_id: id, role_keys: roleKeys }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_member_roles", {
        p_membership_id: input.membership_id,
        p_role_keys: input.role_keys,
      }),
    );
    return "Roles saved";
  },
);

export const setMemberStatus = defineAction(
  {
    permission: "users.manage",
    schema: z.object({ membership_id: id, status: z.enum(["active", "disabled"]) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_member_status", {
        p_membership_id: input.membership_id,
        p_status: input.status,
      }),
    );
    return input.status === "active" ? "Access enabled" : "Access disabled";
  },
);

export const saveStaff = defineAction(
  {
    permission: "staff.manage",
    schema: z.object({
      membership_id: id,
      employee_no: text(40),
      designation: optionalText(100),
      joined_on: optionalDate,
      left_on: optionalDate,
      employment_status: z.enum(["active", "left"]),
      branch_id: optionalId,
      department_id: optionalId,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("save_staff", {
        p_membership_id: input.membership_id,
        p_employee_no: input.employee_no,
        p_designation: input.designation!,
        p_joined_on: input.joined_on!,
        p_left_on: input.left_on!,
        p_employment_status: input.employment_status,
        p_branch_id: input.branch_id ?? undefined,
        p_department_id: input.department_id ?? undefined,
      }),
    );
    return "Staff record saved";
  },
);
