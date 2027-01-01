import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { signedIn } from "./helpers";

const PAGES: Record<string, string[]> = {
  admin: [
    "/dashboard",
    "/students",
    "/join-requests",
    "/welcome",
    "/users",
    "/settings",
    "/audit-log",
    "/academics",
    "/branches",
    "/staff-attendance",
    "/staff-leave",
    "/payroll",
    "/recruitment",
    "/payslips",
    "/id-cards",
    "/certificates",
    "/leave",
    "/reconciliation",
    "/fees",
    "/reports",
    "/announcements",
  ],
  manager: ["/dashboard", "/students", "/staff", "/attendance", "/fees", "/timetable"],
  teacher: [
    "/leaderboard",
    "/current-affairs",
    "/helpdesk",
    "/discussions",
    "/mentoring",
    "/dashboard",
    "/live-classes",
    "/attendance",
    "/learning",
    "/assignments",
    "/question-banks",
    "/exams",
  ],
  student1: [
    "/welcome",
    "/planner",
    "/leaderboard",
    "/helpdesk",
    "/dashboard",
    "/profile",
    "/timetable",
    "/learning",
    "/exams",
    "/results",
    "/notifications",
  ],
  parent1: [
    "/dashboard",
    "/profile",
    "/id-cards",
    "/certificates",
    "/leave",
    "/attendance",
    "/fees",
    "/calendar",
    "/assignments",
    "/exams",
  ],
};

async function isAccessible(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(
      violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html.slice(0, 160)}`),
      name,
    )
    .toEqual([]);
}

for (const [name, paths] of Object.entries(PAGES)) {
  test(`pages of ${name} are accessible and fit the screen`, async ({ page }) => {
    await signedIn(page, name);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await isAccessible(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect.soft(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
    }
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`the parts, the search and the help are accessible in ${colorScheme} colors`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await signedIn(page, "admin");
    for (const path of [
      "/preview/administrator",
      "/students",
      "/fees",
      "/settings",
      "/dashboard",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await isAccessible(page, path);
    }
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("combobox").fill("demo");
    await expect(page.getByRole("option", { name: /Aarav Demo/ })).toBeVisible();
    await isAccessible(page, "search");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    await isAccessible(page, "help");
  });
}
