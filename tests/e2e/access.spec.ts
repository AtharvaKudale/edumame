import { expect, test } from "@playwright/test";

import { account, signIn, signedIn } from "./helpers";

test("a wrong password and an unknown address get the same answer", async ({ page }) => {
  await signIn(page, "teacher", "wrong-password-1");
  const alert = page.getByText("The email address or password is wrong.");
  await expect(alert).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(account("teacher"));
  await signIn(page, "nobody", "wrong-password-1");
  await expect(alert).toBeVisible();
});

test("sign-in returns to the requested page and sign-out ends the session", async ({ page }) => {
  await page.goto("/batches?page=1");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel("Email").fill(account("teacher"));
  await page.getByLabel("Password").fill("Demo-pass-2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/batches\?page=1$/);
  await page.getByRole("button", { name: /account menu/i }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/batches");
  await expect(page).toHaveURL(/\/login\?next=/);
});

// Which pages each role may open. Every other page answers "Page not found".
const PAGES = [
  "/users",
  "/staff",
  "/settings",
  "/audit-log",
  "/academics",
  "/batches",
  "/enquiries",
  "/applications",
  "/students",
  "/assignments",
  "/exams",
  "/question-banks",
];
const ALLOWED: Record<string, string[]> = {
  admin: PAGES,
  admissions: ["/batches", "/enquiries", "/applications", "/students"],
  accountant: ["/batches", "/students"],
  teacher: ["/batches", "/students", "/assignments", "/exams", "/question-banks"],
  student1: ["/batches", "/students", "/assignments", "/exams"],
  parent1: ["/batches", "/students", "/assignments", "/exams"],
};

for (const [name, allowed] of Object.entries(ALLOWED)) {
  test(`${name} opens only the allowed pages`, async ({ page }) => {
    await signedIn(page, name);
    for (const path of PAGES) {
      await page.goto(path);
      const heading = page.getByRole("heading", { level: 1 });
      if (allowed.includes(path)) await expect(heading, path).not.toHaveText("Page not found");
      else await expect(heading, path).toHaveText("Page not found");
    }
  });
}
