"use client";

import { useEffect, useRef } from "react";

import { formatSeconds } from "@/features/learning/video";

export type ReplayMessage = { id: string; at: number; name: string; body: string };

/** The chat of the class, up to the moment that the recording shows. */
export function ChatReplay({ messages, now }: { messages: readonly ReplayMessage[]; now: number }) {
  const list = useRef<HTMLUListElement>(null);
  const shown = messages.filter(({ at }) => at <= now);
  const count = shown.length;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [count]);
  return (
    <section aria-label="Chat of the class" className="max-w-3xl rounded-lg border p-3 text-sm">
      <h3 className="font-medium">Chat</h3>
      {count === 0 ? (
        <p className="text-muted-foreground">Messages appear here while the recording plays.</p>
      ) : (
        <ul ref={list} className="max-h-48 space-y-1 overflow-y-auto pt-2" tabIndex={0}>
          {shown.map(({ id, at, name, body }) => (
            <li key={id} className="break-words">
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatSeconds(at)}
              </span>{" "}
              <span className="font-medium">{name}:</span> {body}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
