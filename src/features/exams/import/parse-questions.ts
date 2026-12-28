import { DIFFICULTIES, type Difficulty, type QuestionKind } from "@/features/exams/values";

export type ImportedQuestion = {
  kind: QuestionKind;
  prompt: string;
  topic: string | null;
  marks: number;
  difficulty: Difficulty;
  options: { body: string; is_correct: boolean }[];
  model_answer: string | null;
  explanation: string | null;
};
/** One question of the file, with the reason when it cannot be imported. */
export type ImportRow = { number: number; prompt: string } & (
  { question: ImportedQuestion; error?: undefined } | { question?: undefined; error: string }
);

type Draft = {
  prompt: string;
  options: { letter: string; body: string; isMarked: boolean }[];
  answer: string;
  type: string;
  marks: string;
  topic: string;
  difficulty: string;
  explanation: string;
};
const emptyDraft = (): Draft => ({
  prompt: "",
  options: [],
  answer: "",
  type: "",
  marks: "",
  topic: "",
  difficulty: "",
  explanation: "",
});

export const LETTERS = "ABCDEFGHIJ";
const LONG_ANSWER_MARKS = 5;
const simplify = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

function kindFromText(type: string): QuestionKind | null {
  const text = simplify(type);
  if (!text) return null;
  if (/true/.test(text)) return "true_false";
  if (/multiple correct|several|more than one|msq|^multiple$/.test(text)) return "multiple";
  if (/long|essay|descriptive/.test(text)) return "long";
  if (/short|written|subjective/.test(text)) return "short";
  if (/mcq|single|one|choice/.test(text)) return "single";
  return null;
}

/** The positions of the correct options, from letters, numbers or the text of an option. */
function correctPositions(answer: string, options: Draft["options"]): number[] | null {
  const exact = options.findIndex((option) => simplify(option.body) === simplify(answer));
  if (exact >= 0) return [exact];
  const parts = answer
    .replace(/\boptions?\b/gi, " ")
    .split(/[\s,;/&()]+|\band\b/i)
    .filter(Boolean)
    .flatMap((part) => (/^[a-j]{2,}$/i.test(part) ? [...part] : [part]));
  const positions = parts.map((part) => {
    const token = part.replace(/[.)]$/, "");
    if (/^[a-j]$/i.test(token)) {
      return options.findIndex((option) => option.letter === token.toUpperCase());
    }
    return /^\d{1,2}$/.test(token) ? Number(token) - 1 : -1;
  });
  const isValid = positions.every((position) => position >= 0 && position < options.length);
  return positions.length > 0 && isValid ? [...new Set(positions)] : null;
}

function finish(draft: Draft, number: number): ImportRow {
  const prompt = draft.prompt.trim();
  const fail = (error: string): ImportRow => ({ number, prompt, error });
  if (!prompt) return fail("The question has no text");
  if (prompt.length > 5000) return fail("The question is longer than 5000 characters");

  const marksText = draft.marks.replace(/marks?/i, "").trim() || "1";
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(marksText) || Number(marksText) === 0) {
    return fail(`"${draft.marks}" is not a number of marks`);
  }
  const marks = Number(marksText);
  const level = simplify(draft.difficulty) || "medium";
  const difficulty = (Object.keys(DIFFICULTIES) as Difficulty[]).find((value) => value === level);
  if (!difficulty) return fail(`The difficulty "${draft.difficulty}" is not easy, medium or hard`);
  if (draft.type && !kindFromText(draft.type)) return fail(`The type "${draft.type}" is unknown`);

  const answer = draft.answer.trim();
  const shared = {
    prompt,
    marks,
    difficulty,
    topic: draft.topic.trim() || null,
    explanation: draft.explanation.trim() || null,
  };
  const type = kindFromText(draft.type);
  const options = draft.options.map((option) => ({ ...option, body: option.body.trim() }));
  const isTrueFalse =
    options.length === 0
      ? /^(true|false)$/i.test(answer) && (type === null || type === "true_false")
      : options.length === 2 && options.every(({ body }) => /^(true|false)$/i.test(body));

  if (isTrueFalse || type === "true_false") {
    const position = options.length > 0 ? correctPositions(answer, options)?.[0] : undefined;
    const marked = options.find(({ isMarked }) => isMarked)?.body;
    const value = simplify(
      (position === undefined ? undefined : options[position]!.body) ?? (answer || marked) ?? "",
    );
    if (!/^(true|false|t|f)$/.test(value)) return fail("The answer must be True or False");
    const question = {
      ...shared,
      kind: "true_false" as const,
      options: [{ body: "True", is_correct: value.startsWith("t") }],
      model_answer: null,
    };
    return { number, prompt, question };
  }

  if (options.length === 0) {
    if (type === "single" || type === "multiple") return fail("The options are missing");
    const kind = type ?? (marks >= LONG_ANSWER_MARKS ? "long" : "short");
    return {
      number,
      prompt,
      question: { ...shared, kind, options: [], model_answer: answer || null },
    };
  }

  if (type === "short" || type === "long") return fail("A written question has no options");
  if (options.length < 2 || options.length > 10) return fail("Give between 2 and 10 options");
  if (options.some(({ body }) => !body)) return fail("An option is empty");
  if (new Set(options.map(({ body }) => simplify(body))).size < options.length) {
    return fail("Two options are the same");
  }
  const marked = options.flatMap(({ isMarked }, index) => (isMarked ? [index] : []));
  const correct = answer ? correctPositions(answer, options) : marked;
  if (!correct) return fail(`The answer "${answer}" does not match an option`);
  if (correct.length === 0) return fail("The correct answer is missing");
  if (type === "single" && correct.length > 1) return fail("Only one option can be correct");
  const question = {
    ...shared,
    kind: type ?? (correct.length > 1 ? ("multiple" as const) : ("single" as const)),
    options: options.map(({ body }, index) => ({ body, is_correct: correct.includes(index) })),
    model_answer: null,
  };
  return { number, prompt, question };
}

const LABELS: [keyof Omit<Draft, "options" | "prompt">, RegExp][] = [
  ["answer", /^(?:correct\s+)?(?:answer|ans|option)\s*(?:key)?\s*[:=–-]\s*(.*)$/i],
  ["marks", /^marks?\s*[:=–-]\s*(.*)$/i],
  ["topic", /^(?:topic|chapter)\s*[:=–-]\s*(.*)$/i],
  ["difficulty", /^(?:difficulty|level)\s*[:=–-]\s*(.*)$/i],
  ["type", /^(?:question\s+)?type\s*[:=–-]\s*(.*)$/i],
  ["explanation", /^(?:explanation|solution|reason)\s*[:=–-]\s*(.*)$/i],
];
const QUESTION = /^(?:q(?:uestion|ue|n)?\s*[.:]?\s*(\d{1,4})\s*[.):-]?|(\d{1,4})\s*[.)])\s+(.*)$/i;
const OPTION = /^(\*)?\s*(?:\(([a-j])\)|([a-j])\s*[.)])\s*(.*)$/i;

/** Breaks "A) 3   B) 4" into its options. Only letters in order count, so "vitamin a) x" stays whole. */
function splitOptions(line: string): string[] {
  const parts: string[] = [];
  let rest = line;
  for (;;) {
    const letter = (OPTION.exec(rest)?.[2] ?? OPTION.exec(rest)?.[3])?.toUpperCase();
    const next = letter && LETTERS[LETTERS.indexOf(letter) + 1];
    const at = next
      ? rest.search(new RegExp(`\\s+\\*?\\s*(?:\\(${next}\\)|${next}\\s*[.)])\\s*\\S`, "i"))
      : -1;
    if (at < 0) return [...parts, rest];
    parts.push(rest.slice(0, at));
    rest = rest.slice(at).trim();
  }
}

/** Reads numbered questions with lettered options, as people type them in Word or a PDF. */
export function parseQuestionText(text: string): ImportRow[] {
  const drafts: Draft[] = [];
  let draft: Draft | undefined;
  let open: "prompt" | "option" | "answer" | "explanation" | "none" = "none";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\u00a0/g, " ").trim();
    if (!line) continue;
    const isOption = OPTION.test(line);
    const started = isOption ? null : QUESTION.exec(line);
    if (started) {
      draft = { ...emptyDraft(), prompt: started[3]! };
      drafts.push(draft);
      open = "prompt";
      continue;
    }
    if (!draft) continue;
    const label = LABELS.flatMap(([name, pattern]) => {
      const match = pattern.exec(line);
      return match ? [{ name, value: match[1]! }] : [];
    })[0];
    if (label) {
      draft[label.name] = label.value;
      open = label.name === "answer" || label.name === "explanation" ? label.name : "none";
      continue;
    }
    if (isOption && open !== "explanation") {
      for (const part of splitOptions(line)) {
        const [, star, bracketed, plain, body] = OPTION.exec(part)!;
        draft.options.push({
          letter: (bracketed ?? plain)!.toUpperCase(),
          body: body!,
          isMarked: star !== undefined,
        });
      }
      open = "option";
      continue;
    }
    // A line without a mark of its own continues the one before it.
    if (open === "prompt" || open === "answer" || open === "explanation") {
      draft[open] += `\n${line}`;
    } else if (open === "option") {
      draft.options.at(-1)!.body += ` ${line}`;
    }
  }
  return drafts.map((item, index) => finish(item, index + 1));
}

const HEADERS: Record<Exclude<keyof Draft, "options">, readonly string[]> = {
  prompt: ["question", "question text", "prompt"],
  answer: ["answer", "correct answer", "correct option", "correct", "ans", "key"],
  type: ["type", "question type"],
  marks: ["marks", "mark"],
  topic: ["topic", "chapter"],
  difficulty: ["difficulty", "level", "difficulty level"],
  explanation: ["explanation", "solution"],
};

/** Reads a sheet with one question in each row under a row of headings. */
export function parseQuestionRows(rows: readonly (readonly string[])[]): ImportRow[] | null {
  const headerAt = rows.findIndex((row) =>
    row.some((cell) => HEADERS.prompt.includes(simplify(cell))),
  );
  if (headerAt < 0) return null;
  const headings = rows[headerAt]!.map(simplify);
  const column = (name: keyof typeof HEADERS) =>
    headings.findIndex((heading) => HEADERS[name].includes(heading));
  const optionColumns = headings.flatMap((heading, index) => {
    const letter = /^(?:option|choice)?\s*([a-j]|\d{1,2})$/.exec(heading)?.[1]?.toUpperCase();
    if (!letter) return [];
    return [{ index, letter: /\d/.test(letter) ? (LETTERS[Number(letter) - 1] ?? "") : letter }];
  });
  return rows
    .slice(headerAt + 1)
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row, index) => {
      const cell = (name: keyof typeof HEADERS) => row[column(name)] ?? "";
      const options = optionColumns.flatMap(({ index: at, letter }) => {
        const body = (row[at] ?? "").trim();
        return body ? [{ letter, body, isMarked: false }] : [];
      });
      return finish(
        {
          prompt: cell("prompt"),
          answer: cell("answer"),
          type: cell("type"),
          marks: cell("marks"),
          topic: cell("topic"),
          difficulty: cell("difficulty"),
          explanation: cell("explanation"),
          options,
        },
        index + 1,
      );
    });
}
