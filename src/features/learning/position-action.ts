"use server";

import { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { id } from "@/lib/validations/fields";

const schema = z.object({
  resourceId: id,
  seconds: z.number().int().min(0).max(86_400),
  duration: z.number().int().min(1).max(86_400).optional(),
});

/**
 * Remembers where the person stopped. It runs often while a video plays, so it
 * does not refresh the page, and a failure is not worth a message.
 */
export async function saveVideoPosition(input: z.input<typeof schema>): Promise<void> {
  const session = await requireSession();
  const parsed = schema.safeParse(input);
  if (!parsed.success || !can(session.roles, "content.read")) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_video_position", {
    p_resource_id: parsed.data.resourceId,
    p_position: parsed.data.seconds,
    p_duration: parsed.data.duration,
  });
  if (error) console.error(error);
}
