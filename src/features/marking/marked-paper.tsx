"use client";

import { CheckIcon, EraserIcon, PenIcon, TypeIcon, Undo2Icon, XIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { savePenMarks } from "@/features/marking/actions";
import { PEN_COLORS, type PenColor, type PenMark } from "@/features/marking/values";
import { cn } from "@/lib/utils";

const RENDER_WIDTH = 1400;
const MAX_PAGES = 100;
/** Points closer than this add nothing that anybody can see. */
const SMALLEST_STEP = 0.002;

const TOOLS = [
  ["pen", "Pen", PenIcon],
  ["tick", "Tick", CheckIcon],
  ["cross", "Cross", XIcon],
  ["text", "Text", TypeIcon],
  ["eraser", "Eraser", EraserIcon],
] as const;
type Tool = (typeof TOOLS)[number][0];
type Page = { url: string; ratio: number };
type MarkedPaperProps = {
  fileUrl: string;
  submissionId: string | null;
  answerId: string | null;
  canWrite: boolean;
  initial: Record<string, PenMark[]>;
};

const round = (value: number) => Math.round(value * 10_000) / 10_000;

/** Shows the pages of a paper with the marks on them. The person who marks it can draw. */
export function MarkedPaper({
  fileUrl,
  submissionId,
  answerId,
  canWrite,
  initial,
}: MarkedPaperProps) {
  const [pages, setPages] = useState<Page[]>();
  const [error, setError] = useState<string>();
  const [marks, setMarks] = useState(initial);
  const [changed, setChanged] = useState<readonly number[]>([]);
  /** The marks of a page before each change, the newest last. */
  const [history, setHistory] = useState<readonly { page: number; before: PenMark[] }[]>([]);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<PenColor>("red");
  const [text, setText] = useState("");
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    let isStopped = false;
    const urls: string[] = [];
    async function load() {
      const [{ renderPages }, response] = await Promise.all([import("@/lib/pdf"), fetch(fileUrl)]);
      if (!response.ok) throw new Error("Not found");
      const loaded: Page[] = [];
      const rendered = renderPages(await response.blob(), {
        width: RENDER_WIDTH,
        maxPages: MAX_PAGES,
      });
      for await (const { canvas } of rendered) {
        if (isStopped) return;
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", 0.85),
        );
        if (!blob) throw new Error("No picture");
        if (isStopped) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        loaded.push({ url, ratio: canvas.height / canvas.width });
      }
      if (!isStopped) setPages(loaded);
    }
    load().catch(() => {
      if (!isStopped) setError("The file cannot be shown here. Download it instead.");
    });
    return () => {
      isStopped = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [fileUrl]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (changed.length > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  function change(page: number, next: PenMark[]) {
    setHistory((current) => [...current, { page, before: marks[page] ?? [] }]);
    show(page, next);
  }

  function show(page: number, next: PenMark[]) {
    setMarks((current) => ({ ...current, [page]: next }));
    setChanged((current) => [...current.filter((other) => other !== page), page]);
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory(history.slice(0, -1));
    show(last.page, last.before);
  }

  function save() {
    startSaving(async () => {
      for (const page of changed) {
        const result = await savePenMarks({
          submissionId,
          answerId,
          page,
          marks: marks[page] ?? [],
        }).catch(() => ({ error: "Not saved. Check your connection and try again." }));
        if (result.error) {
          toast.error(result.error);
          return;
        }
        setChanged((current) => current.filter((other) => other !== page));
      }
      toast.success("Marks on the paper saved");
    });
  }

  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  }
  if (!pages) {
    return (
      <p role="status" className="text-sm">
        Opening the paper…
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {canWrite && (
        <div
          role="toolbar"
          aria-label="Marking tools"
          className="sticky top-14 z-10 flex flex-wrap items-center gap-2 border-b bg-background py-3"
        >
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
          {(Object.keys(PEN_COLORS) as PenColor[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-label={`Color ${name}`}
              aria-pressed={color === name}
              onClick={() => setColor(name)}
              className={cn(
                "size-7 rounded-full border-2",
                color === name ? "border-foreground" : "border-transparent",
              )}
              style={{ background: PEN_COLORS[name] }}
            />
          ))}
          {tool === "text" && (
            <Input
              value={text}
              maxLength={300}
              aria-label="Text to place"
              placeholder="Type, then tap the page"
              className="w-56"
              onChange={(event) => setText(event.target.value)}
            />
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={isSaving || history.length === 0}
            onClick={undo}
          >
            <Undo2Icon aria-hidden /> Undo
          </Button>
          <Button size="sm" disabled={isSaving || changed.length === 0} onClick={save}>
            Save marks
          </Button>
        </div>
      )}
      {pages.map((page, index) => (
        <PaperPage
          key={page.url}
          page={page}
          number={index + 1}
          count={pages.length}
          marks={marks[index + 1] ?? []}
          tool={canWrite && !isSaving ? tool : null}
          color={color}
          text={text.trim()}
          onChange={(next) => change(index + 1, next)}
        />
      ))}
    </div>
  );
}

type PaperPageProps = {
  page: Page;
  number: number;
  count: number;
  marks: PenMark[];
  tool: Tool | null;
  color: PenColor;
  text: string;
  onChange: (marks: PenMark[]) => void;
};

function PaperPage({ page, number, count, marks, tool, color, text, onChange }: PaperPageProps) {
  const [stroke, setStroke] = useState<number[]>([]);
  const strokeRef = useRef<number[] | null>(null);

  const locate = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      round((event.clientX - box.left) / box.width),
      round((event.clientY - box.top) / box.width),
    ] as const;
  };

  function start(event: React.PointerEvent<SVGSVGElement>) {
    if (!tool || tool === "eraser" || event.button !== 0) return;
    const point = locate(event);
    if (tool === "pen") {
      event.currentTarget.setPointerCapture(event.pointerId);
      strokeRef.current = [...point];
      setStroke([...point]);
    } else if (tool !== "text") {
      onChange([...marks, { tool, color, points: [...point] }]);
    } else if (text) {
      onChange([...marks, { tool, color, points: [...point], text }]);
    } else toast.error("Type the text first");
  }

  function move(event: React.PointerEvent<SVGSVGElement>) {
    const current = strokeRef.current;
    if (!current || current.length >= 3998) return;
    const [x, y] = locate(event);
    if (Math.hypot(x - current.at(-2)!, y - current.at(-1)!) < SMALLEST_STEP) return;
    current.push(x, y);
    setStroke([...current]);
  }

  function end() {
    const points = strokeRef.current;
    strokeRef.current = null;
    setStroke([]);
    if (points) onChange([...marks, { tool: "pen", color, points }]);
  }

  return (
    <figure className="relative mx-auto max-w-4xl overflow-hidden rounded-md border bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser from a private file */}
      <img src={page.url} alt={`Page ${number} of ${count}`} className="block w-full" />
      <svg
        viewBox={`0 0 1 ${page.ratio}`}
        role="img"
        aria-label={`Marks on page ${number}: ${marks.length}`}
        className={cn("absolute inset-0 size-full", tool && "cursor-crosshair touch-none")}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {marks.map((mark, index) => (
          <g
            key={index}
            onPointerDown={() => {
              if (tool === "eraser") onChange(marks.filter((other) => other !== mark));
            }}
          >
            <MarkShape mark={mark} />
          </g>
        ))}
        {stroke.length > 0 && <MarkShape mark={{ tool: "pen", color, points: stroke }} />}
      </svg>
    </figure>
  );
}

function MarkShape({ mark }: { mark: PenMark }) {
  const [x, y] = mark.points as [number, number];
  const color = PEN_COLORS[mark.color];
  if (mark.tool === "text") {
    return (
      <text x={x} y={y} fill={color} fontSize={0.022} fontWeight={600}>
        {mark.text}
      </text>
    );
  }
  const path =
    mark.tool === "pen"
      ? // A tap leaves a dot.
        `M${x} ${y}${mark.points.length === 2 ? `L${x} ${y}` : ""}${mark.points
          .slice(2)
          .map((value, index) => (index % 2 === 0 ? `L${value}` : ` ${value}`))
          .join("")}`
      : mark.tool === "tick"
        ? `M${x - 0.015} ${y}L${x - 0.004} ${y + 0.013}L${x + 0.02} ${y - 0.02}`
        : `M${x - 0.014} ${y - 0.014}L${x + 0.014} ${y + 0.014}M${x + 0.014} ${y - 0.014}L${x - 0.014} ${y + 0.014}`;
  return (
    <path
      d={path}
      fill="none"
      stroke={color}
      strokeWidth={0.004}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
