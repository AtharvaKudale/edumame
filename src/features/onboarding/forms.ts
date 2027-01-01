import type { Field, Option } from "@/components/forms/fields";
import { GENDERS, RELATIONSHIPS, toOptions } from "@/features/admissions/values";
import type { JoinKind } from "@/features/onboarding/values";

const relationship: Field = {
  type: "select",
  name: "relationship",
  label: "Relationship to the student",
  required: true,
  options: toOptions(RELATIONSHIPS),
};

export function joinFields(
  kind: JoinKind,
  slug: string,
  institute: string,
  courses: readonly Option[],
): Field[] {
  const contact: Field[] = [
    {
      type: "email",
      name: "email",
      label: "Email",
      required: true,
      autoComplete: "email",
      hint: "Your invitation goes to this address.",
    },
    { type: "tel", name: "phone", label: "Phone", required: true, autoComplete: "tel" },
  ];
  const byKind: Record<JoinKind, Field[]> = {
    student: [
      { type: "text", name: "full_name", label: "Student's full name", required: true },
      { type: "date", name: "date_of_birth", label: "Date of birth", required: true },
      { type: "select", name: "gender", label: "Gender", options: toOptions(GENDERS) },
      {
        type: "select",
        name: "course_id",
        label: "Course",
        options: courses,
        emptyLabel: "Not sure yet",
      },
      {
        type: "email",
        name: "email",
        label: "Student's email",
        hint: "For the student's own account. Leave it empty if there is none.",
      },
      { type: "tel", name: "phone", label: "Student's phone" },
      { type: "text", name: "guardian_name", label: "Guardian's full name", required: true },
      relationship,
      { type: "tel", name: "guardian_phone", label: "Guardian's phone", required: true },
      {
        type: "email",
        name: "guardian_email",
        label: "Guardian's email",
        hint: "For the parent account.",
      },
      { type: "textarea", name: "address", label: "Address", rows: 2 },
    ],
    parent: [
      { type: "text", name: "full_name", label: "Your full name", required: true, wide: true },
      ...contact,
      { type: "text", name: "child_name", label: "Student's full name", required: true },
      {
        type: "date",
        name: "child_date_of_birth",
        label: "Student's date of birth",
        required: true,
      },
      relationship,
      {
        type: "text",
        name: "child_admission_no",
        label: "Admission number",
        hint: "It is on the ID card. It helps the office find the student.",
      },
    ],
    staff: [
      { type: "text", name: "full_name", label: "Your full name", required: true, wide: true },
      ...contact,
      {
        type: "text",
        name: "position_wanted",
        label: "Your work at the institute",
        required: true,
        wide: true,
        placeholder: "Mathematics teacher",
      },
    ],
  };
  return [
    { type: "hidden", name: "slug", value: slug },
    { type: "hidden", name: "kind", value: kind },
    ...byKind[kind],
    { type: "textarea", name: "message", label: "Message to the office", rows: 2 },
    {
      type: "checkbox",
      name: "consent",
      required: true,
      label: `I agree that ${institute} stores these details to answer this request`,
      hint: kind === "student" ? "For a student under 18, a parent or guardian agrees." : undefined,
    },
  ];
}
