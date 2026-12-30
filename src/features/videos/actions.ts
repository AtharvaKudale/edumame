"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  deleteAtHost,
  getVideoHost,
  needVideoHost,
  openPlace,
  uploadPass,
} from "@/features/videos/host";
import { defineAction, runSafely } from "@/lib/actions/define-action";
import { requireSession } from "@/lib/auth/session";
import { ActionError, unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { id } from "@/lib/validations/fields";

const target = z.union([
  z.strictObject({ lessonId: z.uuid() }),
  z.strictObject({ liveClassId: z.uuid() }),
]);
const startSchema = z.object({ title: z.string().trim().min(1).max(150), target });
type Started = { id: string } & ReturnType<typeof uploadPass>;

/** Opens a place at the video host. The browser then uploads the file there itself. */
export async function startVideo(
  input: z.input<typeof startSchema>,
): Promise<{ error: string } | { video: Started }> {
  await requireSession();
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { error: "Write a title with up to 150 characters" };
  const { title, target: goal } = parsed.data;
  // The generated types do not know that a function takes null.
  const place = {
    p_lesson_id: ("lessonId" in goal ? goal.lessonId : null)!,
    p_live_class_id: ("liveClassId" in goal ? goal.liveClassId : null)!,
  };
  let video: Started | undefined;
  const result = await runSafely(async () => {
    const host = needVideoHost();
    const supabase = await createClient();
    if (!unwrap(await supabase.rpc("can_host_video", place))) {
      throw new ActionError("You cannot add a video here");
    }
    const hostId = await openPlace(host, title);
    const created = unwrap(
      await supabase.rpc("start_hosted_video", { p_host_id: hostId, p_title: title, ...place }),
    );
    video = { id: created, ...uploadPass(host, hostId) };
    return "";
  });
  return video ? { video } : { error: result.message ?? "Something went wrong. Try again." };
}

const finishSchema = z.object({
  id: z.uuid(),
  duration: z.int().min(1).max(86_400),
  trimStart: z.int().min(0).optional(),
  trimEnd: z.int().min(1).optional(),
  recordedAt: z.iso.datetime().optional(),
});

/** The file is at the host. From now on students can open the video. */
export async function finishVideo(input: z.input<typeof finishSchema>) {
  await requireSession();
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return { error: "The length of the video could not be read" };
  const result = await runSafely(async () => {
    const { data } = parsed;
    unwrap(
      await (
        await createClient()
      ).rpc("finish_hosted_video", {
        p_id: data.id,
        p_duration: data.duration,
        p_trim_start: data.trimStart ?? 0,
        p_trim_end: (data.trimEnd ?? null)!,
        p_recorded_at: (data.recordedAt ?? null)!,
      }),
    );
    revalidatePath("/", "layout");
    return "";
  });
  return result.status === "error" ? { error: result.message } : {};
}

/** A time such as 1:05:30, 5:30 or 330, in seconds. */
const clock = z
  .string()
  .trim()
  .regex(/^(\d{1,2}:)?(\d{1,2}:)?\d{1,5}$/, "Write a time such as 5:30")
  .transform((value) => value.split(":").reduce((sum, part) => sum * 60 + Number(part), 0));

export const trimVideo = defineAction(
  { permission: null, schema: z.object({ id, starts: clock, ends: clock }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("trim_hosted_video", {
        p_id: input.id,
        p_trim_start: input.starts,
        p_trim_end: input.ends,
      }),
    );
    return "The video starts and ends there now";
  },
);

export const removeVideo = defineAction(
  { permission: null, schema: z.object({ id }) },
  async ({ input, supabase }) => {
    const hostId = unwrap(await supabase.rpc("remove_hosted_video", { p_id: input.id }));
    const host = getVideoHost();
    if (host) {
      await deleteAtHost(host, hostId).catch(() => {
        throw new ActionError(
          "The video is gone from EduMame, but the video host did not delete the file. Delete it there.",
        );
      });
    }
    return "Video deleted";
  },
);

export const setRecordingModule = defineAction(
  { permission: "live_classes.manage", schema: z.object({ id, module_id: id.optional() }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_recording_module", {
        p_id: input.id,
        p_module_id: (input.module_id ?? null)!,
      }),
    );
    return input.module_id
      ? "The recording goes into this module as a new lesson"
      : "The recording stays on this page";
  },
);
