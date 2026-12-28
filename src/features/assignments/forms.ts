import type { Field, Option } from "@/components/forms/fields";
import { isoToZoned } from "@/lib/format";

type Assignment = {
  id: string;
  title: string;
  instructions: string | null;
  due_at: string;
  max_marks: number;
  allow_late: boolean;
  published_at: string | null;
};

export const assignmentFields = (
  timeZone: string,
  source: { classes: readonly Option[] } | { assignment: Assignment },
): Field[] => {
  const assignment = "assignment" in source ? source.assignment : undefined;
  return [
    "classes" in source
      ? {
          type: "select",
          name: "class",
          label: "Batch and subject",
          required: true,
          wide: true,
          options: source.classes,
        }
      : { type: "hidden", name: "id", value: source.assignment.id },
    {
      type: "text",
      name: "title",
      label: "Title",
      required: true,
      wide: true,
      defaultValue: assignment?.title,
    },
    {
      type: "textarea",
      name: "instructions",
      label: "Instructions",
      rows: 6,
      defaultValue: assignment?.instructions,
    },
    {
      type: "datetime-local",
      name: "due_at",
      label: "Due at",
      required: true,
      defaultValue: assignment && isoToZoned(assignment.due_at, timeZone),
    },
    {
      type: "amount",
      name: "max_marks",
      label: "Maximum marks",
      required: true,
      defaultValue: assignment?.max_marks ?? 10,
    },
    {
      type: "checkbox",
      name: "allow_late",
      label: "Accept late work, marked as late",
      defaultChecked: assignment?.allow_late,
    },
    {
      type: "checkbox",
      name: "is_published",
      label: "Published",
      defaultChecked: assignment ? assignment.published_at !== null : true,
    },
  ];
};
