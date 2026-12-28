"use server";

import { z } from "zod";

import { ROLES } from "@/config/roles";
import { KINDS } from "@/features/communication/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap } from "@/lib/errors";
import { checkbox, id, optionalDate, text } from "@/lib/validations/fields";

export const publishAnnouncement = defineAction(
  {
    permission: "announcements.publish",
    schema: z.object({
      title: text(),
      body: text(10_000),
      roles: z.array(z.enum(ROLES)).default([]),
      batch_ids: z.array(id).default([]),
      expires_on: optionalDate,
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase.rpc("publish_announcement", {
        p_institute_id: session.instituteId,
        p_title: input.title,
        p_body: input.body,
        p_roles: input.roles,
        p_batch_ids: input.batch_ids,
        p_expires_on: input.expires_on!,
      }),
    );
    return "Announcement published";
  },
);

export const withdrawAnnouncement = defineAction(
  { permission: "announcements.publish", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("withdraw_announcement", { p_announcement_id: input.id }));
    return "Announcement withdrawn";
  },
);

/** Without an id, marks everything as read. */
export const markRead = defineAction(
  { permission: "notifications.read", schema: z.object({ id: id.optional() }) },
  async ({ input, session, supabase }) => {
    let query = supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", session.userId)
      .is("read_at", null);
    if (input.id) query = query.eq("id", input.id);
    const rows = unwrap(await query.select("id"));
    return rows.length === 1 ? "Marked as read" : "All marked as read";
  },
);

export const savePreferences = defineAction(
  {
    permission: "notifications.read",
    schema: z.object(Object.fromEntries(KINDS.map((kind) => [kind, checkbox]))),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("notification_preferences")
        .upsert(
          KINDS.map((kind) => ({
            user_id: session.userId,
            kind,
            is_enabled: Boolean(input[kind]),
          })),
        )
        .select("kind"),
    );
    return "Preferences saved";
  },
);
