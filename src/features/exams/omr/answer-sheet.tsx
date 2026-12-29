import { encode } from "uqr";

import {
  BUBBLE_RADIUS,
  MARKER_SIZE,
  MARKERS,
  OPTION_LETTERS,
  PAGE,
  QR,
  sheetCode,
  type SheetCode,
  type SheetRow,
} from "@/features/exams/omr/layout";

type AnswerSheetProps = {
  code: SheetCode;
  pages: number;
  rows: readonly SheetRow[];
  institute: string;
  exam: string;
  student: { name: string; admissionNo: string; batch: string };
};

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;

export function AnswerSheet({ code, pages, rows, institute, exam, student }: AnswerSheetProps) {
  const { data, size } = encode(sheetCode(code), { ecc: "M", border: 0 });
  const dot = QR.size / size;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
      role="img"
      aria-label={`Answer sheet of ${student.name}, page ${code.page} of ${pages}`}
      fontFamily="Arial, Helvetica, sans-serif"
      style={{ display: "block", width: "100%", background: "#fff" }}
    >
      {MARKERS.map(({ x, y }) => (
        <rect
          key={`${x}/${y}`}
          x={x - MARKER_SIZE / 2}
          y={y - MARKER_SIZE / 2}
          width={MARKER_SIZE}
          height={MARKER_SIZE}
        />
      ))}
      <g transform={`translate(${QR.x} ${QR.y}) scale(${dot})`} shapeRendering="crispEdges">
        {data.map((line, y) => (
          <path key={y} d={line.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")} />
        ))}
      </g>
      <text x={24} y={16} fontSize={4.5} fontWeight="bold">
        {shorten(institute, 55)}
      </text>
      <text x={16} y={28} fontSize={4.5}>
        {shorten(exam, 55)}
      </text>
      <text x={16} y={36} fontSize={4.5} fontWeight="bold">
        {shorten(student.name, 50)}
      </text>
      <text x={16} y={42} fontSize={3.5}>
        {shorten(`${student.admissionNo}, ${student.batch}`, 70)}
      </text>
      <text x={16} y={51} fontSize={3}>
        Fill the whole circle with a black or blue pen. Do not fold the sheet.
      </text>
      <text x={16} y={55.5} fontSize={3}>
        Do not write on the black squares or the code. Page {code.page} of {pages}.
      </text>
      {rows.map(({ question, label, bubbles }) => (
        <g key={question.id}>
          <text x={label.x + 8} y={label.y + 1.2} fontSize={3.5} textAnchor="end">
            {question.number}
          </text>
          {bubbles.map(({ x, y }, index) => (
            <g key={x}>
              <circle
                cx={x}
                cy={y}
                r={BUBBLE_RADIUS}
                fill="none"
                stroke="#555"
                strokeWidth={0.25}
              />
              <text x={x} y={y + 0.9} fontSize={2.5} textAnchor="middle" fill="#999">
                {question.kind === "true_false" ? "TF"[index] : OPTION_LETTERS[index]}
              </text>
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}
