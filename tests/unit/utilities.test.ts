import { describe, expect, it } from "vitest";

import { getInitials } from "@/lib/initials";
import { getPageRange } from "@/lib/pagination";
import { listParamsSchema } from "@/lib/validations/common";

describe("getInitials", () => {
  it.each([
    ["Asha Rao", "AR"],
    ["  asha   b  rao ", "AR"],
    ["Asha", "A"],
    ["", ""],
  ])("turns %j into %j", (name, initials) => {
    expect(getInitials(name)).toBe(initials);
  });
});

describe("getPageRange", () => {
  it.each([
    [
      { page: 1, pageSize: 20, total: 0 },
      { pageCount: 1, first: 0, last: 0 },
    ],
    [
      { page: 2, pageSize: 20, total: 40 },
      { pageCount: 2, first: 21, last: 40 },
    ],
    [
      { page: 3, pageSize: 20, total: 41 },
      { pageCount: 3, first: 41, last: 41 },
    ],
    [
      { page: 99, pageSize: 20, total: 41 },
      { pageCount: 3, first: 41, last: 41 },
    ],
  ])("handles %j", (input, expected) => {
    expect(getPageRange(input)).toEqual(expected);
  });
});

describe("listParamsSchema", () => {
  it("reads valid parameters and falls back on bad ones", () => {
    expect(listParamsSchema.parse({ page: "3", q: " rao " })).toEqual({ page: 3, q: "rao" });
    expect(listParamsSchema.parse({ page: "-1" })).toEqual({ page: 1, q: "" });
    expect(listParamsSchema.parse({ page: "abc", q: ["a"] })).toEqual({ page: 1, q: "" });
  });
});
