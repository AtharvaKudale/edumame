import { describe, expect, it } from "vitest";

import { getNavigation } from "@/config/navigation";
import type { Role } from "@/config/roles";

const titles = (...roles: Role[]) =>
  getNavigation(roles).flatMap((group) => group.items.map((item) => item.title));

describe("getNavigation", () => {
  it("shows administration only to administrators", () => {
    expect(titles("administrator")).toContain("Audit log");
    for (const role of ["admission_staff", "accountant", "teacher", "student", "parent"] as const) {
      expect(titles(role)).not.toContain("Audit log");
      expect(titles(role)).not.toContain("Users and roles");
    }
  });

  it("shows each role its own work", () => {
    expect(titles("admission_staff")).toContain("Enquiries");
    expect(titles("admission_staff")).not.toContain("Fees and receipts");
    expect(titles("accountant")).toContain("Fee structures");
    expect(titles("teacher")).not.toContain("Fees and receipts");
    expect(titles("student")).toContain("Examinations");
    expect(titles("parent")).toContain("Examinations");
    expect(titles("parent")).not.toContain("Learning content");
  });

  it("drops groups with no items and merges several roles without duplicates", () => {
    expect(getNavigation(["student"]).map((group) => group.title)).not.toContain("Admissions");
    const merged = titles("teacher", "accountant");
    expect(new Set(merged).size).toBe(merged.length);
  });
});
