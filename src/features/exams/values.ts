export const QUESTION_KINDS = {
  single: "One correct option",
  multiple: "Several correct options",
  true_false: "True or false",
  short: "Short answer",
  long: "Long answer",
} as const;

export type QuestionKind = keyof typeof QUESTION_KINDS;

export type PaperQuestion = {
  exam_question_id: string;
  kind: QuestionKind;
  prompt: string;
  marks: number;
  negative_marks: number;
  selected_option_ids: string[];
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
  questions: PaperQuestion[];
};

/** What get_attempt_review returns once the results are published. */
export type ReviewItem = {
  kind: QuestionKind;
  prompt: string;
  max_marks: number;
  marks: number | null;
  feedback: string | null;
  answer_text: string | null;
  model_answer: string | null;
  explanation: string | null;
  options: { body: string; is_selected: boolean; is_correct: boolean }[];
};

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
