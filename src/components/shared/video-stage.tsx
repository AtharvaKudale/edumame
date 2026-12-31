"use client";

import { MaximizeIcon, MinimizeIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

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
  // An iPhone has no full screen for parts of a page, so there the stage covers the page.
  const [isCovering, setIsCovering] = useState(false);
  const fill = () => {
    if (document.fullscreenEnabled) {
      void stage.current?.requestFullscreen().catch(() => setIsCovering(true));
    } else setIsCovering(true);
  };
  return (
    <div className="space-y-2">
      <div
        ref={stage}
        className={cn(
          "relative overflow-hidden",
          className,
          isCovering &&
            "fixed inset-0 z-50 max-w-none rounded-none bg-black [&_video]:aspect-auto [&_video]:h-full [&_video]:max-h-none [&_video]:w-full",
        )}
      >
        {children}
        {mark && <Watermark text={mark} />}
        {isCovering && (
          <Button
            size="sm"
            variant="secondary"
            className="absolute top-3 right-3 z-20"
            onClick={() => setIsCovering(false)}
          >
            <MinimizeIcon aria-hidden /> Close
          </Button>
        )}
      </div>
      <Button size="sm" variant="outline" onClick={fill}>
        <MaximizeIcon aria-hidden /> Full screen
      </Button>
    </div>
  );
}
