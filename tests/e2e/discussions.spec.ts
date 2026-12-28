import { type Browser, expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, name);
  return page;
};

test("a doubt stays between the student and the teacher", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Two roots");
  const student = await open(browser, "student1");
  await student.goto("/discussions");
  await student.getByRole("button", { name: "Ask or discuss" }).click();
  const dialog = student.getByRole("dialog");
  await dialog.getByLabel("Batch and subject").selectOption({ label: "Science 11 A: Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Text").fill("Why does it have two roots?");
  await dialog.getByLabel("Photo or PDF").setInputFiles({
    name: "page.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 doubt"),
  });
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(student.getByRole("heading", { name: title })).toBeVisible();
  const path = new URL(student.url()).pathname;

  const teacher = await open(browser, "teacher");
  await teacher.goto("/discussions");
  await teacher.getByRole("link", { name: title }).click();
  const file = (await teacher
    .getByRole("link", { name: "Download the file" })
    .getAttribute("href"))!;
  expect(await (await teacher.request.get(file)).text()).toContain("%PDF-1.4 doubt");
  await teacher.getByLabel("Text").fill("Because a square has two roots.");
  await teacher.getByRole("button", { name: "Send" }).click();
  await expect(teacher.getByText("Because a square has two roots.")).toBeVisible();

  const classmate = await open(browser, "student2");
  expect((await classmate.request.get(file)).status()).toBe(404);
  await classmate.goto(path);
  await expect(classmate.getByRole("heading", { level: 1 })).toHaveText("Page not found");

  await student.reload();
  await expect(student.getByText("Because a square has two roots.")).toBeVisible();
  await expect(student.getByRole("button", { name: "Hide" })).toHaveCount(0);
  await student.getByRole("button", { name: "Mark as solved" }).click();
  await expect(student.getByRole("button", { name: "Open again" })).toBeVisible();
});

test("a mentor writes a private and a shared note", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const student = await open(browser, "student1");
  await student.goto("/students");
  await student.getByRole("main").getByRole("table").getByRole("link").first().click();
  await student.waitForURL(/\/students\/[0-9a-f-]{36}$/);
  const path = new URL(student.url()).pathname;

  const admin = await open(browser, "admin");
  await admin.goto(path);
  await admin.getByRole("button", { name: /mentor$/ }).click();
  await admin.getByRole("dialog").getByLabel("Teacher").selectOption({ label: "Tara Teacher" });
  await admin.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText(/^Tara Teacher, since/)).toBeVisible();

  const [secret, shared] = [unique("Private"), unique("Shared")];
  const teacher = await open(browser, "teacher");
  await teacher.goto("/mentoring");
  await teacher.getByRole("main").getByRole("table").getByRole("link").first().click();
  await submitDialog(teacher, "Add note", { Note: secret });
  await expect(teacher.getByText(secret)).toBeVisible();
  await teacher.getByRole("button", { name: "Add note" }).click();
  await teacher.getByRole("dialog").getByLabel("Note").fill(shared);
  await teacher
    .getByRole("dialog")
    .getByLabel(/^Share with/)
    .check();
  await teacher.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(teacher.getByText(shared)).toBeVisible();

  await student.reload();
  await expect(student.getByText(shared)).toBeVisible();
  expect(await student.content()).not.toContain(secret);
});
