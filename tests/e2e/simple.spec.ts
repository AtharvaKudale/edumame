import { expect, test } from "@playwright/test";

import { signedIn } from "./helpers";

test("the search opens pages and students with the keyboard", async ({ page, isMobile }) => {
  test.skip(isMobile, "A phone has no keyboard shortcut");
  await signedIn(page, "admin");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search pages, people and records" });
  await box.fill("aarav");
  await expect(page.getByRole("option", { name: /Aarav Demo/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/students\/.+/);
  await page.keyboard.press("Control+k");
  await box.fill("audit");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/audit-log$/);
});

test("a student finds no records in the search", async ({ page }) => {
  await signedIn(page, "student1");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("combobox").fill("Diya");
  await expect(page.getByText("Nothing found. Try another word.")).toBeVisible();
});

test("help shows the steps of the role", async ({ page }) => {
  await signedIn(page, "teacher");
  await page.getByRole("button", { name: "Help" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Write the questions" }).click();
  await expect(page).toHaveURL(/\/question-banks$/);
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("the quick view shows a student without leaving the list", async ({ page }) => {
  await signedIn(page, "admin");
  await page.goto("/students");
  await page.getByRole("button", { name: "Quick view of Aarav Demo" }).click();
  await expect(page.getByRole("dialog").getByText("Parent of Aarav")).toBeVisible();
  await expect(page).toHaveURL(/\/students$/);
});

test("a phone has the daily pages and the menu at the bottom", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Only phones show the bar");
  await signedIn(page, "parent1");
  const bar = page.getByRole("navigation", { name: "Quick" });
  await bar.getByRole("link", { name: "Fees" }).click();
  await expect(page).toHaveURL(/\/fees$/);
  await bar.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});
