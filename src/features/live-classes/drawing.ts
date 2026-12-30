import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

/** The size of the picture that the class sees. All ink is stored in these units. */
export const BOARD_WIDTH = 1920;
export const BOARD_HEIGHT = 1080;
const MAX_PAGES = 300;
const MAX_ZOOM = 4;
/** Pages are drawn twice as large, so they stay sharp when the teacher zooms in. */
const DETAIL = 2;

export type View = { scale: number; x: number; y: number };
export type Ink = {
  tool: "pen" | "marker" | "eraser";
  color: string;
  /** x and y after each other. */
  points: number[];
};
type Page = { strokes: Ink[]; source?: { document: PDFDocumentProxy; number: number } | Blob };
export type DrawingState = { page: number; pages: number; canUndo: boolean; zoom: number };

/** Keeps the page over the whole board, so no empty edge shows. */
export function clampView({ scale, x, y }: View): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, scale));
  const within = (value: number, size: number) => Math.min(0, Math.max(size - size * zoom, value));
  return { scale: zoom, x: within(x, BOARD_WIDTH), y: within(y, BOARD_HEIGHT) };
}
/** Changes the zoom around a point of the board that stays where it is. */
export function zoomAt(view: View, scale: number, x: number, y: number): View {
  const next = Math.min(MAX_ZOOM, Math.max(1, scale));
  const ratio = next / view.scale;
  return clampView({ scale: next, x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio });
}
/** From a place on the board, between 0 and 1, to a place on the page under it. */
export const toPage = (view: View, x: number, y: number) =>
  [(x * BOARD_WIDTH - view.x) / view.scale, (y * BOARD_HEIGHT - view.y) / view.scale] as const;

const WIDTHS: Record<Ink["tool"], number> = { pen: 5, marker: 28, eraser: 48 };

function trace(context: CanvasRenderingContext2D, { tool, color, points }: Ink) {
  context.save();
  context.globalCompositeOperation = tool === "eraser" ? "destination-out" : "source-over";
  context.globalAlpha = tool === "marker" ? 0.35 : 1;
  context.strokeStyle = color;
  context.lineWidth = WIDTHS[tool];
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  context.moveTo(points[0]!, points[1]!);
  // A line to the same place draws a dot.
  if (points.length === 2) context.lineTo(points[0]!, points[1]!);
  for (let at = 2; at < points.length; at += 2) context.lineTo(points[at]!, points[at + 1]!);
  context.stroke();
  context.restore();
}

/**
 * A whiteboard with pages on a canvas. A page is empty or shows a page of a PDF or a picture. Files
 * stay in this browser: the class only gets the picture of the canvas.
 */
export function createDrawing(canvas: HTMLCanvasElement, onChange: (state: DrawingState) => void) {
  canvas.width = BOARD_WIDTH;
  canvas.height = BOARD_HEIGHT;
  const context = canvas.getContext("2d", { alpha: false })!;
  const layer = document.createElement("canvas");
  layer.width = BOARD_WIDTH;
  layer.height = BOARD_HEIGHT;
  const ink = layer.getContext("2d")!;
  const tasks: PDFDocumentLoadingTask[] = [];
  let pages: Page[] = [{ strokes: [] }];
  let index = 0;
  let view: View = { scale: 1, x: 0, y: 0 };
  let backdrop: HTMLCanvasElement | undefined;
  let current: Ink | undefined;
  let frame = 0;
  let isClosed = false;

  const page = () => pages[index]!;
  const place = (target: CanvasRenderingContext2D) =>
    target.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

  const paint = () => {
    frame = 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    if (backdrop) {
      place(context);
      const width = backdrop.width / DETAIL;
      const height = backdrop.height / DETAIL;
      context.drawImage(
        backdrop,
        (BOARD_WIDTH - width) / 2,
        (BOARD_HEIGHT - height) / 2,
        width,
        height,
      );
      context.setTransform(1, 0, 0, 1, 0, 0);
    }
    context.drawImage(layer, 0, 0);
    if (current && current.tool !== "eraser") {
      place(context);
      trace(context, current);
    }
  };
  const repaint = () => {
    if (!isClosed) frame ||= requestAnimationFrame(paint);
  };
  /** Draws all ink of the page again, after a change that is not one more stroke. */
  const redraw = () => {
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    place(ink);
    for (const stroke of page().strokes) trace(ink, stroke);
    repaint();
  };
  const tell = () =>
    onChange({
      page: index + 1,
      pages: pages.length,
      canUndo: page().strokes.length > 0,
      zoom: view.scale,
    });
  const commit = (stroke: Ink) => {
    page().strokes.push(stroke);
    trace(ink, stroke);
    repaint();
    tell();
  };

  /** The picture behind the ink, as large as fits on the board. */
  const render = async (source: Page["source"]) => {
    if (!source) return undefined;
    const target = document.createElement("canvas");
    const fit = (width: number, height: number) => {
      const scale = Math.min(BOARD_WIDTH / width, BOARD_HEIGHT / height) * DETAIL;
      target.width = Math.round(width * scale);
      target.height = Math.round(height * scale);
      return scale;
    };
    if (source instanceof Blob) {
      const picture = await createImageBitmap(source);
      fit(picture.width, picture.height);
      target.getContext("2d")!.drawImage(picture, 0, 0, target.width, target.height);
      picture.close();
      return target;
    }
    const sheet = await source.document.getPage(source.number);
    const size = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({ scale: fit(size.width, size.height) });
    await sheet.render({ canvas: target, viewport }).promise;
    return target;
  };
  const go = async (next: number) => {
    index = Math.min(pages.length - 1, Math.max(0, next));
    current = undefined;
    backdrop = undefined;
    view = { scale: 1, x: 0, y: 0 };
    redraw();
    tell();
    const shown = page();
    const picture = await render(shown.source);
    // The teacher may have turned the page meanwhile.
    if (isClosed || shown !== page()) return;
    backdrop = picture;
    // An upright page starts at its top, twice as large. Otherwise its text is too small.
    if (picture && picture.height > picture.width) view = zoomAt(view, 2, BOARD_WIDTH / 2, 0);
    redraw();
    tell();
  };

  // A screen that does not change sends no pictures, and someone who joins late would see nothing.
  const alive = setInterval(repaint, 1000);
  repaint();

  return {
    go: (step: number) => go(index + step),
    addPage: () => {
      pages.splice(index + 1, 0, { strokes: [] });
      return go(index + 1);
    },
    /** Puts the pages of a PDF, or one picture, behind the page that is open. */
    open: async (file: File) => {
      let added: Page[];
      if (file.type === "application/pdf") {
        const { openPdf } = await import("@/lib/pdf");
        const task = await openPdf(new Uint8Array(await file.arrayBuffer()));
        tasks.push(task);
        const document = await task.promise;
        added = Array.from({ length: Math.min(document.numPages, MAX_PAGES) }, (_, at) => ({
          strokes: [],
          source: { document, number: at + 1 },
        }));
      } else {
        (await createImageBitmap(file)).close();
        added = [{ strokes: [], source: file }];
      }
      const isUnused = pages.length === 1 && !page().source && page().strokes.length === 0;
      if (isUnused) pages = added;
      else pages.splice(index + 1, 0, ...added);
      await go(isUnused ? 0 : index + 1);
    },
    begin: (tool: Ink["tool"], color: string, x: number, y: number) => {
      current = { tool, color, points: [...toPage(view, x, y)] };
      if (tool === "eraser") trace(ink, current);
      repaint();
    },
    extend: (x: number, y: number) => {
      if (!current) return;
      current.points.push(...toPage(view, x, y));
      if (current.tool === "eraser") trace(ink, current);
      repaint();
    },
    end: () => {
      const stroke = current;
      current = undefined;
      if (stroke) commit(stroke);
    },
    /** A line that a student drew on the picture of the board. */
    add: (color: string, places: readonly (readonly [number, number])[]) =>
      commit({ tool: "pen", color, points: places.flatMap(([x, y]) => toPage(view, x, y)) }),
    undo: () => {
      page().strokes.pop();
      redraw();
      tell();
    },
    clear: () => {
      page().strokes = [];
      redraw();
      tell();
    },
    zoom: (factor: number) => {
      view = zoomAt(view, view.scale * factor, BOARD_WIDTH / 2, BOARD_HEIGHT / 2);
      redraw();
      tell();
    },
    /** Moves the page by a part of the board. */
    move: (x: number, y: number) => {
      view = clampView({
        ...view,
        x: view.x + x * BOARD_WIDTH,
        y: view.y + y * BOARD_HEIGHT,
      });
      redraw();
    },
    close: () => {
      isClosed = true;
      clearInterval(alive);
      cancelAnimationFrame(frame);
      for (const task of tasks) void task.destroy();
    },
  };
}
export type Drawing = ReturnType<typeof createDrawing>;
