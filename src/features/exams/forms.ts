import type { Field, Option } from "@/components/forms/fields";
import { formatOptions } from "@/features/exams/parse-options";
import { DIFFICULTIES, QUESTION_KINDS, type QuestionKind } from "@/features/exams/values";
import { isoToZoned } from "@/lib/format";
import type { Database } from "@/types/database";

type Question = {
  id: string;
  kind: string;
  prompt: string;
  topic: string | null;
  default_marks: number;
  difficulty: string;
  image_path: string | null;
  options: { body: string; isCorrect: boolean }[];
  model_answer: string | null;
  explanation: string | null;
};

export const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const kindOptions = (kinds: readonly QuestionKind[]) =>
  kinds.map((value) => ({ value, label: QUESTION_KINDS[value] }));

/** Each family of question types gets only the fields that apply to it. */
export function questionFields(
  bank: { id: string; instituteId: string },
  family: "choice" | "true_false" | "written",
  question?: Question,
): Field[] {
  const specific: Record<typeof family, Field[]> = {
    choice: [
      {
        type: "select",
        name: "kind",
        label: "Type",
        required: true,
        options: kindOptions(["single", "multiple"]),
        defaultValue: question?.kind ?? "single",
      },
      {
        type: "textarea",
        name: "options",
        label: "Options",
        required: true,
        rows: 5,
        hint: "One option on each line. Start each correct one with *.",
        defaultValue: question && formatOptions(question.options),
      },
    ],
    true_false: [
      { type: "hidden", name: "kind", value: "true_false" },
      {
        type: "select",
        name: "is_true",
        label: "Correct answer",
        required: true,
        options: [
          { value: "true", label: "True" },
          { value: "false", label: "False" },
        ],
        defaultValue: question && String(question.options[0]?.isCorrect ?? false),
      },
    ],
    written: [
      {
        type: "select",
        name: "kind",
        label: "Type",
        required: true,
        options: kindOptions(["short", "long"]),
        defaultValue: question?.kind ?? "short",
      },
      {
        type: "textarea",
        name: "model_answer",
        label: "Model answer",
        hint: "Helps with marking. Students see it after the results are out.",
        defaultValue: question?.model_answer,
      },
    ],
  };
  return [
    { type: "hidden", name: "bank_id", value: bank.id },
    ...(question ? [{ type: "hidden", name: "id", value: question.id } as const] : []),
    {
      type: "textarea",
      name: "prompt",
      label: "Question",
      required: true,
      defaultValue: question?.prompt,
    },
    ...specific[family],
    {
      type: "amount",
      name: "marks",
      label: "Marks",
      required: true,
      defaultValue: question?.default_marks ?? 1,
    },
    {
      type: "select",
      name: "difficulty",
      label: "Difficulty",
      required: true,
      options: toOptions(DIFFICULTIES),
      defaultValue: question?.difficulty ?? "medium",
    },
    { type: "text", name: "topic", label: "Topic", defaultValue: question?.topic },
    {
      type: "file",
      name: "image",
      label: question?.image_path ? "New picture" : "Picture",
      hint: "PNG, JPEG or WebP, up to 5 MB.",
      bucket: "questions",
      folder: `${bank.instituteId}/${bank.id}`,
      accept: ["image/png", "image/jpeg", "image/webp"],
      maxMegabytes: 5,
    },
    ...(question?.image_path
      ? [{ type: "checkbox", name: "remove_image", label: "Remove the picture" } as const]
      : []),
    {
      type: "textarea",
      name: "explanation",
      label: "Explanation",
      hint: "Students see it after the results are out.",
      rows: 2,
      defaultValue: question?.explanation,
    },
  ];
}

type Exam = Database["public"]["Tables"]["exams"]["Row"];

export function examFields(
  timeZone: string,
  source: { subjects: readonly Option[] } | { exam: Exam },
): Field[] {
  const exam = "exam" in source ? source.exam : undefined;
  return [
    "subjects" in source
      ? {
          type: "select",
          name: "subject_id",
          label: "Subject",
          required: true,
          options: source.subjects,
        }
      : { type: "hidden", name: "id", value: source.exam.id },
    { type: "text", name: "title", label: "Title", required: true, defaultValue: exam?.title },
    {
      type: "datetime-local",
      name: "opens_at",
      label: "Opens at",
      required: true,
      defaultValue: exam && isoToZoned(exam.opens_at, timeZone),
    },
    {
      type: "datetime-local",
      name: "closes_at",
      label: "Closes at",
      required: true,
      defaultValue: exam && isoToZoned(exam.closes_at, timeZone),
    },
    {
      type: "number",
      name: "duration_minutes",
      label: "Duration in minutes",
      required: true,
      min: 1,
      max: 600,
      defaultValue: exam?.duration_minutes ?? 60,
    },
    {
      type: "number",
      name: "max_attempts",
      label: "Attempts",
      required: true,
      min: 1,
      max: 10,
      defaultValue: exam?.max_attempts ?? 1,
    },
    {
      type: "amount",
      name: "pass_marks",
      label: "Pass marks",
      required: true,
      defaultValue: exam?.pass_marks ?? 0,
    },
    {
      type: "textarea",
      name: "instructions",
      label: "Instructions",
      defaultValue: exam?.instructions,
    },
    {
      type: "checkbox",
      name: "is_on_paper",
      label: "Write this exam on paper",
      hint: "Print the paper and the answer sheets. The computer reads the filled circles.",
      defaultChecked: exam?.is_on_paper,
    },
    {
      type: "checkbox",
      name: "shuffle_questions",
      label: "Give each student the questions in a different order",
      defaultChecked: exam?.shuffle_questions,
    },
    {
      type: "checkbox",
      name: "shuffle_options",
      label: "Give each student the options in a different order",
      defaultChecked: exam?.shuffle_options,
    },
  ];
}
