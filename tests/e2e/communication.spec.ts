import { expect, test, type Page } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

test("an announcement reaches its audience while the page is open", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Sports day");
  const parent = await (await browser.newContext()).newPage();
  const subscribed = new Promise<void>((resolve) => {
    parent.on("websocket", (socket) =>
      socket.on("framereceived", ({ payload }) => {
        if (String(payload).includes("Subscribed to PostgreSQL")) resolve();
      }),
    );
  });
  await signedIn(parent, "parent2");
  await subscribed;

  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/announcements");
  await teacher.getByRole("button", { name: "New announcement" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Text").fill("Bring water.");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByText("Choose only batches that you teach")).toBeVisible();
  await dialog.getByLabel("Parent").check();
  await dialog.getByLabel("Science 11 A").check();
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(teacher.getByRole("heading", { name: title })).toBeVisible();

  const bell = parent.getByRole("button", { name: /Notifications, \d+ unread/ });
  await expect(bell).toBeVisible({ timeout: 15_000 });
  await bell.click();
  await parent.getByRole("link", { name: `${title} Bring` }).click();
  await expect(parent.getByText("Bring water.")).toBeVisible();
  await parent.goto("/notifications");
  await parent.getByRole("button", { name: "Mark all as read" }).click();
  await expect(parent.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student2");
  await student.goto("/announcements");
  await expect(student.getByRole("heading", { name: title })).toBeHidden();
});

test("a dashboard shows the records of its user", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await expect(admin.getByText("Active students")).toBeVisible();
  await countsNewEnquiry(admin);

  const parent = await (await browser.newContext()).newPage();
  await signedIn(parent, "parent1");
  await expect(parent.getByRole("heading", { name: "Aarav Demo" })).toBeVisible();
  await expect(parent.getByText("Active students")).toBeHidden();
  await expect(parent.getByText("Diya Demo")).toBeHidden();
});

/** An enquiry entered now is counted at once. */
async function countsNewEnquiry(page: Page) {
  const card = page.locator('[data-slot="card"]', { hasText: "Open enquiries" });
  const before = Number(await card.locator("p").nth(1).textContent());
  await page.goto("/enquiries");
  await submitDialog(page, "Add enquiry", {
    "Prospective student": unique("Prospect"),
    Phone: uniquePhone(),
  });
  await page.goto("/dashboard");
  await expect(card.locator("p").nth(1)).toHaveText(String(before + 1));
}

const uniquePhone = () => `9${String(Date.now()).slice(-9)}`;
