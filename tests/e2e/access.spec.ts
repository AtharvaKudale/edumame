import { expect, test } from "@playwright/test";

import { account, PASSWORD, signIn, signedIn } from "./helpers";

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

test("a user sees their own profile and changes the password", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const page = await (await browser.newContext()).newPage();
  const other = await (await browser.newContext()).newPage();
  await signedIn(page, "student2");
  await signedIn(other, "student2");
  await page.getByRole("button", { name: /account menu/i }).click();
  await page.getByRole("menuitem", { name: "My profile" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My profile" })).toBeVisible();
  await expect(page.getByText(account("student2")).first()).toBeVisible();
  await expect(page.getByText("Student record")).toBeVisible();
  await expect(page.getByText("Contact details")).toBeHidden();

  const change = async (current: string, next: string) => {
    await page.getByLabel("Current password").fill(current);
    await page.getByLabel("New password").fill(next);
    await page.getByLabel("Repeat the password").fill(next);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  const NEXT = "Other-pass-2026";
  await change("wrong-password-1", NEXT);
  await expect(page.getByText("The current password is wrong.")).toBeVisible();
  await change(PASSWORD, NEXT);
  await expect(page.getByText(/^Password changed/).first()).toBeVisible();
  try {
    await other.goto("/students");
    const fresh = await (await browser.newContext()).newPage();
    await signIn(fresh, "student2");
    await expect(fresh.getByText("The email address or password is wrong.")).toBeVisible();
    await signIn(fresh, "student2", NEXT);
    await expect(fresh).toHaveURL(/\/dashboard$/);
  } finally {
    await page.reload();
    await change(NEXT, PASSWORD);
    await expect(page.getByText(/^Password changed/).first()).toBeVisible();
  }
});

test("an administrator sets the reminder days and searches staff and exams", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  await signedIn(page, "admin");
  await page.goto("/settings");
  const before = page.getByLabel("Days before the due date");
  const save = page.getByRole("button", { name: "Save reminder days" });
  await before.fill("99");
  await save.click();
  await expect(page.getByText("Enter whole numbers from 0 to 60, such as 7, 3")).toBeVisible();
  await before.fill("7, 3");
  await save.click();
  await expect(page.getByText("Reminder days saved").first()).toBeVisible();
  await page.reload();
  await expect(before).toHaveValue("7, 3");
  await before.fill("3");
  await save.click();
  await expect(page.getByText("Reminder days saved").first()).toBeVisible();

  await page.goto("/staff?q=teacher%40");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page.goto("/exams?q=nothing-has-this-title");
  await expect(page.getByText("No exams")).toBeVisible();
});

// Which pages each role may open. Every other page answers "Page not found".
const PAGES = [
  "/leaderboard",
  "/planner",
  "/current-affairs",
  "/helpdesk",
  "/profile",
  "/users",
  "/staff",
  "/staff-attendance",
  "/staff-leave",
  "/payroll",
  "/recruitment",
  "/live-classes",
  "/discussions",
  "/mentoring",
  "/payslips",
  "/settings",
  "/audit-log",
  "/branches",
  "/reconciliation",
  "/id-cards",
  "/certificates",
  "/certificates/new",
  "/leave",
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
  // Only a student and the parents have a study plan.
  admin: PAGES.filter((path) => path !== "/planner"),
  admissions: [
    "/helpdesk",
    "/profile",
    "/staff-leave",
    "/payslips",
    "/id-cards",
    "/certificates",
    "/certificates/new",
    "/batches",
    "/enquiries",
    "/applications",
    "/students",
  ],
  manager: [
    "/helpdesk",
    "/live-classes",
    "/profile",
    "/staff",
    "/staff-leave",
    "/payslips",
    "/leave",
    "/batches",
    "/students",
  ],
  reception: [
    "/helpdesk",
    "/profile",
    "/staff-leave",
    "/payslips",
    "/batches",
    "/enquiries",
    "/applications",
    "/students",
  ],
  librarian: ["/helpdesk", "/profile", "/staff-leave", "/payslips", "/batches", "/students"],
  accountant: [
    "/helpdesk",
    "/profile",
    "/staff-leave",
    "/payslips",
    "/payroll",
    "/reconciliation",
    "/batches",
    "/students",
  ],
  teacher: [
    "/leaderboard",
    "/current-affairs",
    "/helpdesk",
    "/discussions",
    "/mentoring",
    "/live-classes",
    "/profile",
    "/staff-leave",
    "/payslips",
    "/leave",
    "/batches",
    "/students",
    "/assignments",
    "/exams",
    "/question-banks",
  ],
  student1: [
    "/leaderboard",
    "/planner",
    "/current-affairs",
    "/helpdesk",
    "/discussions",
    "/mentoring",
    "/live-classes",
    "/profile",
    "/id-cards",
    "/certificates",
    "/leave",
    "/batches",
    "/students",
    "/assignments",
    "/exams",
  ],
  parent1: [
    "/leaderboard",
    "/planner",
    "/current-affairs",
    "/helpdesk",
    "/mentoring",
    "/live-classes",
    "/profile",
    "/id-cards",
    "/certificates",
    "/leave",
    "/batches",
    "/students",
    "/assignments",
    "/exams",
  ],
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

test("an address with a wrong page or date still opens", async ({ page, isMobile }) => {
  test.skip(isMobile, "One screen size is enough");
  await signedIn(page, "admin");
  for (const path of ["/students", "/fees", "/enquiries", "/audit-log", "/reports", "/exams"]) {
    await page.goto(`${path}?page=99`);
    await expect(page.getByText("Nothing on this page"), path).toBeVisible();
    await expect(page.getByText("Something went wrong"), path).toBeHidden();
  }
  await page.goto("/attendance?date=2026-02-31");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Attendance");
  const choice = page.getByRole("combobox", { name: "Batch and subject" });
  await choice.locator("xpath=ancestor::form").getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/\/attendance\?date=/);
});
