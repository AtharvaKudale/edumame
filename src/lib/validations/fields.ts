import { z } from "zod";

const REQUIRED = "This field is required";

export const text = (max = 150) =>
  z.string({ error: REQUIRED }).trim().min(1, REQUIRED).max(max, `Use at most ${max} characters`);

/** Optional values reach the database as null, which also clears a value. */
export const optionalText = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .optional()
    .transform((value) => value || null);

export const id = z.uuid({ error: "Choose an option" });
export const optionalId = id.optional().transform((value) => value ?? null);

export const date = z.iso.date({ error: "Enter a date" });
export const optionalDate = date.optional().transform((value) => value ?? null);
export const time = z
  .string({ error: "Enter a time" })
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Enter a time");
/** The value of a datetime-local input, in the institute's time zone. */
export const localDateTime = z
  .string({ error: "Enter a date and time" })
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Enter a date and time");

export const email = z.email({ error: "Enter a valid email address" }).trim().toLowerCase();
export const optionalEmail = email.optional().transform((value) => value ?? null);
export const phone = z
  .string({ error: REQUIRED })
  .trim()
  .regex(/^\+?[\d\s()-]{7,20}$/, "Enter a valid phone number");
export const optionalPhone = phone.optional().transform((value) => value ?? null);

export const checkbox = z
  .literal("on")
  .optional()
  .transform((value) => value === "on");

export const integer = (min: number, max: number) =>
  z.coerce
    .number({ error: "Enter a number" })
    .int("Enter a whole number")
    .min(min, `Enter ${min} or more`)
    .max(max, `Enter ${max} or less`);

/** Up to five whole numbers with commas between them. Empty means none. */
export const dayList = (min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((value) => [...new Set((value ?? "").split(/[\s,]+/).filter(Boolean))].map(Number))
    .refine((days) => days.every((day) => Number.isInteger(day) && day >= min && day <= max), {
      message: `Enter whole numbers from ${min} to ${max}, such as 7, 3`,
    })
    .refine((days) => days.length <= 5, { message: "Enter at most five days" });

/**
 * An amount with at most two decimals. A number this short survives JSON
 * unchanged. PostgreSQL does all arithmetic on money and marks.
 */
export const amount = z
  .string({ error: "Enter an amount" })
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount such as 1500 or 1500.50")
  .transform(Number);

export const password = z
  .string({ error: REQUIRED })
  .min(10, "Use at least 10 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");
