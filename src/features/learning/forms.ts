import type { Field } from "@/components/forms/fields";
import { isoToZoned } from "@/lib/format";
import { formatOptions } from "@/lib/option-lines";

type Lesson = {
  id?: string;
  title?: string;
  body?: string | null;
  position: number;
  status?: string;
  available_from?: string | null;
};

type Question = {
  id?: string;
  position: number;
  prompt?: string;
  options?: readonly string[];
  correct?: readonly number[];
  explanation?: string | null;
};

export const lessonFields = (moduleId: string, lesson: Lesson, timeZone: string): Field[] => [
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
  {
    type: "datetime-local",
    name: "available_from",
    label: "Opens at",
    hint: "Students see a published lesson from this time. Leave it empty to open it at once.",
    wide: true,
    defaultValue: lesson.available_from && isoToZoned(lesson.available_from, timeZone),
  },
];

export const questionFields = (lessonId: string, question: Question): Field[] => [
  ...(question.id ? [{ type: "hidden", name: "id", value: question.id } as const] : []),
  { type: "hidden", name: "lesson_id", value: lessonId },
  {
    type: "textarea",
    name: "prompt",
    label: "Question",
    required: true,
    defaultValue: question.prompt,
  },
  {
    type: "textarea",
    name: "options",
    label: "Options",
    required: true,
    rows: 5,
    hint: "One option on each line, 2 to 8 in all. Start each correct option with *.",
    defaultValue:
      question.options &&
      formatOptions(
        question.options.map((body, index) => ({
          body,
          isCorrect: question.correct?.includes(index + 1) ?? false,
        })),
      ),
  },
  {
    type: "textarea",
    name: "explanation",
    label: "Explanation",
    hint: "Students read it after each try.",
    defaultValue: question.explanation,
  },
  {
    type: "number",
    name: "position",
    label: "Position",
    required: true,
    min: 1,
    defaultValue: question.position,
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
