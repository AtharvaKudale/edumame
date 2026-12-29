import { type Browser, expect, test } from "@playwright/test";

import { signedIn, submitDialog } from "./helpers";

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, name);
  return page;
};

// A payslip that is paid is final, so this passes once on fresh data.
test("payroll is prepared, approved, paid and read by the teacher", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const accountant = await open(browser, "accountant");
  await accountant.goto("/payroll?tab=terms");
  await accountant
    .getByRole("row", { name: /Tara Teacher/ })
    .getByRole("button")
    .click();
  const dialog = accountant.getByRole("dialog");
  await dialog.getByLabel("Monthly salary").fill("31000");
  await dialog.getByLabel("For each lecture").fill("250");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  await accountant.goto("/payroll");
  await accountant.getByRole("button", { name: /^Prepare/ }).click();
  const row = accountant.getByRole("row", { name: /Tara Teacher/ });
  await expect(row).toContainText("Draft");
  await expect(row.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await submitDialog(accountant, "Edit", {
    Lectures: "4",
    Additions: "500",
    "Provident fund": "1800",
    Note: "Festival bonus",
  });
  await expect(row).toContainText("1,800");

  const teacher = await open(browser, "teacher");
  await teacher.goto("/payslips");
  await expect(teacher.getByText("No payslips yet")).toBeVisible();

  const admin = await open(browser, "admin");
  await admin.goto("/payroll");
  const same = admin.getByRole("row", { name: /Tara Teacher/ });
  await same.getByRole("button", { name: "Approve" }).click();
  await expect(same).toContainText("Approved");

  await accountant.reload();
  await submitDialog(
    accountant,
    "Mark as paid",
    { Method: "Bank transfer", Reference: "UTR-1" },
    "Mark as paid",
  );
  await expect(row).toContainText("Paid");

  await teacher.reload();
  await teacher.getByRole("main").getByRole("table").getByRole("link").click();
  await expect(teacher.getByRole("heading", { name: "Payslip" })).toBeVisible();
  await expect(teacher.getByText("Tara Teacher")).toBeVisible();
  await expect(teacher.getByText("Lectures: 4 ×")).toBeVisible();
  await expect(teacher.getByText(/Paid on .*UTR-1/)).toBeVisible();

  const colleague = await open(browser, "teacher2");
  expect((await colleague.goto(teacher.url()))?.status()).toBe(404);
});
