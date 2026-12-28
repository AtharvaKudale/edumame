import { describe, expect, it } from "vitest";

import { monthOf } from "@/features/staff/values";

describe("staff attendance", () => {
  it("finds the month of a date", () => {
    expect(monthOf("2026-12-28")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthOf("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });
});
