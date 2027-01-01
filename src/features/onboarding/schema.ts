import { z } from "zod";

import { RELATIONSHIPS, GENDERS } from "@/features/admissions/values";
import {
  date,
  email,
  optionalEmail,
  optionalId,
  optionalPhone,
  optionalText,
  phone,
  text,
} from "@/lib/validations/fields";

const shared = {
  slug: text(100),
  full_name: text(),
  message: optionalText(1000),
  consent: z.literal("on", { error: "Agree to continue" }),
};

/** One form for each kind of person. The database checks the same rules again. */
export const joinSchema = z
  .discriminatedUnion("kind", [
    z.object({
      ...shared,
      kind: z.literal("student"),
      date_of_birth: date,
      gender: z.enum(GENDERS).optional(),
      phone: optionalPhone,
      email: optionalEmail,
      address: optionalText(500),
      course_id: optionalId,
      guardian_name: text(),
      relationship: z.enum(RELATIONSHIPS, { error: "Choose an option" }),
      guardian_phone: phone,
      guardian_email: optionalEmail,
    }),
    z.object({
      ...shared,
      kind: z.literal("parent"),
      email,
      phone,
      relationship: z.enum(RELATIONSHIPS, { error: "Choose an option" }),
      child_name: text(),
      child_date_of_birth: date,
      child_admission_no: optionalText(40),
    }),
    z.object({
      ...shared,
      kind: z.literal("staff"),
      email,
      phone,
      position_wanted: text(100),
    }),
  ])
  .superRefine((value, context) => {
    if (value.kind !== "student") return;
    if (!value.email && !value.guardian_email) {
      context.addIssue({
        code: "custom",
        path: ["guardian_email"],
        message: "Enter the email address of the guardian or the student",
      });
    } else if (value.email === value.guardian_email) {
      context.addIssue({
        code: "custom",
        path: ["email"],
        message: "Use another address than the guardian, or leave this empty",
      });
    }
  });
