import { expect, test } from "@playwright/test";

import { confirm, fillForm, signedIn, submitDialog, unique } from "./helpers";

test("an enquiry becomes an enrolled student", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const name = unique("Nisha");
  const staff = await (await browser.newContext()).newPage();
  await signedIn(staff, "admissions");
  await staff.goto("/enquiries");
  await staff.getByRole("button", { name: "Add enquiry" }).click();
  await fillForm(staff, {
    "Prospective student": name,
    Phone: "9111111111",
    "Course of": "Science",
  });
  await staff.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(staff.getByRole("heading", { level: 1 })).toHaveText(name);

  await submitDialog(staff, "Add follow-up", { Notes: "Wants a campus visit" });
  await expect(staff.getByText("Wants a campus visit")).toBeVisible();

  await staff.getByRole("button", { name: "Create application" }).click();
  await fillForm(staff, { "Date of birth": "2011-05-06", "Guardian name": "Demo Guardian" });
  await staff.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(staff).toHaveURL(/\/applications\//);
  await staff.getByRole("button", { name: "Start review" }).click();
  await expect(staff.getByText("Under review").first()).toBeVisible();
  // Admission staff prepare the application. An administrator decides.
  await expect(staff.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto(staff.url());
  await confirm(admin, "Approve");
  await expect(admin.getByText("Approved").first()).toBeVisible();

  await staff.reload();
  await staff.getByRole("button", { name: "Admit student" }).click();
  await fillForm(staff, { Batch: "Science 11 A" });
  await staff.getByRole("dialog").getByRole("button", { name: "Admit" }).click();
  await expect(staff).toHaveURL(/\/students\//);
  await expect(staff.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(staff.getByRole("cell", { name: "Demo Guardian (primary)" })).toBeVisible();

  await staff.getByRole("button", { name: "Upload" }).click();
  await fillForm(staff, { Title: "Marksheet", Type: "Marksheet" });
  const dialog = staff.getByRole("dialog");
  await dialog
    .getByLabel("File")
    .setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await dialog.getByRole("button", { name: "Upload" }).click();
  await expect(dialog).toBeHidden();
  const link = staff.getByRole("link", { name: "Download" });
  const href = (await link.getAttribute("href")) ?? "";
  const file = await staff.request.get(href);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-disposition"]).toContain("attachment");

  // The same link is closed to a teacher and to a student.
  for (const other of ["teacher", "student1"]) {
    const page = await (await browser.newContext()).newPage();
    await signedIn(page, other);
    expect((await page.request.get(href)).status()).toBe(404);
  }
});

test("students and parents see only their own records", async ({ page }) => {
  await signedIn(page, "parent1");
  await page.goto("/students");
  await expect(page.getByRole("link", { name: "Aarav Demo" })).toBeVisible();
  await expect(page.getByText("Diya Demo")).toHaveCount(0);
});

test("an administrator of another institute sees nothing here", async ({ page }) => {
  await signedIn(page, "other-admin");
  await page.goto("/students");
  await expect(page.locator("#content").getByText("No students found")).toBeVisible();
  await page.goto("/audit-log");
  await expect(page.getByText("Demo Institute")).toHaveCount(0);
});
