"use client";

import type Hls from "hls.js";
import { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { VIDEO_FRAME } from "@/features/learning/video-frame";

const infoSchema = z.object({
  state: z.enum(["ready", "preparing", "failed"]),
  url: z.string().optional(),
  trimStart: z.number(),
  trimEnd: z.number().nullable(),
});
const ASK_AGAIN_MS = 15_000;

type HostedVideoProps = {
  videoId: string;
  title: string;
  /** Where the viewer stopped, in seconds of the complete video. */
  start?: number;
  ref?: React.RefObject<HTMLVideoElement | null>;
  onTime?: (seconds: number, duration: number) => void;
  onStop?: () => void;
};

/** Plays a video in the size that fits the connection. The link expires and is asked for again. */
export function HostedVideo({ videoId, title, start = 0, ref, onTime, onStop }: HostedVideoProps) {
  const own = useRef<HTMLVideoElement>(null);
  const video = ref ?? own;
  const hls = useRef<Hls>(undefined);
  const trimEnd = useRef<number | null>(null);
  const qualityId = useId();
  const [state, setState] = useState<"loading" | "ready" | "preparing" | "failed">("loading");
  const [heights, setHeights] = useState<number[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [first] = useState(start);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let isGone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastRenewal = 0;
    const getInfo = async () => {
      const response = await fetch(`/api/videos/${videoId}`);
      return infoSchema.parse(await response.json());
    };
    const open = async () => {
      const info = await getInfo();
      if (isGone) return;
      setState(info.state);
      if (info.state === "preparing") {
        timer = setTimeout(() => void open().catch(() => setState("failed")), ASK_AGAIN_MS);
      }
      if (info.state !== "ready" || !info.url) return;
      trimEnd.current = info.trimEnd;
      const from = Math.max(first, info.trimStart);
      const { default: Player } = await import("hls.js");
      if (isGone) return;
      if (!Player.isSupported()) {
        // Safari on a phone plays it by itself.
        element.src = `${info.url}#t=${from}`;
        return;
      }
      const player = new Player({
        // A worker would need another rule in the security policy.
        enableWorker: false,
        capLevelToPlayerSize: true,
        startPosition: from,
        maxBufferLength: 30,
      });
      hls.current = player;
      player.on(Player.Events.MANIFEST_PARSED, () =>
        setHeights(player.levels.map(({ height }) => height)),
      );
      player.on(Player.Events.ERROR, (_event, { fatal, type }) => {
        if (!fatal) return;
        if (type === Player.ErrorTypes.MEDIA_ERROR) return player.recoverMediaError();
        // The link expired during a long break, or the connection was gone. Not more than once a minute.
        if (Date.now() - lastRenewal < 60_000) return setState("failed");
        lastRenewal = Date.now();
        const at = element.currentTime;
        void getInfo()
          .then(({ url }) => {
            if (isGone || !url) return;
            player.loadSource(url);
            player.startLoad(at);
            element.currentTime = at;
          })
          .catch(() => setState("failed"));
      });
      player.loadSource(info.url);
      player.attachMedia(element);
    };
    void open().catch(() => !isGone && setState("failed"));
    return () => {
      isGone = true;
      clearTimeout(timer);
      hls.current?.destroy();
      hls.current = undefined;
    };
  }, [videoId, first, attempt, video]);

  return (
    <div className="relative">
      <video
        ref={video}
        controls
        playsInline
        aria-label={title}
        controlsList="nofullscreen nodownload"
        disablePictureInPicture
        onContextMenu={(event) => event.preventDefault()}
        onTimeUpdate={({ currentTarget: element }) => {
          const end = trimEnd.current;
          // Whoever moves past the end on purpose still sees what is there.
          if (end !== null && element.currentTime >= end && element.currentTime < end + 1) {
            element.pause();
          }
          onTime?.(element.currentTime, end ?? element.duration);
        }}
        onPause={onStop}
        onSeeked={onStop}
        className={VIDEO_FRAME}
      />
      {state !== "ready" && (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg bg-neutral-900 p-4 text-center text-sm text-white"
        >
          {state === "loading" && "Loading"}
          {state === "preparing" &&
            "The video is being prepared. This takes a few minutes, and it then starts here by itself."}
          {state === "failed" && (
            <>
              The video could not be loaded.
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setState("loading");
                  setAttempt((count) => count + 1);
                }}
              >
                Try again
              </Button>
            </>
          )}
        </div>
      )}
      {heights.length > 1 && (
        <div className="absolute top-2 right-2">
          <label htmlFor={qualityId} className="sr-only">
            Quality
          </label>
          <NativeSelect
            id={qualityId}
            size="sm"
            defaultValue="-1"
            className="bg-black/60 text-white"
            onChange={(event) => {
              if (hls.current) hls.current.currentLevel = Number(event.target.value);
            }}
          >
            <NativeSelectOption value="-1">Auto</NativeSelectOption>
            {heights.map((height, level) => (
              <NativeSelectOption key={level} value={level}>
                {height}p
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
    </div>
  );
}
