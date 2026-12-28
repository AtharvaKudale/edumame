import { expect, test } from "@playwright/test";

import { signedIn } from "./helpers";

test("reports open and download for those who may run them", async ({ page, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  await signedIn(page, "admin");
  await page.goto("/reports");
  for (const name of ["Attendance", "Collections", "Dues", "Exams", "Admissions"]) {
    const tabs = page.getByRole("navigation", { name: "Reports" });
    await tabs.getByRole("link", { name }).click();
    await expect(tabs.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeHidden();
  }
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
  });
}
