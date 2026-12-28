import { expect, test } from "@playwright/test";

import { signIn, signedIn, submitDialog, unique } from "./helpers";

const MAILPIT = "http://127.0.0.1:28324";

test("an invited user chooses a password and gets only the given role", async ({
  browser,
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const email = `${unique("new").replace(" ", "")}@example.test`;
  await signedIn(page, "admin");
  await page.goto("/users");
  await page.getByRole("button", { name: "Invite user" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill("New Accountant");
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Accountant").check();
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: email })).toBeVisible();

  let link = "";
  await expect(async () => {
    const found = await (await request.get(`${MAILPIT}/api/v1/search?query=to:${email}`)).json();
    const mail = await (
      await request.get(`${MAILPIT}/api/v1/message/${found.messages[0].ID}`)
    ).json();
    link = /href="([^"]*auth\/confirm[^"]*)"/.exec(mail.HTML)![1]!.replaceAll("&amp;", "&");
  }).toPass();

  const guest = await (await browser.newContext()).newPage();
  const { pathname, search } = new URL(link);
  await guest.goto(pathname + search);
  await guest.getByRole("button", { name: "Continue" }).click();
  await expect(guest).toHaveURL(/\/set-password$/);
  await guest.getByLabel("New password").fill("short");
  await guest.getByLabel("Repeat the password").fill("short");
  await guest.getByRole("button", { name: "Save password" }).click();
  await expect(guest).toHaveURL(/\/set-password$/);
  await guest.getByLabel("New password").fill("Another-pass-77");
  await guest.getByLabel("Repeat the password").fill("Another-pass-77");
  await guest.getByRole("button", { name: "Save password" }).click();
  await expect(guest).toHaveURL(/\/dashboard$/);
  await guest.goto("/users");
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Page not found");

  // Disabling the account closes the open session at once.
  const row = page.getByRole("row", { name: email });
  await row.getByRole("button", { name: "Disable" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Disable" }).click();
  await expect(row.getByText("Disabled")).toBeVisible();
  await guest.goto("/dashboard");
  await expect(guest).toHaveURL(/\/no-access$/);
});

test("the academic setup can be edited", async ({ page, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const code = unique("S").replace(" ", "");
  await signedIn(page, "admin");
  await page.goto("/academics?tab=subjects");
  await submitDialog(page, "Add subject", { Code: code, Name: "Demo subject" });
  await expect(page.getByRole("cell", { name: code })).toBeVisible();
  await page.getByRole("button", { name: "Add subject" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Code").fill(code);
  await dialog.getByLabel("Name").fill("Same code again");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue("Same code again");
});

test("a reset request never reveals whether an account exists", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@example.test");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText("If this address has an account")).toBeVisible();
  await signIn(page, "teacher");
  await expect(page).toHaveURL(/\/dashboard$/);
});
