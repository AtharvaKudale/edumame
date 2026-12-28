import type { Field, Option } from "@/components/forms/fields";
import { isoToZoned } from "@/lib/format";

type LiveClass = { id: string; title: string; starts_at: string; ends_at: string };

const minutesOf = (row: LiveClass) =>
  Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 60_000);

export const liveClassFields = (
  timeZone: string,
  source: { classes: readonly Option[] } | { row: LiveClass },
): Field[] => {
  const row = "row" in source ? source.row : undefined;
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
      : { type: "hidden", name: "id", value: source.row.id },
    {
      type: "text",
      name: "title",
      label: "Topic",
      required: true,
      wide: true,
      defaultValue: row?.title,
    },
    {
      type: "datetime-local",
      name: "starts_at",
      label: "Starts at",
      required: true,
      defaultValue: row && isoToZoned(row.starts_at, timeZone),
    },
    {
      type: "number",
      name: "minutes",
      label: "Minutes",
      required: true,
      min: 5,
      max: 480,
      defaultValue: row ? minutesOf(row) : 60,
    },
    {
      type: "url",
      name: "join_url",
      label: row ? "New meeting link" : "Meeting link",
      required: !row,
      wide: true,
      hint: row
        ? "Leave it empty to keep the present link."
        : "Create the meeting in Zoom, Google Meet, Teams or YouTube and paste its link here.",
    },
  ];
};
