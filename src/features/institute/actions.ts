"use server";

import { z } from "zod";

import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import {
  integer,
  optionalEmail,
  optionalPhone,
  optionalText,
  text,
} from "@/lib/validations/fields";

export const saveInstitute = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({
      name: text(200),
      email: optionalEmail,
      phone: optionalPhone,
      address: optionalText(500),
      website: z
        .url({ protocol: /^https$/, error: "Enter an address that starts with https://" })
        .optional()
        .transform((value) => value ?? null),
      time_zone: text(60),
      currency: z.string().regex(/^[A-Z]{3}$/, "Use a three-letter code such as INR"),
      attendance_edit_hours: integer(0, 720),
    }),
  },
  async ({ input: { name, ...settings }, session, supabase }) => {
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update(settings)
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    unwrapChanged(
      await supabase.from("institutes").update({ name }).eq("id", session.instituteId).select("id"),
    );
    return "Settings saved";
  },
);

export const uploadLogo = defineAction(
  {
    permission: "institute.manage",
    schema: z.object({
      logo: z
        .file({ error: "Choose an image" })
        .max(1_048_576, "Use an image under 1 MB")
        .mime(["image/png", "image/jpeg", "image/webp"], "Use a PNG, JPEG or WebP image"),
    }),
  },
  async ({ input, session, supabase }) => {
    const path = `${session.instituteId}/logo/${crypto.randomUUID()}`;
    unwrap(
      await supabase.storage
        .from("institute-assets")
        .upload(path, input.logo, { contentType: input.logo.type }),
    );
    unwrapChanged(
      await supabase
        .from("institute_settings")
        .update({ logo_path: path })
        .eq("institute_id", session.instituteId)
        .select("institute_id"),
    );
    return "Logo updated";
  },
);
