import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { removeLessonQuestion, saveLessonQuestion } from "@/features/learning/actions";
import { questionFields } from "@/features/learning/forms";
import { LessonQuiz } from "@/features/learning/lesson-quiz";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

type PracticeProps = { lessonId: string; isStudent: boolean; canManage: boolean };

/** Students answer the practice questions of a lesson. Staff see them with their answers. */
export async function PracticeSection({ lessonId, isStudent, canManage }: PracticeProps) {
  const supabase = await createClient();
  const [questions, results] = await Promise.all([
    supabase
      .from("lesson_questions")
      .select(
        "id, position, prompt, options, is_multiple, lesson_question_keys(correct, explanation)",
      )
      .eq("lesson_id", lessonId)
      .order("position")
      .order("created_at")
      .order("id")
      .then(unwrap),
    isStudent
      ? supabase
          .from("lesson_quiz_results")
          .select("attempts, best_percent")
          .eq("lesson_id", lessonId)
          .then(unwrap)
      : [],
  ]);
  if (isStudent) {
    if (questions.length === 0) return null;
    const [result] = results;
    return (
      <Section title="Check yourself">
        <p className="mb-4 text-sm text-muted-foreground">
          For practice only. It does not count towards your marks.
          {result &&
            ` Your best try so far: ${Math.round(result.best_percent)}%, tries: ${result.attempts}.`}
        </p>
        <LessonQuiz
          lessonId={lessonId}
          questions={questions.map(({ id, prompt, options, is_multiple }) => ({
            id,
            prompt,
            options,
            is_multiple,
          }))}
        />
      </Section>
    );
  }
  return (
    <Section
      title="Practice questions"
      actions={
        canManage && (
          <FormDialog
            trigger="Add question"
            size="sm"
            title="Add a practice question"
            description="Students see the right answer after each try. It does not count as marks."
            action={saveLessonQuestion}
            submitLabel="Add"
            fields={questionFields(lessonId, { position: questions.length + 1 })}
          />
        )
      }
    >
      {questions.length === 0 ? (
        <EmptyState title="No practice questions" />
      ) : (
        <ol className="divide-y text-sm">
          {questions.map((question, index) => {
            const key = question.lesson_question_keys[0];
            return (
              <li key={question.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                <p className="font-medium whitespace-pre-wrap">
                  {index + 1}. {question.prompt}
                </p>
                <ul className="space-y-1">
                  {question.options.map((option, place) => (
                    <li key={place} className="flex flex-wrap gap-2">
                      <span>{option}</span>
                      {key?.correct.includes(place + 1) && (
                        <span className="text-muted-foreground">correct</span>
                      )}
                    </li>
                  ))}
                </ul>
                {key?.explanation && (
                  <p className="whitespace-pre-wrap text-muted-foreground">{key.explanation}</p>
                )}
                {canManage && (
                  <div className="flex gap-2">
                    <FormDialog
                      trigger="Edit question"
                      size="sm"
                      variant="outline"
                      title="Edit the practice question"
                      action={saveLessonQuestion}
                      fields={questionFields(lessonId, { ...question, ...key })}
                    />
                    <ActionButton
                      action={removeLessonQuestion}
                      values={{ id: question.id }}
                      label="Remove question"
                      confirm={{
                        title: "Remove this question?",
                        description: "Results that students already have are kept.",
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
