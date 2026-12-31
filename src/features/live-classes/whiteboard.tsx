"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EraserIcon,
  HandIcon,
  HighlighterIcon,
  PenIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";
import type * as LiveKit from "livekit-client";
import type { Room } from "livekit-client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  createDrawing,
  type Drawing,
  type DrawingState,
  type Ink,
} from "@/features/live-classes/drawing";
import { screenRate, screenSending } from "@/features/live-classes/screen";

export const WHITEBOARD_TRACK = "whiteboard";
export const INK_TOPIC = "ink";
const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const STUDENT_COLOR = "#7c3aed";
const COLORS = [
  ["Black", "#111111"],
  ["Blue", "#1d4ed8"],
  ["Red", "#dc2626"],
  ["Green", "#15803d"],
  ["Yellow", "#facc15"],
] as const;
const TOOLS = [
  ["pen", "Pen", PenIcon],
  ["marker", "Marker", HighlighterIcon],
  ["eraser", "Eraser", EraserIcon],
  ["move", "Move", HandIcon],
] as const;

const place = z.number().min(0).max(1);
const inkSchema = z
  .array(z.tuple([place, place]))
  .min(1)
  .max(400);
/** Reads a line that a student sent. Null for anything else. */
export const readInk = (text: string) => {
  try {
    return inkSchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
};
export const addStudentInk = (drawing: Drawing, line: [number, number][]) =>
  drawing.add(STUDENT_COLOR, line);

/** Where the pointer is on a picture of the board that fills the element as far as its shape allows. */
function placeOf(element: Element, event: { clientX: number; clientY: number }) {
  const box = element.getBoundingClientRect();
  const scale = Math.min(box.width / BOARD_WIDTH, box.height / BOARD_HEIGHT);
  const part = (at: number, start: number, size: number, full: number) =>
    Math.min(1, Math.max(0, (at - start - (size - full) / 2) / full));
  return [
    part(event.clientX, box.left, box.width, BOARD_WIDTH * scale),
    part(event.clientY, box.top, box.height, BOARD_HEIGHT * scale),
  ] as const;
}

type WhiteboardProps = {
  room: Room;
  kit: typeof LiveKit;
  /** The class sees the board. While it is off, the pages stay here for later. */
  isLive: boolean;
  onReady: (drawing: Drawing | undefined) => void;
};

/** The teacher writes here. The class gets it as a picture, like a shared screen. */
export function Whiteboard({ room, kit, isLive, onReady }: WhiteboardProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Drawing>(undefined);
  const last = useRef<readonly [number, number]>(undefined);
  const [state, setState] = useState<DrawingState>({
    page: 1,
    pages: 1,
    canUndo: false,
    zoom: 1,
  });
  const [tool, setTool] = useState<Ink["tool"] | "move">("pen");
  const [color, setColor] = useState<string>(COLORS[0][1]);
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    const board = createDrawing(canvas.current!, setState);
    drawing.current = board;
    onReady(board);
    return () => {
      onReady(undefined);
      board.close();
    };
  }, [onReady]);

  useEffect(() => {
    if (!isLive) return;
    const track = canvas.current!.captureStream(screenRate()).getVideoTracks()[0]!;
    // "text" would hold the picture rate at 30.
    track.contentHint = "motion";
    const published = room.localParticipant.publishTrack(track, {
      source: kit.Track.Source.ScreenShare,
      name: WHITEBOARD_TRACK,
      ...screenSending(),
    });
    published.catch(() => toast.error("The class does not see the whiteboard. Open it again."));
    return () => {
      void published
        .then(() => room.localParticipant.unpublishTrack(track, true))
        .catch(() => undefined);
    };
  }, [isLive, room, kit]);

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = placeOf(event.currentTarget, event);
    last.current = at;
    if (tool !== "move") drawing.current?.begin(tool, color, ...at);
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const from = last.current;
    if (!from) return;
    if (tool === "move") {
      const at = placeOf(event.currentTarget, event);
      drawing.current?.move(at[0] - from[0], at[1] - from[1]);
      last.current = at;
      return;
    }
    // The browser joins fast movements into one event. All of them make a smooth line.
    const all = event.nativeEvent.getCoalescedEvents();
    for (const part of all.length > 0 ? all : [event]) {
      drawing.current?.extend(...placeOf(event.currentTarget, part));
    }
  };
  const up = () => {
    last.current = undefined;
    drawing.current?.end();
  };
  const open = async (file: File) => {
    if (!FILE_TYPES.includes(file.type)) {
      toast.error("Use a PDF, JPEG, PNG or WebP file. Save slides as PDF first.");
      return;
    }
    setIsOpening(true);
    await drawing.current?.open(file).catch(() => toast.error("The file cannot be opened"));
    setIsOpening(false);
  };

  return (
    <section aria-label="Whiteboard" hidden={!isLive} className="space-y-2">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Whiteboard, page ${state.page} of ${state.pages}`}
        className={`aspect-video max-h-[70dvh] w-full touch-none rounded-xl border object-contain ${tool === "move" ? "cursor-grab" : "cursor-crosshair"}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(event) => drawing.current?.move(0, -event.deltaY / 1500)}
      />
      <div role="toolbar" aria-label="Whiteboard tools" className="flex flex-wrap gap-2">
        {TOOLS.map(([name, label, Icon]) => (
          <Button
            key={name}
            size="sm"
            variant={tool === name ? "default" : "outline"}
            aria-pressed={tool === name}
            onClick={() => setTool(name)}
          >
            <Icon aria-hidden /> {label}
          </Button>
        ))}
        {COLORS.map(([label, value]) => (
          <Button
            key={value}
            size="icon-sm"
            variant="outline"
            aria-label={label}
            aria-pressed={color === value}
            className={color === value ? "ring-2 ring-ring" : ""}
            onClick={() => {
              setColor(value);
              if (tool === "eraser" || tool === "move") setTool("pen");
            }}
          >
            <span className="size-4 rounded-full" style={{ background: value }} />
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          disabled={!state.canUndo}
          onClick={() => drawing.current?.undo()}
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!state.canUndo}
          onClick={() => drawing.current?.clear()}
        >
          Clear page
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Zoom out"
          disabled={state.zoom <= 1}
          onClick={() => drawing.current?.zoom(1 / 1.5)}
        >
          <ZoomOutIcon aria-hidden />
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Zoom in"
          onClick={() => drawing.current?.zoom(1.5)}
        >
          <ZoomInIcon aria-hidden />
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Previous page"
          disabled={state.page === 1}
          onClick={() => void drawing.current?.go(-1)}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <span className="self-center text-sm tabular-nums">
          {state.page} of {state.pages}
        </span>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Next page"
          disabled={state.page === state.pages}
          onClick={() => void drawing.current?.go(1)}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
        <Button size="sm" variant="outline" onClick={() => void drawing.current?.addPage()}>
          Add page
        </Button>
        <Button size="sm" variant="outline" asChild>
          <label className="cursor-pointer focus-within:ring-2 focus-within:ring-ring">
            {isOpening ? "Opening" : "Open PDF or picture"}
            <input
              type="file"
              className="sr-only"
              accept={FILE_TYPES.join(",")}
              disabled={isOpening}
              onChange={(event) => {
                const input = event.currentTarget;
                const file = input.files?.[0];
                if (file) void open(file);
                input.value = "";
              }}
            />
          </label>
        </Button>
      </div>
    </section>
  );
}

/** Lets a student who may speak draw over the picture of the whiteboard. */
export function DrawOver({ onLine }: { onLine: (text: string) => void }) {
  const [line, setLine] = useState<(readonly [number, number])[]>([]);
  const isDown = useRef(false);
  const finish = () => {
    if (!isDown.current) return;
    isDown.current = false;
    // One message holds about 15 KB, so a very long line keeps every second or third point.
    const step = Math.ceil(line.length / 400);
    const round = (value: number) => Math.round(value * 10_000) / 10_000;
    const points = line.filter((_, at) => at % step === 0);
    if (points.length > 0) onLine(JSON.stringify(points.map(([x, y]) => [round(x), round(y)])));
    // By then the line comes back in the picture of the teacher.
    setTimeout(() => {
      if (!isDown.current) setLine([]);
    }, 700);
  };
  return (
    <svg
      role="img"
      aria-label="Draw on the whiteboard"
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
      className="absolute inset-0 size-full cursor-crosshair touch-none"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        isDown.current = true;
        setLine([placeOf(event.currentTarget, event)]);
      }}
      onPointerMove={(event) => {
        if (!isDown.current) return;
        const at = placeOf(event.currentTarget, event);
        setLine((all) => [...all, at]);
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <polyline
        points={line.map(([x, y]) => `${x * BOARD_WIDTH},${y * BOARD_HEIGHT}`).join(" ")}
        fill="none"
        stroke={STUDENT_COLOR}
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
