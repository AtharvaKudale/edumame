"use client";

import { useId, useState, useTransition } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { checkLessonQuiz, type CheckedAnswer } from "@/features/learning/quiz-action";

type Question = { id: string; prompt: string; options: string[]; is_multiple: boolean };

/** Practice questions with the right answers after each try. */
export function LessonQuiz({
  lessonId,
  questions,
}: {
  lessonId: string;
  questions: readonly Question[];
}) {
  const formId = useId();
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [checked, setChecked] = useState<Record<string, CheckedAnswer> | null>(null);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const answered = questions.filter(({ id }) => answers[id]?.length).length;
  const right = questions.filter(({ id }) => checked?.[id]?.isCorrect).length;

  const check = () =>
    startTransition(async () => {
      try {
        const result = await checkLessonQuiz({ lessonId, answers });
        startTransition(() => {
          setError("error" in result ? result.error : undefined);
          if ("checked" in result) setChecked(result.checked);
        });
      } catch {
        startTransition(() => setError("Your answers could not be checked. Try again."));
      }
    });

  return (
    <div className="space-y-6">
      <ol className="space-y-6">
        {questions.map((question, index) => {
          const promptId = `${formId}-${question.id}`;
          const chosen = answers[question.id] ?? [];
          const result = checked?.[question.id];
          return (
            <li key={question.id} className="space-y-2 text-sm">
              <p id={promptId} className="font-medium whitespace-pre-wrap">
                {index + 1}. {question.prompt}
              </p>
              {question.is_multiple && (
                <p className="text-xs text-muted-foreground">Choose every correct option.</p>
              )}
              <div
                role={question.is_multiple ? "group" : "radiogroup"}
                aria-labelledby={promptId}
                className="space-y-2"
              >
                {question.options.map((option, place) => {
                  const number = place + 1;
                  return (
                    <label
                      key={number}
                      className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted"
                    >
                      <input
                        type={question.is_multiple ? "checkbox" : "radio"}
                        name={promptId}
                        className="size-4 shrink-0 accent-primary"
                        disabled={isPending || checked !== null}
                        checked={chosen.includes(number)}
                        onChange={(event) => {
                          const others = question.is_multiple
                            ? chosen.filter((value) => value !== number)
                            : [];
                          setAnswers({
                            ...answers,
                            [question.id]: event.target.checked ? [...others, number] : others,
                          });
                        }}
                      />
                      <span className="min-w-0 flex-1 break-words">{option}</span>
                      {result?.correct.includes(number) && (
                        <span className="text-xs font-medium">Correct answer</span>
                      )}
                    </label>
                  );
                })}
              </div>
              {result && (
                <p className="whitespace-pre-wrap">
                  <strong>{result.isCorrect ? "Right." : "Not right."}</strong> {result.explanation}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm">
          {checked
            ? `You got ${right} of ${questions.length} right.`
            : `${answered} of ${questions.length} answered`}
        </p>
        {checked ? (
          <Button
            variant="outline"
            onClick={() => {
              setAnswers({});
              setChecked(null);
            }}
          >
            Try again
          </Button>
        ) : (
          <Button onClick={check} disabled={isPending || answered === 0}>
            {isPending ? "Checking…" : "Check my answers"}
          </Button>
        )}
      </div>
    </div>
  );
}
