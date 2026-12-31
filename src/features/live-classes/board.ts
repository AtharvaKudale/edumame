"use client";

import type { Room } from "livekit-client";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { z } from "zod";

import { createClient } from "@/lib/supabase/client";

const boardSchema = z.object({
  poll: z
    .object({
      id: z.string(),
      kind: z.enum(["poll", "quiz"]),
      question: z.string(),
      options: z.array(z.string()),
      is_open: z.boolean(),
      seconds_left: z.number().nullable(),
      my_choice: z.number().nullable(),
      my_points: z.number().nullable(),
      correct: z.number().nullable(),
      answers: z.number(),
      counts: z.array(z.number()).nullable(),
    })
    .nullable(),
  leaders: z.array(
    z.object({ place: z.number(), name: z.string(), points: z.number(), is_me: z.boolean() }),
  ),
  questions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      body: z.string(),
      votes: z.number(),
      is_mine: z.boolean(),
      is_voted: z.boolean(),
      is_answered: z.boolean(),
    }),
  ),
  hands: z.array(z.object({ identity: z.string(), name: z.string() })),
});
export type Board = z.infer<typeof boardSchema>;

const PULSE_MS = 20_000;
/** At most one read each second, so that forty votes do not cause forty reads. */
const PAUSE_MS = 1000;
/**
 * After a change that everyone hears of, each person waits a random time, up to this long for each
 * person in the class. 200 reads at one moment make a small database slow for seconds.
 */
const SPREAD_MS = 15;
const MAX_SPREAD_MS = 3000;
export const BOARD_TOPIC = "board";

/**
 * Keeps the polls, questions and hands of a class. The database holds them. A message through
 * the video server only says that something changed, and a regular pulse also keeps the log of
 * the time in the class.
 */
export function useBoard(classId: string, room: Room | undefined) {
  const [board, setBoard] = useState<Board>();
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastRead = useRef(0);
  const latest = useRef(0);

  const read = useCallback(
    async (isPulse: boolean) => {
      const number = ++latest.current;
      lastRead.current = Date.now();
      const supabase = createClient();
      const { data, error } = isPulse
        ? await supabase.rpc("live_class_pulse", {
            p_id: classId,
            p_is_active: document.visibilityState === "visible",
          })
        : await supabase.rpc("live_class_board", { p_id: classId });
      const parsed = boardSchema.safeParse(data);
      // An older answer that arrives late must not replace a newer one.
      if (!error && parsed.success && number === latest.current) setBoard(parsed.data);
    },
    [classId],
  );
  const readWithin = useCallback(
    (spread: number) => {
      if (waiting.current) return;
      const pause = Math.max(0, lastRead.current + PAUSE_MS - Date.now()) + Math.random() * spread;
      waiting.current = setTimeout(() => {
        waiting.current = undefined;
        void read(false);
      }, pause);
    },
    [read],
  );
  /** After something that this person did. */
  const refresh = useCallback(() => readWithin(0), [readWithin]);
  /** After something that the whole class hears of at the same moment. */
  const refreshWithClass = useCallback(
    () => readWithin(Math.min(MAX_SPREAD_MS, (room?.remoteParticipants.size ?? 0) * SPREAD_MS)),
    [readWithin, room],
  );

  const pulse = useEffectEvent(() => void read(true));
  useEffect(() => {
    if (!room) return;
    pulse();
    const timer = setInterval(() => pulse(), PULSE_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(waiting.current);
      waiting.current = undefined;
    };
  }, [room]);

  /** Tells others that the board changed: everyone, or only some people. */
  const announce = useCallback(
    (only?: string[]) => {
      refresh();
      void room?.localParticipant
        .publishData(new TextEncoder().encode("changed"), {
          reliable: true,
          topic: BOARD_TOPIC,
          destinationIdentities: only,
        })
        .catch(() => undefined);
    },
    [refresh, room],
  );
  return { board, refresh, refreshWithClass, announce };
}
