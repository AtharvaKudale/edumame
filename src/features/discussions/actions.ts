"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { TOPIC_KINDS } from "@/features/discussions/values";
import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { checkbox, date, id, optionalId, text } from "@/lib/validations/fields";

const file_path = z.string().max(300).optional();

export const startTopic = defineAction(
  {
    permission: "discussions.write",
    schema: z.object({
      class: z.string().optional(),
      kind: z.enum(TOPIC_KINDS, { error: "Choose an option" }),
      title: text(),
      body: text(5000),
      file_path,
    }),
  },
  async ({ input, supabase }) => {
    const pair = z.tuple([id, id]).safeParse(input.class?.split("|"));
    if (!pair.success) throw new ActionError("Choose a batch and subject");
    const topic = unwrap(
      await supabase.rpc("start_topic", {
        p_batch_id: pair.data[0],
        p_subject_id: pair.data[1],
        p_kind: input.kind,
        p_title: input.title,
        p_body: input.body,
        p_storage_path: input.file_path,
      }),
    );
    redirect(`/discussions/${topic}` as Route);
  },
);

export const replyToTopic = defineAction(
  {
    permission: "discussions.write",
    schema: z.object({ topic_id: id, body: text(5000), file_path }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("reply_to_topic", {
        p_topic_id: input.topic_id,
        p_body: input.body,
        p_storage_path: input.file_path,
      }),
    );
    return "Reply sent";
  },
);

export const setTopicSolved = defineAction(
  { permission: "discussions.write", schema: z.object({ id, solved: z.enum(["yes", "no"]) }) },
  async ({ input, supabase }) => {
    const isSolved = input.solved === "yes";
    unwrap(await supabase.rpc("set_topic_solved", { p_topic_id: input.id, p_is_solved: isSolved }));
    return isSolved ? "Marked as solved" : "Opened again";
  },
);

export const hidePost = defineAction(
  {
    permission: "discussions.moderate",
    schema: z.object({ topic_id: id, reply_id: id.optional(), hide: z.enum(["yes", "no"]) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("hide_post", {
        p_topic_id: input.topic_id,
        // The function reads null as the topic itself.
        p_reply_id: (input.reply_id ?? null)!,
        p_is_hidden: input.hide === "yes",
      }),
    );
    return input.hide === "yes" ? "Hidden from students" : "Visible again";
  },
);

export const setMentor = defineAction(
  { permission: "mentoring.assign", schema: z.object({ student_id: id, staff_id: optionalId }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_mentor", {
        p_student_id: input.student_id,
        p_staff_id: input.staff_id ?? undefined,
      }),
    );
    return input.staff_id ? "Mentor saved" : "Mentor removed";
  },
);

export const addMentorNote = defineAction(
  {
    permission: "mentoring.write",
    schema: z.object({ student_id: id, met_on: date, body: text(5000), is_shared: checkbox }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("add_mentor_note", {
        p_student_id: input.student_id,
        p_met_on: input.met_on,
        p_body: input.body,
        p_is_shared: input.is_shared,
      }),
    );
    return "Note saved";
  },
);
