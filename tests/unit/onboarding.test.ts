import { describe, expect, it } from "vitest";

import { getNavigation } from "@/config/navigation";
import { ROLES } from "@/config/roles";
import { FIRST_STEPS, firstSteps } from "@/features/onboarding/guide";
import { joinSchema } from "@/features/onboarding/schema";

const student = {
  kind: "student",
  slug: "demo",
  full_name: "Nila Rao",
  date_of_birth: "2011-03-04",
  guardian_name: "Ravi Rao",
  relationship: "father",
  guardian_phone: "98000 00001",
  guardian_email: "Ravi@example.test",
  consent: "on",
};
const errorPaths = (value: object) =>
  joinSchema.safeParse(value).error?.issues.map(({ path }) => path.join("."));

describe("first steps", () => {
  it.each(ROLES)("leads %s only to pages of the own menu", (role) => {
    const menu = getNavigation([role]).flatMap(({ items }) => items.map(({ href }) => href));
    for (const { href } of FIRST_STEPS[role]) expect(menu).toContain(href);
  });

  it("names a page once for someone with two roles", () => {
    const pages = firstSteps(["teacher", "parent"]).map(({ href }) => href);
    expect(new Set(pages).size).toBe(pages.length);
  });
});

describe("joinSchema", () => {
  it("accepts a student whose guardian has the email address", () => {
    const result = joinSchema.parse(student);
    expect(result).toMatchObject({ email: null, guardian_email: "ravi@example.test" });
  });

  it("needs an email address of someone", () => {
    expect(errorPaths({ ...student, guardian_email: undefined })).toEqual(["guardian_email"]);
  });

  it("keeps the accounts of student and guardian apart", () => {
    expect(errorPaths({ ...student, email: "ravi@example.test" })).toEqual(["email"]);
  });

  it("needs consent, and a known kind of person", () => {
    expect(errorPaths({ ...student, consent: undefined })).toEqual(["consent"]);
    expect(errorPaths({ ...student, kind: "administrator" })).toEqual(["kind"]);
  });
});
