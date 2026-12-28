import { describe, expect, it } from "vitest";

import { formatMonth, recentMonths } from "@/features/payroll/values";

describe("payroll months", () => {
  it("counts back over the new year", () => {
    expect(recentMonths("2027-01-31", 3)).toEqual(["2027-01-01", "2026-12-01", "2026-11-01"]);
  });
  it("names a month", () => {
    expect(formatMonth("2026-12-01")).toBe("December 2026");
  });
});
