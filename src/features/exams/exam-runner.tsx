"use client";

import { CloudCheckIcon, CloudOffIcon, CloudUploadIcon, FlagIcon } from "lucide-react";
import { Fragment, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { saveAnswer, submitAttempt } from "@/features/exams/actions";
import { AnswerFile } from "@/features/exams/answer-file";
import { QuestionImage } from "@/features/exams/question-image";
import type { Paper, PaperQuestion } from "@/features/exams/values";
import { IDLE } from "@/lib/actions/state";
import { cn } from "@/lib/utils";

type Answer = { selected: string[]; text: string };
type SaveState = "saved" | "saving" | "failed";

const TYPING_PAUSE_MS = 1000;
const RETRY_MS = 5000;
const NEXT_SECTION_MS = 2000;
const HAND_IN_AGAIN_SECONDS = 5;

const formatRemaining = (seconds: number) => {
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
};

function readMarks(key: string): string[] {
  try {
    const marks: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    return Array.isArray(marks) ? marks.filter((mark) => typeof mark === "string") : [];
  } catch {
    return [];
  }
}

/** The countdown is a help for the student. The database enforces the deadline. */
type ExamRunnerProps = { paper: Paper; examId: string; instituteId: string };

export function ExamRunner({ paper, examId, instituteId }: ExamRunnerProps) {
  const router = useRouter();
  const { section } = paper;
  const isLastSection = !section || section.number === section.sections;
  // The last section ends with the exam.
  const endsAt = section && !isLastSection ? section.ends_at : paper.expires_at;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(
      paper.questions.map((question) => [
        question.exam_question_id,
        { selected: question.selected_option_ids, text: question.answer_text ?? "" },
      ]),
    ),
  );
  const [files, setFiles] = useState(
    () => new Set(paper.questions.flatMap((q) => (q.has_file ? [q.exam_question_id] : []))),
  );
  const [saves, setSaves] = useState<Record<string, SaveState>>({});
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.floor((Date.parse(endsAt) - Date.parse(paper.server_time)) / 1000)),
  );
  const [marks, setMarks] = useState<ReadonlySet<string>>(new Set());
  const marksKey = `exam-marks-${paper.attempt_id}`;
  // Marks are a note of the student, so they stay on this device. The server render has none.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMarks(new Set(readMarks(marksKey)));
  }, [marksKey]);
  function toggleMark(questionId: string) {
    const next = new Set(marks);
    if (!next.delete(questionId)) next.add(questionId);
    setMarks(next);
    try {
      sessionStorage.setItem(marksKey, JSON.stringify([...next]));
    } catch {
      // Without storage, the marks last until the page is loaded again.
    }
  }
  const [isSubmitting, startSubmitting] = useTransition();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, Answer>());
  const hasSubmitted = useRef(false);
  /** After the end, the seconds until the next try to hand in. */
  const nextTryIn = useRef(0);

  async function send(questionId: string) {
    const answer = pending.current.get(questionId);
    if (!answer) return;
    setSaves((current) => ({ ...current, [questionId]: "saving" }));
    const result = await saveAnswer({
      attemptId: paper.attempt_id,
      examQuestionId: questionId,
      selected: answer.selected,
      text: answer.text === "" ? null : answer.text,
    }).catch(() => ({ error: "offline", isClosed: false }));
    // A newer answer was typed during the request and has its own timer.
    if (pending.current.get(questionId) !== answer) return;
    if (!result.error) {
      pending.current.delete(questionId);
      setSaves((current) => ({ ...current, [questionId]: "saved" }));
      return;
    }
    setSaves((current) => ({ ...current, [questionId]: "failed" }));
    if (!result.isClosed) schedule(questionId, RETRY_MS);
  }

  function schedule(questionId: string, delay: number) {
    clearTimeout(timers.current.get(questionId));
    timers.current.set(
      questionId,
      setTimeout(() => void send(questionId), delay),
    );
  }

  function change(questionId: string, answer: Answer, delay: number) {
    setAnswers((current) => ({ ...current, [questionId]: answer }));
    pending.current.set(questionId, answer);
    schedule(questionId, delay);
  }

  function submit() {
    if (hasSubmitted.current) return;
    hasSubmitted.current = true;
    startSubmitting(async () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      await Promise.all([...pending.current.keys()].map(send));
      if (pending.current.size > 0 && remaining > 0) {
        hasSubmitted.current = false;
        toast.error("Some answers are not saved. Check your connection and try again.");
        return;
      }
      const formData = new FormData();
      formData.set("attempt_id", paper.attempt_id);
      formData.set("exam_id", examId);
      const result = await submitAttempt(IDLE, formData).catch(() => null);
      if (!result || result.status === "error") {
        hasSubmitted.current = false;
        toast.error(result?.message ?? "Not handed in. Check your connection and try again.", {
          id: "hand-in",
        });
      }
    });
  }

  // Counts from the server's clock, so a wrong clock on the device does no harm.
  const tick = useEffectEvent((left: number) => {
    setRemaining(left);
    if (left > 0) return;
    if (isLastSection) {
      if (nextTryIn.current > 0) {
        nextTryIn.current--;
        return;
      }
      nextTryIn.current = HAND_IN_AGAIN_SECONDS;
      submit();
    } else {
      for (const timer of timers.current.values()) clearTimeout(timer);
      void Promise.all([...pending.current.keys()].map(send));
    }
  });
  useEffect(() => {
    const startedAt = performance.now();
    const total = Math.floor((Date.parse(endsAt) - Date.parse(paper.server_time)) / 1000);
    const timer = setInterval(() => {
      tick(Math.max(0, total - Math.floor((performance.now() - startedAt) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, paper.server_time]);

  const isOver = remaining === 0;
  const isWaiting = isOver && !isLastSection;
  // The page then brings the next section, which replaces this component.
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => router.refresh(), NEXT_SECTION_MS);
    return () => clearInterval(timer);
  }, [isWaiting, router]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current.size > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const isAnswered = ({ exam_question_id: id }: PaperQuestion) => {
    const answer = answers[id]!;
    return answer.selected.length > 0 || answer.text.trim() !== "" || files.has(id);
  };
  const answered = paper.questions.filter(isAnswered).length;
  const marked = paper.questions.filter((question) => marks.has(question.exam_question_id)).length;
  const states = Object.values(saves);
  const saveState = (["failed", "saving", "saved"] as const).find((state) =>
    states.includes(state),
  );

  return (
    <div className="space-y-6">
      <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 border-b bg-background py-3">
        <p className="text-sm">
          <span className="text-muted-foreground">
            {section && !isLastSection ? "Section time left " : "Time left "}
          </span>
          <span role="timer" className="text-lg font-semibold tabular-nums">
            {formatRemaining(remaining)}
          </span>
        </p>
        <p className="text-sm text-muted-foreground">
          {answered} of {paper.questions.length} answered
        </p>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {saveState === "failed" ? (
            <>
              <CloudOffIcon aria-hidden className="size-4 text-destructive" />
              No connection. Keep this page open.
            </>
          ) : saveState === "saving" ? (
            <>
              <CloudUploadIcon aria-hidden className="size-4" />
              Saving your answers
            </>
          ) : (
            <>
              <CloudCheckIcon aria-hidden className="size-4 text-success" />
              Your answers save by themselves
            </>
          )}
        </p>
        {isLastSection && (
          <ConfirmDialog
            trigger={<Button disabled={isSubmitting}>Hand in</Button>}
            title="Hand in your exam?"
            description={`You answered ${answered} of ${paper.questions.length} questions.${marked > 0 ? ` You marked ${marked} to check again.` : ""} You cannot change them afterwards.`}
            confirmLabel="Hand in"
            onConfirm={submit}
          />
        )}
      </div>
      {section && (
        <div className="space-y-1">
          <h2 className="font-semibold">
            Section {section.number} of {section.sections}: {section.title}
          </h2>
          <p className="text-sm text-muted-foreground" role="status">
            {isWaiting
              ? "The time for this section is over. The next one opens now."
              : isLastSection
                ? "This is the last section."
                : "The next section opens by itself when this time is over. You cannot come back."}
          </p>
        </div>
      )}
      <p aria-live="polite" className="sr-only">
        {remaining === 300 && "Five minutes left"}
        {remaining === 60 && "One minute left"}
      </p>
      {paper.instructions && (
        <p className="max-w-prose text-sm whitespace-pre-wrap">{paper.instructions}</p>
      )}
      <nav aria-label="Questions" className="rounded-xl border bg-card p-4">
        <ol className="flex flex-wrap gap-2">
          {paper.questions.map((question, index) => {
            const isMarked = marks.has(question.exam_question_id);
            const isDone = isAnswered(question);
            return (
              <li key={question.exam_question_id}>
                <a
                  href={`#question-${index + 1}`}
                  aria-label={`Question ${index + 1}, ${isDone ? "answered" : "not answered"}${isMarked ? ", to check again" : ""}`}
                  className={cn(
                    "relative flex size-10 items-center justify-center rounded-lg border text-sm font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isDone && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {index + 1}
                  {isMarked && (
                    <FlagIcon
                      aria-hidden
                      className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-warning-soft p-1 text-warning-strong"
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">
          Filled: answered. Flag: to check again. Select a number to go to the question.
        </p>
      </nav>
      {paper.questions.map((question, index) => (
        <Fragment key={question.exam_question_id}>
          {!section &&
            question.section_title &&
            question.section_title !== paper.questions[index - 1]?.section_title && (
              <h2 className="font-semibold">{question.section_title}</h2>
            )}
          <QuestionCard
            number={index + 1}
            question={question}
            answer={answers[question.exam_question_id]!}
            save={saves[question.exam_question_id]}
            file={
              question.options.length === 0 && (
                <AnswerFile
                  attemptId={paper.attempt_id}
                  examQuestionId={question.exam_question_id}
                  folder={`${instituteId}/${paper.attempt_id}`}
                  hasFile={files.has(question.exam_question_id)}
                  isDisabled={isOver || isSubmitting}
                  onChange={(hasFile) =>
                    setFiles((current) => {
                      const next = new Set(current);
                      if (hasFile) next.add(question.exam_question_id);
                      else next.delete(question.exam_question_id);
                      return next;
                    })
                  }
                />
              )
            }
            isMarked={marks.has(question.exam_question_id)}
            onMark={() => toggleMark(question.exam_question_id)}
            isDisabled={isOver || isSubmitting}
            onChange={(answer, isTyping) =>
              change(question.exam_question_id, answer, isTyping ? TYPING_PAUSE_MS : 0)
            }
          />
        </Fragment>
      ))}
    </div>
  );
}

type QuestionCardProps = {
  number: number;
  question: PaperQuestion;
  answer: Answer;
  save: SaveState | undefined;
  file: React.ReactNode;
  isMarked: boolean;
  onMark: () => void;
  isDisabled: boolean;
  onChange: (answer: Answer, isTyping: boolean) => void;
};

function QuestionCard({
  number,
  question,
  answer,
  save,
  file,
  isMarked,
  onMark,
  isDisabled,
  onChange,
}: QuestionCardProps) {
  const id = question.exam_question_id;
  const isMultiple = question.kind === "multiple";
  return (
    <Card id={`question-${number}`} className="scroll-mt-44 sm:scroll-mt-36">
      <CardHeader>
        <CardTitle className="flex flex-wrap justify-between gap-2 text-sm">
          <h2>Question {number}</h2>
          <span className="font-normal text-muted-foreground">
            {question.marks} marks
            {question.negative_marks > 0 && `, minus ${question.negative_marks} if wrong`}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p id={`${id}-prompt`} className="whitespace-pre-wrap">
          {question.prompt}
        </p>
        {question.image_question_id && (
          <QuestionImage questionId={question.image_question_id} number={number} />
        )}
        {question.options.length > 0 ? (
          <div
            role={isMultiple ? "group" : "radiogroup"}
            aria-labelledby={`${id}-prompt`}
            className="space-y-2"
          >
            {isMultiple && (
              <p className="text-xs text-muted-foreground">Choose every correct option.</p>
            )}
            {question.options.map((option) => (
              <label
                key={option.id}
                className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:bg-muted has-checked:border-primary has-checked:bg-accent"
              >
                <input
                  type={isMultiple ? "checkbox" : "radio"}
                  name={id}
                  className="size-4 shrink-0 accent-primary"
                  disabled={isDisabled}
                  checked={answer.selected.includes(option.id)}
                  onChange={(event) => {
                    const others = isMultiple
                      ? answer.selected.filter((selected) => selected !== option.id)
                      : [];
                    onChange(
                      {
                        ...answer,
                        selected: event.target.checked ? [...others, option.id] : others,
                      },
                      false,
                    );
                  }}
                />
                {option.body}
              </label>
            ))}
          </div>
        ) : (
          <Textarea
            aria-labelledby={`${id}-prompt`}
            rows={question.kind === "long" ? 10 : 3}
            maxLength={20_000}
            disabled={isDisabled}
            value={answer.text}
            onChange={(event) => onChange({ ...answer, text: event.target.value }, true)}
          />
        )}
        {file}
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="ghost" size="sm" aria-pressed={isMarked} onClick={onMark}>
            <FlagIcon aria-hidden className={cn(isMarked && "fill-warning text-warning")} />
            {isMarked ? "Marked to check again" : "Check again later"}
          </Button>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {save === "saving" && "Saving…"}
            {save === "saved" && "Saved"}
            {save === "failed" && (
              <span className="text-destructive">Not saved. Trying again.</span>
            )}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
