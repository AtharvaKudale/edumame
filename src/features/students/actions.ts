"use server";

import { z } from "zod";

import { DOCUMENT_KINDS, DOCUMENT_TYPES } from "@/features/students/values";
import { GENDERS, RELATIONSHIPS } from "@/features/admissions/values";
import { sendInvitation } from "@/features/users/invite";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import {
  checkbox,
  date,
  id,
  optionalEmail,
  optionalId,
  optionalPhone,
  optionalText,
  phone,
  text,
} from "@/lib/validations/fields";

export const saveStudent = defineAction(
  {
    permission: "students.manage",
    schema: z.object({
      id,
      full_name: text(),
      date_of_birth: date,
      gender: z
        .enum(GENDERS)
        .optional()
        .transform((value) => value ?? null),
      phone: optionalPhone,
      email: optionalEmail,
      address: optionalText(500),
      status: z.enum(["active", "alumni", "withdrawn"]),
    }),
  },
  async ({ input: { id, ...values }, supabase }) => {
    unwrapChanged(await supabase.from("students").update(values).eq("id", id).select("id"));
    return "Student saved";
  },
);

export const addGuardian = defineAction(
  {
    permission: "guardians.manage",
    schema: z.object({
      student_id: id,
      full_name: text(),
      phone,
      email: optionalEmail,
      relationship: z.enum(RELATIONSHIPS),
    }),
  },
  async ({ input: { student_id, relationship, ...guardian }, session, supabase }) => {
    const institute_id = session.instituteId;
    const created = unwrapChanged(
      await supabase
        .from("guardians")
        .insert({ ...guardian, institute_id })
        .select("id"),
    );
    unwrap(
      await supabase
        .from("student_guardians")
        .insert({ institute_id, student_id, guardian_id: created.id, relationship })
        .select("student_id"),
    );
    return "Guardian added";
  },
);

export const linkGuardian = defineAction(
  {
    permission: "guardians.manage",
    schema: z.object({ student_id: id, guardian_id: id, relationship: z.enum(RELATIONSHIPS) }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("student_guardians")
        .insert({ ...input, institute_id: session.instituteId })
        .select("student_id"),
    );
    return "Guardian linked";
  },
);

export const updateGuardian = defineAction(
  {
    permission: "guardians.manage",
    schema: z.object({
      id,
      student_id: id,
      full_name: text(),
      phone,
      email: optionalEmail,
      has_portal_access: checkbox,
    }),
  },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase
        .from("guardians")
        .update({ full_name: input.full_name, phone: input.phone, email: input.email })
        .eq("id", input.id)
        .select("id"),
    );
    unwrapChanged(
      await supabase
        .from("student_guardians")
        .update({ has_portal_access: input.has_portal_access })
        .eq("guardian_id", input.id)
        .eq("student_id", input.student_id)
        .select("student_id"),
    );
    return "Guardian saved";
  },
);

export const unlinkGuardian = defineAction(
  { permission: "guardians.manage", schema: z.object({ student_id: id, guardian_id: id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("student_guardians").delete().match(input).select("student_id"),
    );
    return "Guardian removed from this student";
  },
);

export const enrollStudent = defineAction(
  {
    permission: "enrollments.manage",
    schema: z.object({ student_id: id, batch_id: id, reason: text(500) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("enroll_student", {
        p_student_id: input.student_id,
        p_batch_id: input.batch_id,
        p_reason: input.reason,
      }),
    );
    return "Student enrolled";
  },
);

export const changeEnrollment = defineAction(
  {
    permission: "enrollments.manage",
    schema: z.object({
      id,
      batch_id: optionalId,
      status: z.enum(["active", "completed", "withdrawn"]),
      reason: text(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("change_enrollment", {
        p_enrollment_id: input.id,
        p_batch_id: input.batch_id!,
        p_status: input.status,
        p_reason: input.reason,
      }),
    );
    return "Enrollment changed";
  },
);

export const uploadDocument = defineAction(
  {
    permission: "student_documents.manage",
    schema: z.object({
      student_id: id,
      kind: z.enum(DOCUMENT_KINDS),
      title: text(),
      file: z
        .file({ error: "Choose a file" })
        .max(10_485_760, "Use a file under 10 MB")
        .mime(DOCUMENT_TYPES, "Use a PDF, PNG, JPEG or WebP file"),
    }),
  },
  async ({ input: { file, ...values }, session, supabase }) => {
    const storage_path = `${session.instituteId}/${values.student_id}/${crypto.randomUUID()}`;
    unwrap(
      await supabase.storage
        .from("student-documents")
        .upload(storage_path, file, { contentType: file.type }),
    );
    unwrap(
      await supabase
        .from("student_documents")
        .insert({
          ...values,
          institute_id: session.instituteId,
          storage_path,
          mime_type: file.type,
          size_bytes: file.size,
        })
        .select("id"),
    );
    return "Document uploaded";
  },
);

export const verifyDocument = defineAction(
  { permission: "student_documents.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("verify_student_document", { p_document_id: input.id }));
    return "Document verified";
  },
);

export const archiveDocument = defineAction(
  { permission: "student_documents.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase
        .from("student_documents")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", input.id)
        .select("id"),
    );
    return "Document archived";
  },
);

export const inviteStudent = defineAction(
  { permission: "students.manage", schema: z.object({ id }) },
  async ({ input, session }) =>
    sendInvitation({ institute_id: session.instituteId, kind: "student", target_id: input.id }),
);

export const inviteGuardian = defineAction(
  { permission: "guardians.manage", schema: z.object({ id }) },
  async ({ input, session }) =>
    sendInvitation({ institute_id: session.instituteId, kind: "guardian", target_id: input.id }),
);
