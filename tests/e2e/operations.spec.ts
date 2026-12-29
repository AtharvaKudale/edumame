import { expect, type Page, test } from "@playwright/test";

import { confirm, fillForm, signedIn, submitDialog, unique } from "./helpers";

const importFile = async (page: Page, rows: string[]) => {
  await page.goto("/reconciliation");
  await page.getByRole("button", { name: "Import statement" }).click();
  await fillForm(page, { "Bank account": "Demo bank" });
  await page
    .getByRole("dialog")
    .getByLabel("CSV file")
    .setInputFiles({
      name: "statement.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(["Date,Narration,Ref No,Debit,Credit", ...rows].join("\n")),
    });
  await page.getByRole("dialog").getByRole("button", { name: "Import" }).click();
};

test("branches and departments are used by batches, courses and staff", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const code = Date.now().toString(36).toUpperCase();
  const branch = `Branch ${code}`;
  const department = `Department ${code}`;
  await signedIn(page, "admin");
  await page.goto("/branches");
  await submitDialog(page, "Add branch", { Code: code, Name: branch, Phone: "9000000123" });
  await expect(page.getByRole("row", { name: branch })).toContainText("Active");
  await page.goto("/branches?tab=departments");
  await submitDialog(page, "Add department", {
    Code: code,
    Name: department,
    "Head of department": "Tara",
  });
  await expect(page.getByRole("row", { name: department })).toContainText("Tara Teacher");

  await page.goto("/batches?q=A");
  await page.getByRole("row", { name: "Science 11" }).getByRole("link").first().click();
  await submitDialog(page, "Edit batch", { Branch: branch });
  await expect(page.getByRole("definition").filter({ hasText: branch })).toBeVisible();

  await page.goto("/staff?q=Tara");
  await submitDialog(page, "Edit", { Department: department, Branch: branch });
  await page.goto("/staff");
  await page.getByLabel("Branch").selectOption({ label: branch });
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("row", { name: "Tara Teacher" })).toContainText(
    `${department}, ${branch}`,
  );
  await expect(page.getByRole("row", { name: "Tariq Teacher" })).toHaveCount(0);

  await page.goto("/reports?report=branches");
  await expect(page.getByRole("row", { name: branch })).toBeVisible();
});

test("deposits are matched with payments and cash is counted", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, "accountant");
  await page.goto("/fee-structures");
  await page.getByRole("button", { name: "New fee structure" }).click();
  await fillForm(page, { Name: unique("Bank test"), Course: "Commerce" });
  await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/fee-structures\/[0-9a-f-]{36}$/);
  await submitDialog(page, "Add item", { Name: "Tuition", Amount: "5000" }, "Add");
  await submitDialog(page, "Add installment", { "Due on": "2027-03-01" }, "Add");
  await confirm(page, "Activate");
  await submitDialog(page, "Issue invoices", { Batch: "Commerce 11 A" }, "Issue");
  await page.goto("/fees?q=Rohan");
  await page
    .getByRole("link", { name: /^INV\// })
    .first()
    .click();
  const today = await page.evaluate(() => new Intl.DateTimeFormat("sv-SE").format());
  const [year, month, day] = today.split("-");
  const date = `${day}/${month}/${year}`;
  const stamp = Date.now().toString().slice(-9);
  const pay = (amount: string, method: string, reference?: string) =>
    submitDialog(
      page,
      "Record payment",
      { Amount: amount, Method: method, ...(reference ? { "Reference number": reference } : {}) },
      "Record",
    );
  await pay("1000", "UPI", `UTR${stamp}`);
  await pay("600", "Card", `CARD${stamp}`);
  await pay("250", "Cash");

  await importFile(page, [
    `${date},UPI/UTR${stamp}/ROHAN,,,"1,000.00"`,
    `${date},Card settlement ${stamp},,,588.00`,
    `${date},Interest ${stamp},,,3.10`,
    `${date},Rent,,9000.00,`,
  ]);
  await expect(page.getByText("Deposits added: 3, matched: 1")).toBeVisible();
  await page.getByRole("link", { name: `Card settlement ${stamp}` }).click();
  await page.getByLabel(new RegExp(`CARD${stamp}`)).check();
  await page.getByRole("button", { name: "Match", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("Explain the difference");
  await page.getByLabel("Note").fill("Card charge 12");
  await page.getByRole("button", { name: "Match", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Matched payments" })).toBeVisible();
  await expect(page.getByRole("row", { name: `CARD${stamp}` })).toContainText("Rohan Demo");

  await page.goto(`/reconciliation?q=Interest ${stamp}`);
  await page.getByRole("link", { name: `Interest ${stamp}` }).click();
  await submitDialog(page, "Not a fee", { "What is it?": "Bank interest" });
  await expect(page.getByText("Bank interest")).toBeVisible();
  await confirm(page, "Undo");
  await expect(page.getByRole("heading", { name: "Match with payments" })).toBeVisible();

  await page.goto("/reconciliation?tab=payments");
  await expect(page.getByText(`UTR${stamp}`)).toHaveCount(0);
  await page.goto("/reconciliation?tab=cash");
  const row = page.getByRole("row").nth(1);
  await expect(row).toContainText("–");
  await row.getByRole("button", { name: /^Count/ }).click();
  await fillForm(page, { "Counted cash": "0", Note: "Box was empty" });
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Box was empty");

  await importFile(page, ["31/02/2026,Bad,,,5"]);
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Row 2");
});
