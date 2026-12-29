"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { CATEGORY_KEYS, PRIORITIES, TICKET_STATUSES } from "@/features/helpdesk/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap } from "@/lib/errors";
import { checkbox, id, optionalId, text } from "@/lib/validations/fields";

export const openTicket = defineAction(
  {
    permission: "helpdesk.use",
    schema: z.object({
      category: z.enum(CATEGORY_KEYS, { error: "Choose an option" }),
      title: text(),
      body: text(5000),
    }),
  },
  async ({ input, session, supabase }) => {
    const ticket = unwrap(
      await supabase.rpc("open_ticket", {
        p_institute_id: session.instituteId,
        p_category: input.category,
        p_title: input.title,
        p_body: input.body,
      }),
    );
    redirect(`/helpdesk/${ticket}` as Route);
  },
);

export const replyToTicket = defineAction(
  {
    permission: "helpdesk.use",
    schema: z.object({ ticket_id: id, body: text(5000), is_internal: checkbox }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("reply_to_ticket", {
        p_ticket_id: input.ticket_id,
        p_body: input.body,
        p_is_internal: input.is_internal,
      }),
    );
    return input.is_internal ? "Note saved" : "Reply sent";
  },
);

export const updateTicket = defineAction(
  {
    permission: "helpdesk.manage",
    schema: z.object({
      id,
      status: z.enum(TICKET_STATUSES),
      priority: z.enum(PRIORITIES),
      assigned_to: optionalId,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("update_ticket", {
        p_ticket_id: input.id,
        p_status: input.status,
        p_priority: input.priority,
        p_assigned_to: input.assigned_to!,
      }),
    );
    return "Ticket saved";
  },
);

export const solveOwnTicket = defineAction(
  { permission: "helpdesk.use", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("solve_own_ticket", { p_ticket_id: input.id }));
    return "Ticket solved";
  },
);
