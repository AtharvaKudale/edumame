import jsQR from "jsqr";

import {
  BUBBLE_RADIUS,
  MARKER_SIZE,
  MARKERS,
  QR,
  readSheetCode,
  type Point,
  type SheetCode,
  type SheetRow,
} from "@/features/exams/omr/layout";

/** The pixels of a photo, four bytes each, as a canvas gives them. */
export type Photo = { data: Uint8ClampedArray; width: number; height: number };
export type ReadRow = { questionId: string; filled: number[]; isDoubtful: boolean };
export type ReadSheet =
  { code: SheetCode; rows: ReadRow[]; error?: undefined } | { error: string; code?: SheetCode };

type Homography = readonly number[];

/** How much darker than an empty circle a filled one is, from 0 to 1. */
const FILLED = 0.28;
const DOUBTFUL = 0.13;
const SEARCH_RADIUS_MM = 26;

/** The projection that takes four points on the sheet to four points in the photo. */
export function findHomography(from: readonly Point[], to: readonly Point[]): Homography | null {
  const rows = from.flatMap(({ x, y }, index) => {
    const { x: u, y: v } = to[index]!;
    return [
      [x, y, 1, 0, 0, 0, -u * x, -u * y, u],
      [0, 0, 0, x, y, 1, -v * x, -v * y, v],
    ];
  });
  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++) {
      if (Math.abs(rows[row]![column]!) > Math.abs(rows[pivot]![column]!)) pivot = row;
    }
    if (Math.abs(rows[pivot]![column]!) < 1e-9) return null;
    [rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!];
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row]![column]! / rows[column]![column]!;
      for (let cell = column; cell < 9; cell++) rows[row]![cell]! -= factor * rows[column]![cell]!;
    }
  }
  return [...rows.map((row, index) => row[8]! / row[index]!), 1];
}

export function project(h: Homography, { x, y }: Point): Point {
  const scale = h[6]! * x + h[7]! * y + h[8]!;
  return {
    x: (h[0]! * x + h[1]! * y + h[2]!) / scale,
    y: (h[3]! * x + h[4]! * y + h[5]!) / scale,
  };
}

function toGray({ data, width, height }: Photo) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 150 + data[i * 4 + 2]! * 29) >> 8;
  }
  return gray;
}

/** Sums of everything above and left of a pixel, for the mean of any rectangle in one step. */
function integrate(gray: Uint8Array, width: number, height: number) {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      line += gray[y * width + x]!;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1]! + line;
    }
  }
  return (left: number, top: number, right: number, bottom: number) => {
    const x0 = Math.max(0, Math.round(left));
    const y0 = Math.max(0, Math.round(top));
    const x1 = Math.min(width, Math.round(right));
    const y1 = Math.min(height, Math.round(bottom));
    if (x1 <= x0 || y1 <= y0) return 255;
    const at = (x: number, y: number) => sums[y * (width + 1) + x]!;
    return (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) / ((x1 - x0) * (y1 - y0));
  };
}

/** Finds the centre of the black square nearest to where it should be. */
function findMarker(
  gray: Uint8Array,
  { width, height }: Photo,
  mean: ReturnType<typeof integrate>,
  expected: Point,
  pixelsPerMm: number,
): Point | null {
  const reach = SEARCH_RADIUS_MM * pixelsPerMm;
  const window = 12 * pixelsPerMm;
  const left = Math.max(0, Math.floor(expected.x - reach));
  const top = Math.max(0, Math.floor(expected.y - reach));
  const right = Math.min(width, Math.ceil(expected.x + reach));
  const bottom = Math.min(height, Math.ceil(expected.y + reach));
  const columns = right - left;
  if (columns <= 0 || bottom <= top) return null;
  const isDark = (x: number, y: number) =>
    gray[y * width + x]! < 0.7 * mean(x - window, y - window, x + window, y + window);
  const seen = new Uint8Array(columns * (bottom - top));
  const wanted = (MARKER_SIZE * pixelsPerMm) ** 2;
  let best: { centre: Point; distance: number } | null = null;

  for (let startY = top; startY < bottom; startY++) {
    for (let startX = left; startX < right; startX++) {
      const start = (startY - top) * columns + startX - left;
      if (seen[start]) continue;
      seen[start] = 1;
      if (!isDark(startX, startY)) continue;
      const stack = [start];
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      let [minX, maxX, minY, maxY] = [startX, startX, startY, startY];
      while (stack.length > 0) {
        const at = stack.pop()!;
        const x = (at % columns) + left;
        const y = Math.floor(at / columns) + top;
        count++;
        sumX += x;
        sumY += y;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        for (const [nextX, nextY] of [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ] as const) {
          if (nextX < left || nextX >= right || nextY < top || nextY >= bottom) continue;
          const next = (nextY - top) * columns + nextX - left;
          if (seen[next]) continue;
          seen[next] = 1;
          if (isDark(nextX, nextY)) stack.push(next);
        }
      }
      const boxWidth = maxX - minX + 1;
      const boxHeight = maxY - minY + 1;
      const isSquare =
        count > wanted * 0.45 &&
        count < wanted * 1.8 &&
        boxWidth / boxHeight > 0.6 &&
        boxWidth / boxHeight < 1.65 &&
        // A square that stands on its corner fills half of its box.
        count / (boxWidth * boxHeight) > 0.48;
      if (!isSquare) continue;
      const centre = { x: sumX / count, y: sumY / count };
      const distance = Math.hypot(centre.x - expected.x, centre.y - expected.y);
      if (!best || distance < best.distance) best = { centre, distance };
    }
  }
  return best?.centre ?? null;
}

/** The mean of a small disc around a point of the sheet. */
function sample(
  gray: Uint8Array,
  { width, height }: Photo,
  h: Homography,
  centre: Point,
  r: number,
) {
  let sum = 0;
  let count = 0;
  const steps = 6;
  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      if (i * i + j * j > steps * steps) continue;
      const at = project(h, { x: centre.x + (i / steps) * r, y: centre.y + (j / steps) * r });
      const x = Math.round(at.x);
      const y = Math.round(at.y);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      sum += gray[y * width + x]!;
      count++;
    }
  }
  return count > 0 ? sum / count : 255;
}

/**
 * Reads the filled circles of a photographed or scanned sheet. The QR code tells whose sheet it is and
 * roughly where it lies, and the four squares then give the exact place of every circle.
 */
export function readSheetPhoto(
  photo: Photo,
  getRows: (code: SheetCode) => readonly SheetRow[] | null,
): ReadSheet {
  const found = jsQR(photo.data, photo.width, photo.height, { inversionAttempts: "dontInvert" });
  if (!found) return { error: "The code was not found. Take the photo again, sharp and complete." };
  const code = readSheetCode(found.data);
  if (!code) return { error: "This is not an EduMame answer sheet." };
  const rows = getRows(code);
  if (!rows) return { error: "This sheet belongs to another exam or student.", code };

  const { topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner } = found.location;
  const { x, y, size } = QR;
  const rough = findHomography(
    [
      { x, y },
      { x: x + size, y },
      { x, y: y + size },
      { x: x + size, y: y + size },
    ],
    [topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner],
  );
  if (!rough) return { error: "The code is not clear. Take the photo again.", code };

  const gray = toGray(photo);
  const mean = integrate(gray, photo.width, photo.height);
  const side = Math.hypot(topRightCorner.x - topLeftCorner.x, topRightCorner.y - topLeftCorner.y);
  const pixelsPerMm = side / size;
  const markers = MARKERS.map((marker) =>
    findMarker(gray, photo, mean, project(rough, marker), pixelsPerMm),
  );
  const exact = markers.every((marker) => marker !== null)
    ? findHomography(MARKERS, markers as Point[])
    : null;
  if (!exact) {
    return { error: "Not all four black squares are visible. Take the photo again.", code };
  }

  const scores = rows.map(({ bubbles }) =>
    bubbles.map((bubble) => {
      const paper = Math.max(
        ...[-1, 1].flatMap((dx) =>
          [-1, 1].map((dy) =>
            sample(gray, photo, exact, { x: bubble.x + dx * 3, y: bubble.y + dy * 3.2 }, 0.4),
          ),
        ),
      );
      return 1 - sample(gray, photo, exact, bubble, BUBBLE_RADIUS * 0.65) / Math.max(1, paper);
    }),
  );
  // Most circles are empty, so a low value of them all shows what an empty one looks like here.
  const sorted = scores.flat().sort((a, b) => a - b);
  const empty = sorted[Math.floor(sorted.length / 4)] ?? 0;
  return {
    code,
    rows: rows.map(({ question }, index) => {
      const values = scores[index]!.map((score) => score - empty);
      return {
        questionId: question.id,
        filled: values.flatMap((value, option) => (value >= FILLED ? [option + 1] : [])),
        isDoubtful: values.some((value) => value >= DOUBTFUL && value < FILLED),
      };
    }),
  };
}
