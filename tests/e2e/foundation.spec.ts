import { expect, test } from "@playwright/test";

test("home page loads without console or CSP errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).toContain("'strict-dynamic'");
  await expect(page.getByRole("heading", { name: "EduMame" })).toBeVisible();
  await page.goto("/preview/administrator");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Administrator portal");
  expect(errors).toEqual([]);
});

test("a protected route sends a visitor to sign in", async ({ page }) => {
  await page.goto("/dashboard?tab=1");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%3Ftab%3D1$/);
});

test("an API route is closed to a visitor", async ({ request }) => {
  const response = await request.get("/api/reports", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
});

test("an unknown preview role is not found", async ({ page }) => {
  const response = await page.goto("/preview/superuser");
  expect(response?.status()).toBe(404);
});

test("each role sees its own navigation", async ({ page, isMobile }) => {
  const openMenu = async () => {
    if (isMobile) await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
  };
  await page.goto("/preview/accountant");
  await openMenu();
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByText("Fee structures")).toBeVisible();
  await expect(menu.getByText("Audit log")).toHaveCount(0);
});

test("the page does not scroll sideways", async ({ page }) => {
  await page.goto("/preview/administrator");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("theme, confirmation dialog and toast work", async ({ page }) => {
  await page.goto("/preview/administrator");
  await page.getByRole("button", { name: /account menu/ }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Open a confirmation" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Confirmed")).toBeVisible();
});
