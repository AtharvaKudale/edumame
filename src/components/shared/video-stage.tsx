"use client";

import { MaximizeIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MOVE_EVERY_MS = 7000;

function Watermark({ text }: { text: string }) {
  const [place, setPlace] = useState({ left: 8, top: 12 });
  useEffect(() => {
    const timer = setInterval(
      () => setPlace({ left: 2 + Math.random() * 50, top: 4 + Math.random() * 78 }),
      MOVE_EVERY_MS,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <span
      aria-hidden
      data-watermark
      className="pointer-events-none absolute z-10 max-w-[48%] truncate text-xs text-white/50 select-none [text-shadow:0_0_2px_rgb(0_0_0/0.8)] sm:text-sm"
      style={{ left: `${place.left}%`, top: `${place.top}%` }}
    >
      {text}
    </span>
  );
}

type VideoStageProps = {
  /** Name and address of the viewer, which moves over the picture. Undefined for staff. */
  mark: string | undefined;
  className?: string;
  children: ReactNode;
};

/**
 * Shows who watches over a video. The full screen button belongs to the stage, because the one of a
 * player would show the picture without the name.
 */
export function VideoStage({ mark, className, children }: VideoStageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const canFill = useSyncExternalStore(
    () => () => {},
    () => document.fullscreenEnabled,
    () => false,
  );
  return (
    <div className="space-y-2">
      <div ref={stage} className={cn("relative overflow-hidden", className)}>
        {children}
        {mark && <Watermark text={mark} />}
      </div>
      {canFill && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => void stage.current?.requestFullscreen().catch(() => undefined)}
        >
          <MaximizeIcon aria-hidden /> Full screen
        </Button>
      )}
    </div>
  );
}
