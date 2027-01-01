import { expect, test } from "vitest";

import { getMenu, getNavigation } from "@/config/navigation";
import { ROLES } from "@/config/roles";
import { WORKFLOWS } from "@/config/workflows";

test.each(ROLES)("the steps of %s open pages of the role", (role) => {
  const hrefs = getNavigation([role]).flatMap((group) => group.items.map(({ href }) => href));
  const steps = WORKFLOWS[role].flatMap((flow) => flow.steps.map(({ href }) => href));
  expect(hrefs).toEqual(expect.arrayContaining(steps));
});

test.each(ROLES)("the menu of %s is short and complete", (role) => {
  const { daily, more } = getMenu([role]);
  expect(daily[0]!.href).toBe("/dashboard");
  expect(daily.length).toBeGreaterThanOrEqual(4);
  expect(daily.length).toBeLessThanOrEqual(8);
  const shown = [...daily, ...more.flatMap((group) => group.items)].map(({ href }) => href);
  const all = getNavigation([role]).flatMap((group) => group.items.map(({ href }) => href));
  expect(shown.toSorted()).toEqual(all.toSorted());
});

test("a person with two roles gets the daily pages of both, once", () => {
  const hrefs = getMenu(["teacher", "parent"]).daily.map(({ href }) => href);
  expect(hrefs).toEqual(expect.arrayContaining(["/learning", "/fees"]));
  expect(new Set(hrefs).size).toBe(hrefs.length);
});
