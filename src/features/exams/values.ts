export const QUESTION_KINDS = {
  single: "One correct option",
  multiple: "Several correct options",
  true_false: "True or false",
  short: "Short answer",
  long: "Long answer",
} as const;

export type QuestionKind = keyof typeof QUESTION_KINDS;

export const DIFFICULTIES = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;
export type Difficulty = keyof typeof DIFFICULTIES;

/** The database takes this many questions in one import. */
export const IMPORT_LIMIT = 200;

export type PaperQuestion = {
  exam_question_id: string;
  kind: QuestionKind;
  prompt: string;
  image_question_id: string | null;
  section_title: string | null;
  marks: number;
  negative_marks: number;
  selected_option_ids: string[];
  has_file: boolean;
  answer_text: string | null;
  options: { id: string; body: string }[];
};

/** What get_attempt_paper returns. It never holds an answer key. */
export type Paper = {
  attempt_id: string;
  title: string;
  instructions: string | null;
  server_time: string;
  expires_at: string;
  /** Set when the sections have their own time. The questions are then those of this section. */
  section: {
    id: string;
    title: string;
    number: number;
    sections: number;
    ends_at: string;
  } | null;
  questions: PaperQuestion[];
};

/** What get_attempt_review returns once the results are published. */
export type ReviewItem = {
  kind: QuestionKind;
  prompt: string;
  image_question_id: string | null;
  max_marks: number;
  answer_id: string;
  has_file: boolean;
  marks: number | null;
  feedback: string | null;
  answer_text: string | null;
  model_answer: string | null;
  explanation: string | null;
  options: { body: string; is_selected: boolean; is_correct: boolean }[];
};

type Place = { id: string; position: number; exam_sections: { position: number } | null } | null;

/** The order on the paper: by section, then by position, as the database numbers the questions. */
export function comparePlaces(a: Place, b: Place): number {
  const section = (place: Place) => place?.exam_sections?.position ?? Infinity;
  const inSections = section(a) === section(b) ? 0 : section(a) - section(b);
  return (
    inSections ||
    (a?.position ?? 0) - (b?.position ?? 0) ||
    (a?.id ?? "").localeCompare(b?.id ?? "")
  );
}

export const formatScore = (marks: number, max: number) =>
  `${marks} of ${max} (${Math.round((marks / max) * 1000) / 10}%)`;

type ExamTimes = {
  status: string;
  opens_at: string;
  closes_at: string;
  results_published_at: string | null;
};

/** The state people see, from the stored status and the clock. */
export function examState(exam: ExamTimes, now: number) {
  if (exam.status !== "published") return exam.status;
  if (exam.results_published_at) return "results_out";
  if (now < Date.parse(exam.opens_at)) return "scheduled";
  return now < Date.parse(exam.closes_at) ? "open" : "closed";
}
