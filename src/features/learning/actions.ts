"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap, unwrapChanged } from "@/lib/errors";
import { checkbox, id, integer, optionalText, text } from "@/lib/validations/fields";

const position = integer(1, 1000);

export const createModule = defineAction(
  {
    permission: "content.manage",
    // "course id|subject id"
    schema: z.object({ course_subject: z.string(), title: text(), position }),
  },
  async ({ input, session, supabase }) => {
    const pair = z.tuple([id, id]).safeParse(input.course_subject.split("|"));
    if (!pair.success) throw new ActionError("Choose a course and subject");
    const created = unwrapChanged(
      await supabase
        .from("learning_modules")
        .insert({
          institute_id: session.instituteId,
          course_id: pair.data[0],
          subject_id: pair.data[1],
          title: input.title,
          position: input.position,
        })
        .select("id"),
    );
    redirect(`/learning/${created.id}` as Route);
  },
);

export const updateModule = defineAction(
  {
    permission: "content.manage",
    schema: z.object({ id, title: text(), position, is_archived: checkbox }),
  },
  async ({ input: { id, is_archived, ...values }, supabase }) => {
    unwrapChanged(
      await supabase
        .from("learning_modules")
        .update({ ...values, archived_at: is_archived ? new Date().toISOString() : null })
        .eq("id", id)
        .select("id"),
    );
    return "Module saved";
  },
);

export const publishModule = defineAction(
  { permission: "content.manage", schema: z.object({ module_id: id, batch_id: id }) },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("module_batches")
        // A trigger fills course_id from the batch.
        .insert({ ...input, institute_id: session.instituteId } as never)
        .select("batch_id"),
    );
    return "Module published to the batch";
  },
);

export const withdrawModule = defineAction(
  { permission: "content.manage", schema: z.object({ module_id: id, batch_id: id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("module_batches").delete().match(input).select("batch_id"));
    return "Module withdrawn from the batch";
  },
);

export const saveLesson = defineAction(
  {
    permission: "content.manage",
    schema: z.object({
      id: id.optional(),
      module_id: id,
      title: text(),
      body: optionalText(50_000),
      position,
      status: z.enum(["draft", "published", "archived"]),
    }),
  },
  async ({ input: { id, module_id, ...values }, session, supabase }) => {
    if (id) {
      unwrapChanged(await supabase.from("lessons").update(values).eq("id", id).select("id"));
    } else {
      unwrap(
        await supabase
          .from("lessons")
          .insert({ ...values, module_id, institute_id: session.instituteId })
          .select("id"),
      );
    }
    return "Lesson saved";
  },
);

export const addFileResource = defineAction(
  {
    permission: "content.manage",
    schema: z.object({
      lesson_id: id,
      title: text(),
      file_path: text(300),
      file_type: z.string().max(100).optional(),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("learning_resources")
        .insert({
          institute_id: session.instituteId,
          lesson_id: input.lesson_id,
          kind: "file",
          title: input.title,
          storage_path: input.file_path,
          mime_type: input.file_type,
        })
        .select("id"),
    );
    return "File added";
  },
);

export const addLinkResource = defineAction(
  {
    permission: "content.manage",
    schema: z.object({
      lesson_id: id,
      kind: z.enum(["video", "link"]),
      title: text(),
      url: z.url({ protocol: /^https$/, error: "Enter an address that starts with https://" }),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("learning_resources")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return "Link added";
  },
);

export const removeResource = defineAction(
  { permission: "content.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("learning_resources").delete().eq("id", input.id).select("id"),
    );
    return "Resource removed";
  },
);

export const setLessonDone = defineAction(
  { permission: "submissions.create", schema: z.object({ id, done: z.enum(["yes", "no"]) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_lesson_done", {
        p_lesson_id: input.id,
        p_is_done: input.done === "yes",
      }),
    );
    return input.done === "yes" ? "Marked as done" : "Marked as not done";
  },
);

export const addVideoNote = defineAction(
  {
    permission: "content.read",
    schema: z.object({
      resource_id: id,
      at_seconds: integer(0, 86_400),
      body: optionalText(2000),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("video_notes")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return input.body ? "Note saved" : "Bookmark saved";
  },
);

export const removeVideoNote = defineAction(
  { permission: "content.read", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(await supabase.from("video_notes").delete().eq("id", input.id).select("id"));
    return "Removed";
  },
);
