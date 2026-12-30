"use client";

import { BookmarkIcon } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

import { ActionButton } from "@/components/forms/action-button";
import { ActionForm } from "@/components/forms/action-form";
import { VideoStage } from "@/components/shared/video-stage";
import { Button } from "@/components/ui/button";
import { addVideoNote, removeVideoNote } from "@/features/learning/actions";
import { saveVideoPosition } from "@/features/learning/position-action";
import {
  formatSeconds,
  playerCommands,
  readPlayerTime,
  trackedUrl,
} from "@/features/learning/video";
import { VIDEO_FRAME, VideoFrame } from "@/features/learning/video-frame";
import type { ReplayMessage } from "@/features/videos/chat-replay";
import { WatchVideo } from "@/features/videos/watch-video";

const SAVE_EVERY_SECONDS = 10;

type StudyPlayerProps = {
  resourceId: string;
  title: string;
  /** A YouTube or Vimeo player, or null for an uploaded video. */
  embed: string | null;
  /** A video at the video host, with the chat when it is a recording. */
  hosted?: { id: string; chat: readonly ReplayMessage[] };
  startSeconds: number;
  mark: string | undefined;
  notes: { id: string; at_seconds: number; body: string | null }[];
};

/** A lesson video that continues where the student stopped, with private notes. */
export function StudyPlayer({
  resourceId,
  title,
  embed,
  hosted,
  startSeconds,
  mark,
  notes,
}: StudyPlayerProps) {
  // The page refreshes after a note is saved. The player keeps its first start time.
  const [start] = useState(startSeconds);
  const [now, setNow] = useState(start);
  const progress = useRef<{ seconds: number; duration?: number; saved: number }>({
    seconds: start,
    saved: start,
  });
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const isVimeo = embed?.startsWith("https://player.vimeo.com/") ?? false;
  const isMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const save = () => {
    const { seconds, duration, saved } = progress.current;
    const whole = Math.floor(seconds);
    if (whole === saved) return;
    progress.current.saved = whole;
    void saveVideoPosition({
      resourceId,
      seconds: whole,
      duration: duration ? Math.max(1, Math.round(duration)) : undefined,
    });
  };
  const report = (seconds: number, duration?: number) => {
    progress.current.seconds = seconds;
    if (duration && Number.isFinite(duration)) progress.current.duration = duration;
    setNow(Math.floor(seconds));
    if (Math.abs(seconds - progress.current.saved) >= SAVE_EVERY_SECONDS) save();
  };
  const seek = (seconds: number) => {
    if (video.current) {
      video.current.currentTime = seconds;
      return;
    }
    if (!embed) return;
    frame.current?.contentWindow?.postMessage(
      playerCommands.seek(isVimeo, seconds),
      new URL(embed).origin,
    );
  };

  const saveBeforeLeaving = useEffectEvent(save);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") saveBeforeLeaving();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      saveBeforeLeaving();
    };
  }, []);

  const hasAnswered = useRef(false);
  const onMessage = useEffectEvent((event: MessageEvent) => {
    if (!embed || event.source !== frame.current?.contentWindow) return;
    if (event.origin !== new URL(embed).origin) return;
    hasAnswered.current = true;
    const time = readPlayerTime(event.data);
    if (time) report(time.seconds, time.duration ?? progress.current.duration);
  });
  const [isLoaded, setIsLoaded] = useState(false);
  useEffect(() => {
    if (!embed || !isLoaded) return;
    // A player starts to listen a moment after it loads, so ask until it answers.
    const ask = () => {
      if (hasAnswered.current) return clearInterval(timer);
      frame.current?.contentWindow?.postMessage(
        playerCommands.listen(isVimeo),
        new URL(embed).origin,
      );
    };
    const timer = setInterval(ask, 500);
    const listener = (event: MessageEvent) => onMessage(event);
    window.addEventListener("message", listener);
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", listener);
    };
  }, [embed, isLoaded, isVimeo]);

  return (
    <div className="space-y-3">
      {hosted ? (
        <WatchVideo
          ref={video}
          videoId={hosted.id}
          title={title}
          start={start}
          mark={mark}
          chat={hosted.chat}
          onTime={report}
          onStop={save}
        />
      ) : (
        <VideoStage mark={mark} className="max-w-3xl">
          {embed ? (
            <VideoFrame
              ref={frame}
              // The address is set in the browser, so the load event is never missed.
              src={isMounted ? trackedUrl(embed, start) : undefined}
              onLoad={() => isMounted && setIsLoaded(true)}
              title={title}
            />
          ) : (
            <video
              ref={video}
              controls
              preload="metadata"
              aria-label={title}
              // The fragment makes the browser start there, also before this script runs.
              src={`/files/resource/${resourceId}?play${start > 0 ? `#t=${start}` : ""}`}
              onTimeUpdate={(event) =>
                report(event.currentTarget.currentTime, event.currentTarget.duration)
              }
              onPause={save}
              onSeeked={(event) => {
                report(event.currentTarget.currentTime, event.currentTarget.duration);
                save();
              }}
              className={VIDEO_FRAME}
              controlsList="nofullscreen nodownload"
              disablePictureInPicture
              onContextMenu={(event) => event.preventDefault()}
            />
          )}
        </VideoStage>
      )}
      {start > 0 && (
        <p className="text-xs text-muted-foreground">You stopped at {formatSeconds(start)}.</p>
      )}
      <details className="max-w-3xl rounded-lg border px-3 py-2">
        <summary className="cursor-pointer font-medium">My notes ({notes.length})</summary>
        <div className="space-y-3 pt-3">
          {notes.length > 0 && (
            <ul className="divide-y">
              {notes.map((note) => (
                <li key={note.id} className="flex items-start gap-3 py-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="tabular-nums"
                    onClick={() => seek(note.at_seconds)}
                    aria-label={`Go to ${formatSeconds(note.at_seconds)}`}
                  >
                    {formatSeconds(note.at_seconds)}
                  </Button>
                  <p className="min-w-0 flex-1 break-words whitespace-pre-line">
                    {note.body ?? (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <BookmarkIcon aria-hidden className="size-4" />
                        Bookmark
                      </span>
                    )}
                  </p>
                  <ActionButton action={removeVideoNote} values={{ id: note.id }} label="Remove" />
                </li>
              ))}
            </ul>
          )}
          <ActionForm
            action={addVideoNote}
            submitLabel={`Save at ${formatSeconds(now)}`}
            resetOnSuccess
            columns={1}
            fields={[
              { type: "hidden", name: "resource_id", value: resourceId },
              { type: "hidden", name: "at_seconds", value: String(now) },
              {
                type: "text",
                name: "body",
                label: "Note",
                hint: "Leave it empty for a bookmark. Only you can see your notes.",
              },
            ]}
          />
        </div>
      </details>
    </div>
  );
}
