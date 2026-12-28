/** Everything on an answer sheet, in millimetres on A4. The printer and the reader share it. */
export const PAGE = { width: 210, height: 297 };
export const MARKER_SIZE = 8;
/** Centres of the four black squares: top left, top right, bottom left, bottom right. */
export const MARKERS = [
  { x: 14, y: 14 },
  { x: 196, y: 14 },
  { x: 14, y: 283 },
  { x: 196, y: 283 },
] as const;
export const QR = { x: 158, y: 22, size: 28 };
export const BUBBLE_RADIUS = 2.1;
export const OPTION_LETTERS = "ABCDEFGHIJ";

const FIRST_ROW = 68;
const ROW_HEIGHT = 6.4;
const ROWS = 32;
const LEFT = 16;
const WIDTH = 178;
const NUMBER_WIDTH = 11;
const OPTION_WIDTH = 6;
const COLUMN_GAP = 5;

export type SheetQuestion = { id: string; number: number; kind: string; options: number };
export type Point = { x: number; y: number };
export type SheetRow = { question: SheetQuestion; label: Point; bubbles: Point[] };

/** Splits the questions over as many pages as they need. */
export function layoutSheets(questions: readonly SheetQuestion[]): SheetRow[][] {
  const most = Math.max(2, ...questions.map(({ options }) => options));
  const columnWidth = NUMBER_WIDTH + most * OPTION_WIDTH + COLUMN_GAP;
  const columns = Math.max(1, Math.floor((WIDTH + COLUMN_GAP) / columnWidth));
  const perPage = columns * ROWS;
  const pages: SheetRow[][] = [];
  questions.forEach((question, index) => {
    const place = index % perPage;
    const x = LEFT + Math.floor(place / ROWS) * columnWidth;
    const y = FIRST_ROW + (place % ROWS) * ROW_HEIGHT;
    const row = {
      question,
      label: { x, y },
      bubbles: Array.from({ length: question.options }, (_, option) => ({
        x: x + NUMBER_WIDTH + option * OPTION_WIDTH + BUBBLE_RADIUS,
        y,
      })),
    };
    (pages[Math.floor(index / perPage)] ??= []).push(row);
  });
  return pages;
}

export type SheetCode = { examId: string; enrollmentId: string; page: number };

const pack = (id: string) => id.replaceAll("-", "").toUpperCase();
const unpack = (hex: string) =>
  hex.toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

/** Capital letters and digits keep the QR code small. */
export const sheetCode = ({ examId, enrollmentId, page }: SheetCode) =>
  `EM1:${pack(examId)}:${pack(enrollmentId)}:${page}`;

export function readSheetCode(text: string): SheetCode | null {
  const match = /^EM1:([0-9A-F]{32}):([0-9A-F]{32}):(\d{1,2})$/.exec(text);
  return (
    match && { examId: unpack(match[1]!), enrollmentId: unpack(match[2]!), page: Number(match[3]) }
  );
}
