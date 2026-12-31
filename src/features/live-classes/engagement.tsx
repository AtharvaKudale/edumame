"use client";

import { ArrowBigUpIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { toast } from "sonner";

import { Section } from "@/components/shared/details";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { Board } from "@/features/live-classes/board";
import { describeDatabaseError } from "@/lib/errors";
import { parseOptions } from "@/lib/option-lines";
import { createClient } from "@/lib/supabase/client";

type Result = PromiseLike<{ error: { message: string; code?: string; details?: string } | null }>;

/** Runs a database function and shows why it was refused. */
function useCall(onDone: () => void) {
  const [isPending, startTransition] = useTransition();
  const call = (request: () => Result, onSuccess?: () => void) =>
    startTransition(async () => {
      const { error } = await request();
      if (error) toast.error(describeDatabaseError(error));
      else onSuccess?.();
      onDone();
    });
  return [call, isPending] as const;
}

function Countdown({ seconds, onEnd }: { seconds: number; onEnd: () => void }) {
  const [left, setLeft] = useState(seconds);
  const end = useEffectEvent(onEnd);
  useEffect(() => {
    const until = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const rest = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(rest);
      if (rest === 0) {
        clearInterval(timer);
        end();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [seconds]);
  return (
    <span role="timer" className="tabular-nums">
      {left} s
    </span>
  );
}

type PanelProps = { classId: string; board: Board; isHost: boolean; onChange: () => void };

export function PollPanel({
  classId,
  board,
  isHost,
  onChange,
  onVote,
  onEnd,
}: PanelProps & { onVote: () => void; onEnd: () => void }) {
  const { poll, leaders } = board;
  const [call, isPending] = useCall(onChange);
  const [vote, isVoting] = useCall(onVote);
  if (!poll && !isHost) return null;
  const total = Math.max(
    1,
    (poll?.counts ?? []).reduce((sum, count) => sum + count, 0),
  );
  const canVote =
    poll !== null && !isHost && poll.is_open && (poll.kind === "poll" || !poll.my_choice);

  return (
    <Section title={poll?.kind === "quiz" ? "Quiz" : "Poll"}>
      <div className="space-y-4 text-sm">
        {poll && (
          <div className="space-y-3">
            <div className="flex justify-between gap-3">
              <p className="font-medium break-words">{poll.question}</p>
              {poll.seconds_left !== null ? (
                <Countdown
                  // A new start for each reading, because the server knows the time.
                  key={`${poll.id} ${poll.seconds_left}`}
                  seconds={poll.seconds_left}
                  onEnd={onEnd}
                />
              ) : (
                !poll.is_open && <span className="text-muted-foreground">Closed</span>
              )}
            </div>
            <ul className="space-y-2">
              {poll.options.map((option, index) => {
                const number = index + 1;
                const count = poll.counts?.[index];
                const notes = [
                  poll.my_choice === number && "your answer",
                  poll.correct === number && "correct",
                ].filter(Boolean);
                return (
                  <li key={number}>
                    <Button
                      variant={poll.my_choice === number ? "default" : "outline"}
                      className="h-auto min-h-10 w-full justify-between gap-3 py-2 text-left whitespace-normal disabled:opacity-100"
                      aria-pressed={poll.my_choice === number}
                      disabled={!canVote || isVoting}
                      onClick={() =>
                        vote(() =>
                          createClient().rpc("vote_live_poll", {
                            p_poll_id: poll.id,
                            p_choice: number,
                          }),
                        )
                      }
                    >
                      <span className="min-w-0 break-words">
                        {option}
                        {notes.length > 0 && ` (${notes.join(", ")})`}
                      </span>
                      {count !== undefined && (
                        <span className="tabular-nums">
                          {count} ({Math.round((count / total) * 100)}%)
                        </span>
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
            <p role="status" className="text-muted-foreground">
              {poll.answers} answered
              {!isHost && poll.is_open && poll.kind === "quiz" && poll.my_choice
                ? ". The right answer shows when the time is up."
                : ""}
              {poll.my_points !== null && `. You earned ${poll.my_points} points.`}
            </p>
            {isHost && poll.is_open && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  call(() => createClient().rpc("close_live_poll", { p_poll_id: poll.id }))
                }
              >
                Close now
              </Button>
            )}
          </div>
        )}
        {leaders.length > 0 && (
          <div>
            <h3 className="mb-1 font-medium">Leaderboard</h3>
            <ol className="divide-y" aria-label="Leaderboard">
              {leaders.map((row, index) => (
                <li key={index} className="flex justify-between gap-3 py-1.5">
                  <span className={row.is_me ? "font-medium" : ""}>
                    {row.place}. {row.name}
                    {row.is_me && " (you)"}
                  </span>
                  <span className="tabular-nums">{row.points}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {isHost && (
          <details>
            <summary className="cursor-pointer font-medium">New poll or quiz</summary>
            <form
              className="mt-3 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const data = new FormData(form);
                const options = parseOptions(String(data.get("options") ?? ""));
                const right = options.flatMap((row, index) => (row.is_correct ? [index + 1] : []));
                if (right.length > 1) {
                  toast.error("Mark only one option as correct");
                  return;
                }
                call(
                  () =>
                    createClient().rpc("open_live_poll", {
                      p_id: classId,
                      p_question: String(data.get("question") ?? ""),
                      p_options: options.map(({ body }) => body),
                      p_correct: (right[0] ?? null)!,
                      p_seconds: Number(data.get("seconds")),
                    }),
                  () => form.reset(),
                );
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="live-question">Question</Label>
                <Input id="live-question" name="question" required maxLength={500} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="live-options">Options</Label>
                <Textarea
                  id="live-options"
                  name="options"
                  required
                  rows={4}
                  aria-describedby="live-options-hint"
                />
                <p id="live-options-hint" className="text-xs text-muted-foreground">
                  One on each line, 2 to 6 in all. Start the correct one with * to make it a quiz
                  with points.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="live-seconds">Time for a quiz</Label>
                <NativeSelect id="live-seconds" name="seconds" defaultValue="30">
                  {[15, 30, 60, 120].map((seconds) => (
                    <NativeSelectOption key={seconds} value={seconds}>
                      {seconds} seconds
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <Button type="submit" disabled={isPending}>
                Start
              </Button>
            </form>
          </details>
        )}
      </div>
    </Section>
  );
}

export function QuestionPanel({
  classId,
  board,
  isHost,
  onChange,
  onVote,
}: PanelProps & { onVote: () => void }) {
  const [call, isPending] = useCall(onChange);
  // The others see new votes with their next regular read.
  const [vote, isVoting] = useCall(onVote);
  const settle = (id: string, action: "answered" | "open" | "hide") =>
    call(() => createClient().rpc("settle_live_question", { p_question_id: id, p_action: action }));
  return (
    <Section title={`Questions: ${board.questions.length}`}>
      <ul aria-label="Questions" tabIndex={0} className="max-h-80 divide-y overflow-y-auto text-sm">
        {board.questions.length === 0 && (
          <li className="text-muted-foreground">
            {isHost
              ? "Questions of students appear here, the most wanted first."
              : "Ask here, or vote for a question that you have too."}
          </li>
        )}
        {board.questions.map((question) => (
          <li key={question.id} className="flex gap-3 py-2">
            <Button
              size="sm"
              variant={question.is_voted ? "default" : "outline"}
              aria-pressed={question.is_voted}
              aria-label={`Vote for: ${question.body}. Votes: ${question.votes}`}
              disabled={isHost || question.is_mine || question.is_answered || isVoting}
              onClick={() =>
                vote(() =>
                  createClient().rpc("vote_live_question", {
                    p_question_id: question.id,
                    p_is_up: !question.is_voted,
                  }),
                )
              }
            >
              <ArrowBigUpIcon aria-hidden /> {question.votes}
            </Button>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words">{question.body}</p>
              <p className="text-xs text-muted-foreground">
                {question.is_mine ? "You" : question.name}
                {question.is_answered && ", answered"}
              </p>
              {isHost && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => settle(question.id, question.is_answered ? "open" : "answered")}
                  >
                    {question.is_answered ? "Open again" : "Answered"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => settle(question.id, "hide")}
                  >
                    Hide
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!isHost && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const body = String(new FormData(form).get("question") ?? "").trim();
            if (!body) return;
            call(
              () => createClient().rpc("ask_live_question", { p_id: classId, p_body: body }),
              () => form.reset(),
            );
          }}
        >
          <Input name="question" aria-label="Your question" maxLength={500} autoComplete="off" />
          <Button type="submit" disabled={isPending}>
            Ask
          </Button>
        </form>
      )}
    </Section>
  );
}
