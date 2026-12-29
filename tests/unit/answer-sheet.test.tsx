// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { AnswerSheet } from "@/features/exams/omr/answer-sheet";
import { layoutSheets, readSheetCode, sheetCode, type Point } from "@/features/exams/omr/layout";
import {
  findHomography,
  project,
  readSheetPhoto,
  type Photo,
} from "@/features/exams/omr/read-sheet";

const code = {
  examId: "0f6d9a52-6d3e-4c8b-9b1c-2f1e7a9d4c10",
  enrollmentId: "a1b2c3d4-e5f6-4789-8abc-def012345678",
  page: 1,
};
const questions = (count: number, options = 4) =>
  Array.from({ length: count }, (_, index) => ({
    id: `q${index + 1}`,
    number: index + 1,
    kind: "single",
    options,
  }));

type Fill = { question: number; option: number; opacity?: number };

/** Draws a sheet with filled circles, as a scanner at 200 dots per inch would see it. */
async function scan(rows: ReturnType<typeof layoutSheets>[number], fills: Fill[], width = 1654) {
  const svg = renderToStaticMarkup(
    <AnswerSheet
      code={code}
      pages={1}
      rows={rows}
      institute="Demo institute"
      exam="Mock test"
      student={{ name: "Aarav Demo", admissionNo: "A1", batch: "Science 11 A" }}
    />,
  );
  const pen = fills.map(({ question, option, opacity = 0.85 }) => {
    const { x, y } = rows[question - 1]!.bubbles[option - 1]!;
    return `<circle cx="${x + 0.3}" cy="${y - 0.2}" r="1.8" fill="#1a2f7a" opacity="${opacity}"/>`;
  });
  const drawn = svg.replace("</svg>", `${pen.join("")}</svg>`);
  const { data, info } = await sharp(Buffer.from(drawn), { density: 300 })
    .resize({ width })
    .flatten({ background: "#fff" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

/** Puts the sheet on a dark desk, seen at an angle and under uneven light. */
function photograph(sheet: Photo, corners: Point[], width: number, height: number): Photo {
  const { width: w, height: h } = sheet;
  const back = findHomography(corners, [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: 0, y: h },
    { x: w, y: h },
  ])!;
  const data = new Uint8ClampedArray(width * height * 4);
  let noise = 1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = project(back, { x, y });
      const [u, v] = [Math.round(at.x), Math.round(at.y)];
      const isPaper = u >= 0 && v >= 0 && u < w && v < h;
      const light = 0.95 - 0.4 * (x / width);
      noise = (noise * 16807) % 2147483647;
      for (let channel = 0; channel < 3; channel++) {
        const value = isPaper ? sheet.data[(v * w + u) * 4 + channel]! : 50;
        data[(y * width + x) * 4 + channel] = value * light + (noise % 17) - 8;
      }
      data[(y * width + x) * 4 + 3] = 255;
    }
  }
  return { data, width, height };
}

const read = (photo: Photo, rows: ReturnType<typeof layoutSheets>[number]) => {
  const result = readSheetPhoto(photo, () => rows);
  if (result.error !== undefined) throw new Error(result.error);
  return result;
};
const answers = (result: ReturnType<typeof read>) =>
  Object.fromEntries(
    result.rows.flatMap(({ questionId, filled }) => (filled.length ? [[questionId, filled]] : [])),
  );

describe("sheet code", () => {
  it("survives writing and reading", () => {
    expect(readSheetCode(sheetCode(code))).toEqual(code);
    expect(readSheetCode("https://example.test")).toBeNull();
  });
});

describe("layoutSheets", () => {
  it("fills the page in columns and starts another page when it is full", () => {
    const pages = layoutSheets(questions(200));
    expect(pages.flat()).toHaveLength(200);
    expect(pages.length).toBe(2);
    for (const { bubbles, label } of pages.flat()) {
      for (const { x, y } of [...bubbles, label]) {
        expect(x > 12 && x < 198 && y > 60 && y < 274).toBe(true);
      }
    }
  });
});

describe("readSheetPhoto", () => {
  const fills = [
    { question: 1, option: 2 },
    { question: 2, option: 4 },
    { question: 33, option: 1 },
    { question: 64, option: 3 },
    { question: 90, option: 1 },
    { question: 90, option: 4 },
  ];
  const expected = { q1: [2], q2: [4], q33: [1], q64: [3], q90: [1, 4] };
  const rows = layoutSheets(questions(90))[0]!;

  it("reads a clean scan", async () => {
    const result = read(await scan(rows, fills), rows);
    expect(result.code).toEqual(code);
    expect(answers(result)).toEqual(expected);
    expect(result.rows.some(({ isDoubtful }) => isDoubtful)).toBe(false);
  });

  it("reads a tilted photo on a dark desk in uneven light", async () => {
    const corners = [
      { x: 160, y: 130 },
      { x: 1350, y: 210 },
      { x: 90, y: 1840 },
      { x: 1440, y: 1790 },
    ];
    const photo = photograph(await scan(rows, fills), corners, 1500, 2000);
    expect(answers(read(photo, rows))).toEqual(expected);
  });

  it("reads a sheet that lies upside down or on its side", async () => {
    const sheet = await scan(rows, fills);
    const upsideDown = [
      { x: 1400, y: 1900 },
      { x: 100, y: 1880 },
      { x: 1380, y: 80 },
      { x: 120, y: 100 },
    ];
    expect(answers(read(photograph(sheet, upsideDown, 1500, 2000), rows))).toEqual(expected);
    const onItsSide = [
      { x: 1900, y: 90 },
      { x: 1910, y: 1400 },
      { x: 90, y: 110 },
      { x: 100, y: 1390 },
    ];
    expect(answers(read(photograph(sheet, onItsSide, 2000, 1500), rows))).toEqual(expected);
  });

  it("reads ten options and true or false", async () => {
    const many = layoutSheets(questions(5, 10))[0]!;
    expect(answers(read(await scan(many, [{ question: 5, option: 10 }]), many))).toEqual({
      q5: [10],
    });
    const two = layoutSheets(questions(4, 2))[0]!;
    const all = [1, 2, 3, 4].map((question) => ({ question, option: 1 + (question % 2) }));
    expect(answers(read(await scan(two, all), two))).toEqual({
      q1: [2],
      q2: [1],
      q3: [2],
      q4: [1],
    });
  });

  it("asks a person about a faint mark", async () => {
    const result = read(await scan(rows, [{ question: 3, option: 1, opacity: 0.25 }]), rows);
    expect(result.rows[2]).toEqual({ questionId: "q3", filled: [], isDoubtful: true });
    expect(result.rows.filter(({ isDoubtful }) => isDoubtful)).toHaveLength(1);
  });

  it("explains a photo that cannot be read", async () => {
    const sheet = await scan(rows, fills);
    const blank = { ...sheet, data: new Uint8ClampedArray(sheet.data.length).fill(255) };
    expect(readSheetPhoto(blank, () => rows).error).toMatch(/code was not found/);
    expect(readSheetPhoto(sheet, () => null).error).toMatch(/another exam/);
    const cut = { ...sheet, height: Math.floor(sheet.height * 0.8) };
    cut.data = sheet.data.slice(0, cut.width * cut.height * 4);
    expect(readSheetPhoto(cut, () => rows).error).toMatch(/four black squares/);
  });
});
