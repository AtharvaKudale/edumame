import { describe, expect, it } from "vitest";

import { dayList } from "@/lib/validations/fields";

describe("dayList", () => {
  const days = dayList(0, 60);

  it("reads days with commas or spaces and drops repeats", () => {
    expect(days.parse("7, 3 3,0")).toEqual([7, 3, 0]);
  });

  it("reads an empty field as no days", () => {
    expect(days.parse(undefined)).toEqual([]);
  });

  it("refuses other text, days out of range and too many days", () => {
    for (const value of ["x", "-1", "61", "1.5", "1,2,3,4,5,6"]) {
      expect(days.safeParse(value).success).toBe(false);
    }
  });
});
