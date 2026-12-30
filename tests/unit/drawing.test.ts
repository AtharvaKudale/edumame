import { describe, expect, it } from "vitest";

import { clampView, toPage, zoomAt } from "@/features/live-classes/drawing";
import { readInk } from "@/features/live-classes/whiteboard";

describe("whiteboard view", () => {
  const start = { scale: 1, x: 0, y: 0 };
  it("never shows an empty edge", () => {
    expect(clampView({ scale: 1, x: 50, y: -50 })).toEqual(start);
    expect(clampView({ scale: 2, x: -5000, y: 10 })).toEqual({ scale: 2, x: -1920, y: 0 });
    expect(clampView({ scale: 0.2, x: 0, y: 0 }).scale).toBe(1);
  });
  it("keeps the point under the zoom where it is", () => {
    const view = zoomAt(start, 2, 480, 270);
    expect(toPage(view, 0.25, 0.25)).toEqual([480, 270]);
    expect(toPage(start, 0.25, 0.25)).toEqual([480, 270]);
  });
});

describe("lines of students", () => {
  it("accepts places on the board only", () => {
    expect(readInk("[[0,0],[0.5,1]]")).toEqual([
      [0, 0],
      [0.5, 1],
    ]);
    for (const bad of ["", "[]", "{}", "[[2,0]]", "[[0]]", '[["a",0]]']) {
      expect(readInk(bad), bad).toBeNull();
    }
    expect(readInk(JSON.stringify(Array(401).fill([0, 0])))).toBeNull();
  });
});
