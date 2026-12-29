import { expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

test("an applicant moves from application to hired, and only administrators see it", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, "admin");
  await page.goto("/recruitment");
  const job = unique("Physics teacher");
  await submitDialog(page, "New opening", { Job: job });
  await page.getByRole("link", { name: job }).click();
  await expect(page.getByRole("heading", { name: job })).toBeVisible();

  await page.getByRole("button", { name: "Add applicant" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Nisha Newcomer");
  await dialog.getByLabel("Phone").fill("9000000123");
  await dialog.getByLabel("Resume").setInputFiles({
    name: "cv.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 synthetic"),
  });
  await dialog.getByLabel("Stage").selectOption("interview");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Enter the time of the interview")).toBeVisible();
  await dialog.getByLabel("Interview").fill("2027-01-15T10:30");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("row", { name: /Nisha Newcomer/ });
  await expect(row).toContainText("Interview");
  const resume = (await row.getByRole("link", { name: "Download" }).getAttribute("href"))!;
  expect((await page.request.get(resume)).status()).toBe(200);
  await submitDialog(page, "Edit", { Stage: "Hired" });
  await expect(row.getByRole("link", { name: "Invite as staff" })).toBeVisible();
  // Saving without a new file keeps the resume.
  await expect(row.getByRole("link", { name: "Download" })).toBeVisible();

  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  expect((await teacher.request.get(resume)).status()).toBe(404);
});
