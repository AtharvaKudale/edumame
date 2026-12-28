import type { Field } from "@/components/forms/fields";

type Lesson = {
  id?: string;
  title?: string;
  body?: string | null;
  position: number;
  status?: string;
};

export const lessonFields = (moduleId: string, lesson: Lesson): Field[] => [
  ...(lesson.id ? [{ type: "hidden", name: "id", value: lesson.id } as const] : []),
  { type: "hidden", name: "module_id", value: moduleId },
  {
    type: "text",
    name: "title",
    label: "Title",
    required: true,
    wide: true,
    defaultValue: lesson.title,
  },
  { type: "textarea", name: "body", label: "Text", rows: 10, defaultValue: lesson.body },
  {
    type: "number",
    name: "position",
    label: "Position",
    required: true,
    min: 1,
    defaultValue: lesson.position,
  },
  {
    type: "select",
    name: "status",
    label: "Status",
    required: true,
    defaultValue: lesson.status ?? "published",
    options: [
      { value: "draft", label: "Draft" },
      { value: "published", label: "Published" },
      { value: "archived", label: "Archived" },
    ],
  },
];

/** Matches the allowed types of the "learning" bucket, without the video types. */
export const DOCUMENT_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export const LEARNING_FILE_TYPES = [...DOCUMENT_TYPES, "video/mp4", "video/webm"] as const;
