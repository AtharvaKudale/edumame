import { describe, expect, it } from "vitest";

import { recentMonths } from "@/features/payroll/values";

describe("payroll months", () => {
  it("counts back over the new year", () => {
    expect(recentMonths("2027-01-31", 3)).toEqual(["2027-01-01", "2026-12-01", "2026-11-01"]);
  });
});
