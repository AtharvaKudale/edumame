import { expect, type Page } from "@playwright/test";

/** The synthetic accounts and password from supabase/seed.sql. */
export const PASSWORD = "Demo-pass-2026";
export const account = (name: string) => `${name}@example.test`;

export async function signIn(page: Page, name: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(name.includes("@") ? name : account(name));
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signedIn(page: Page, name: string) {
  await signIn(page, name);
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** Opens a form dialog, fills it by label and submits it. */
export async function submitDialog(
  page: Page,
  trigger: string,
  values: Record<string, string>,
  submit = "Save",
) {
  await page.getByRole("button", { name: trigger, exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await fillForm(page, values);
  await dialog.getByRole("button", { name: submit, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function fillForm(page: Page, values: Record<string, string>) {
  const dialog = page.getByRole("dialog");
  for (const [label, value] of Object.entries(values)) {
    const field = dialog.getByLabel(label).first();
    const tag = await field.evaluate((element) => element.tagName);
    if (tag === "SELECT") {
      const option = field.locator("option", { hasText: new RegExp(value, "i") }).first();
      await field.selectOption((await option.getAttribute("value")) ?? "");
    } else {
      await field.fill(value);
    }
  }
}

export async function confirm(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: label, exact: true }).click();
}

export const unique = (text: string) => `${text} ${Date.now().toString(36)}`;
