import { expect, test } from "@playwright/test";

import { signedIn } from "./helpers";

test("reports open and download for those who may run them", async ({ page, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  await signedIn(page, "admin");
  await page.goto("/reports");
  for (const name of [
    "Enrollments",
    "Attendance",
    "Attendance history",
    "Collections",
    "Payments",
    "Dues",
    "Exams",
    "Student performance",
    "Admissions",
  ]) {
    const tabs = page.getByRole("navigation", { name: "Reports" });
    await tabs.getByRole("link", { name, exact: true }).click();
    await expect(tabs.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  }
  await page.goto("/reports?report=enrollments");
  await page.getByLabel("Course").selectOption({ label: "Science 11 (SCI-11)" });
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/course=/);
  const print = await page.getByRole("link", { name: "Print or save as PDF" }).getAttribute("href");
  await page.goto(print!);
  await expect(page.getByRole("heading", { name: "Enrollments report" })).toBeVisible();
  await expect(page.getByText("Course: Science 11 (SCI-11)")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Science 11" }).first()).toBeVisible();
  const file = await page.request.get("/reports-export?report=dues");
  expect(file.headers()["content-type"]).toContain("text/csv");
  expect(await file.text()).toContain("Invoice,Admission no.,Student");
});

for (const [name, report] of [
  ["student1", "attendance"],
  ["accountant", "attendance"],
  ["teacher", "dues"],
] as const) {
  test(`${name} cannot export ${report}`, async ({ page }) => {
    await signedIn(page, name);
    expect((await page.request.get(`/reports-export?report=${report}`)).status()).toBe(404);
    await page.goto(`/print/reports?report=${report}`);
    await expect(page.getByRole("table")).toBeHidden();
  });
}

test("the institute's name and logo appear in every portal", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto("/settings");
  await admin.getByLabel("Image").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await admin.getByRole("button", { name: "Upload logo" }).click();
  await expect(admin.getByRole("img", { name: "Current logo" })).toBeVisible();
  for (const name of ["student1", "accountant"]) {
    const page = await (await browser.newContext()).newPage();
    await signedIn(page, name);
    await expect(page.getByText("Demo Institute").first()).toBeVisible();
    const logo = page.locator('[data-slot="sidebar-header"] img');
    await expect
      .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
});
