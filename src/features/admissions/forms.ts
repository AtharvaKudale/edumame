import type { Field, Option } from "@/components/forms/fields";
import {
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  GENDERS,
  RELATIONSHIPS,
  toOptions,
} from "@/features/admissions/values";
import type { Database } from "@/types/database";

type Tables = Database["public"]["Tables"];
type Enquiry = Pick<
  Tables["enquiries"]["Row"],
  | "id"
  | "prospect_name"
  | "phone"
  | "email"
  | "course_id"
  | "source"
  | "status"
  | "owner_id"
  | "notes"
>;

export function enquiryFields(
  courses: readonly Option[],
  owners: readonly Option[],
  enquiry?: Enquiry,
): Field[] {
  return [
    ...(enquiry ? [{ type: "hidden", name: "id", value: enquiry.id } as const] : []),
    {
      type: "text",
      name: "prospect_name",
      label: "Prospective student",
      required: true,
      defaultValue: enquiry?.prospect_name,
    },
    { type: "tel", name: "phone", label: "Phone", required: true, defaultValue: enquiry?.phone },
    { type: "email", name: "email", label: "Email", defaultValue: enquiry?.email },
    {
      type: "select",
      name: "course_id",
      label: "Course of interest",
      options: courses,
      defaultValue: enquiry?.course_id,
    },
    {
      type: "select",
      name: "source",
      label: "Source",
      required: true,
      options: toOptions(ENQUIRY_SOURCES),
      defaultValue: enquiry?.source ?? "walk_in",
    },
    {
      type: "select",
      name: "owner_id",
      label: "Owner",
      options: owners,
      defaultValue: enquiry?.owner_id,
    },
    ...(enquiry
      ? [
          {
            type: "select",
            name: "status",
            label: "Status",
            required: true,
            options: toOptions(ENQUIRY_STATUSES),
            defaultValue: enquiry.status,
          } as const,
        ]
      : []),
    { type: "textarea", name: "notes", label: "Notes", defaultValue: enquiry?.notes },
  ];
}

type Application = Partial<Tables["admission_applications"]["Row"]>;

export function applicationFields(
  courses: readonly Option[],
  years: readonly Option[],
  application: Application = {},
): Field[] {
  return [
    ...(application.id ? [{ type: "hidden", name: "id", value: application.id } as const] : []),
    ...(application.enquiry_id
      ? [{ type: "hidden", name: "enquiry_id", value: application.enquiry_id } as const]
      : []),
    {
      type: "text",
      name: "applicant_name",
      label: "Applicant name",
      required: true,
      defaultValue: application.applicant_name,
    },
    {
      type: "date",
      name: "date_of_birth",
      label: "Date of birth",
      required: true,
      defaultValue: application.date_of_birth,
    },
    {
      type: "select",
      name: "gender",
      label: "Gender",
      options: toOptions(GENDERS),
      defaultValue: application.gender,
    },
    { type: "tel", name: "phone", label: "Phone", defaultValue: application.phone },
    { type: "email", name: "email", label: "Email", defaultValue: application.email },
    {
      type: "select",
      name: "course_id",
      label: "Course",
      required: true,
      options: courses,
      defaultValue: application.course_id,
    },
    {
      type: "select",
      name: "academic_year_id",
      label: "Academic year",
      required: true,
      options: years,
      defaultValue: application.academic_year_id,
    },
    {
      type: "text",
      name: "guardian_name",
      label: "Guardian name",
      required: true,
      defaultValue: application.guardian_name,
    },
    {
      type: "select",
      name: "guardian_relationship",
      label: "Relationship",
      required: true,
      options: toOptions(RELATIONSHIPS),
      defaultValue: application.guardian_relationship ?? "parent",
    },
    {
      type: "tel",
      name: "guardian_phone",
      label: "Guardian phone",
      required: true,
      defaultValue: application.guardian_phone,
    },
    {
      type: "email",
      name: "guardian_email",
      label: "Guardian email",
      hint: "Needed for parent portal access.",
      defaultValue: application.guardian_email,
    },
    {
      type: "textarea",
      name: "address",
      label: "Address",
      rows: 2,
      defaultValue: application.address,
    },
    {
      type: "textarea",
      name: "review_notes",
      label: "Review notes",
      rows: 2,
      defaultValue: application.review_notes,
    },
  ];
}
