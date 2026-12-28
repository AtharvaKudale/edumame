import { expect, test } from "@playwright/test";

import { confirm, fillForm, signedIn, submitDialog, unique } from "./helpers";

test("fees are billed, paid, discounted and voided", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const open = async (name: string) => {
    const page = await (await browser.newContext()).newPage();
    await signedIn(page, name);
    return page;
  };
  const accountant = await open("accountant");
  await accountant.goto("/fee-structures");
  await accountant.getByRole("button", { name: "New fee structure" }).click();
  await fillForm(accountant, { Name: unique("Annual fee"), Course: "Science" });
  await accountant.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(accountant).toHaveURL(/\/fee-structures\/[0-9a-f-]{36}$/);
  await submitDialog(accountant, "Add item", { Name: "Tuition", Amount: "10000.50" }, "Add");
  await submitDialog(accountant, "Add installment", { "Due on": "2026-06-01" }, "Add");
  await expect(accountant.getByRole("heading", { name: "Installments: ₹10,000.50" })).toBeVisible();
  await confirm(accountant, "Activate");
  await submitDialog(accountant, "Issue invoices", { Batch: "Science 11 A" }, "Issue");

  await accountant.goto("/fees?q=Aarav&state=overdue");
  await accountant
    .getByRole("link", { name: /^INV\// })
    .first()
    .click();
  await submitDialog(
    accountant,
    "Record payment",
    { Amount: "4000", Method: "UPI", "Reference number": unique("UTR") },
    "Record",
  );
  await expect(accountant.getByText("₹6,000.50").first()).toBeVisible();
  await submitDialog(
    accountant,
    "Request adjustment",
    { Type: "Discount", Amount: "1000.50", Reason: "Sibling discount" },
    "Send request",
  );
  const invoiceUrl = accountant.url();

  const admin = await open("admin");
  await admin.goto("/fees?tab=requests");
  await confirm(admin, "Approve");
  await expect(admin.getByText("Nothing is waiting")).toBeVisible();

  const parent = await open("parent1");
  await parent.goto("/fees");
  await parent
    .getByRole("link", { name: /^INV\// })
    .first()
    .click();
  await expect(parent.getByText("₹5,000.00").first()).toBeVisible();
  await expect(parent.getByRole("button", { name: "Record payment" })).toHaveCount(0);
  await parent.getByRole("link", { name: /^RCP\// }).click();
  await expect(parent.getByRole("heading", { name: "Receipt" })).toBeVisible();
  await expect(parent.getByText("₹4,000.00")).toBeVisible();
  const receiptUrl = parent.url();

  const stranger = await open("parent2");
  await stranger.goto(invoiceUrl);
  await expect(stranger.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  expect((await stranger.goto(receiptUrl))?.status()).toBe(404);

  await admin.goto(invoiceUrl);
  await submitDialog(admin, "Void", { Reason: "Payment bounced" }, "Void payment");
  await expect(admin.getByText("₹9,000.00").first()).toBeVisible();
  await parent.goto(receiptUrl);
  await expect(parent.getByText("VOID: Payment bounced")).toBeVisible();
});
