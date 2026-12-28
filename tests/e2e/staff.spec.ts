import { type Browser, expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, name);
  return page;
};

test("staff apply for leave, and the administrator marks the day", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const teacher = await open(browser, "teacher");
  await teacher.goto("/staff-leave");
  const reason = unique("Family event");
  await submitDialog(teacher, "Apply for leave", { Type: "Casual", Reason: reason }, "Send");
  const own = teacher.getByRole("row", { name: reason });
  await expect(own).toContainText("Pending");
  await expect(teacher.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const colleague = await open(browser, "teacher2");
  await colleague.goto("/staff-leave");
  await expect(colleague.getByRole("heading", { name: "Staff leave" })).toBeVisible();
  await expect(colleague.getByText(reason)).toHaveCount(0);

  const admin = await open(browser, "admin");
  await admin.goto("/staff-leave");
  const row = admin.getByRole("row", { name: reason });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toContainText("Approved");

  await admin.goto("/staff-attendance");
  const person = admin.getByRole("group", { name: /on approved casual leave/ });
  await expect(person.getByLabel("Leave", { exact: true })).toBeChecked();
  await admin.getByRole("button", { name: "Mark the rest present" }).click();
  await expect(person.getByLabel("Leave", { exact: true })).toBeChecked();
  await admin.getByRole("button", { name: "Save attendance" }).click();
  await expect(admin.getByText("Attendance saved").first()).toBeVisible();
  await admin.getByRole("link", { name: "Month" }).click();
  await expect(admin.getByRole("columnheader", { name: "On leave" })).toBeVisible();

  await teacher.reload();
  await expect(own).toContainText("Approved");
  await expect(teacher.getByText("On leave").locator("..")).toContainText("1");
});
