import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html.slice(0, 160)}`)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test("a student practises in a lesson and moves on to the next one", async ({ browser }) => {
  const moduleTitle = unique("Sets");
  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/learning");
  await submitDialogOpen(teacher, moduleTitle);
  const moduleUrl = teacher.url();
  await submitDialog(teacher, "Add lesson", { Title: "First steps", Text: "Read this." });
  await submitDialog(teacher, "Add lesson", { Title: "Second steps", Text: "Read on." });
  await submitDialog(teacher, "Add lesson", {
    Title: "Surprise",
    "Opens at": "2099-01-01T10:00",
  });
  await expect(teacher.getByRole("row", { name: /Surprise/ })).toContainText("Scheduled");
  await submitDialog(teacher, "Publish to a batch", { Batch: "Science 11 A" }, "Publish");
  await teacher.getByRole("link", { name: /First steps/ }).click();
  await submitDialog(
    teacher,
    "Add question",
    { Question: "What is 2 + 2?", Options: "3\n* 4\n5", Explanation: "Count on from two." },
    "Add",
  );
  await submitDialog(
    teacher,
    "Add question",
    { Question: "Which are even?", Options: "1\n* 2\n* 4" },
    "Add",
  );
  await expect(teacher.getByText("Which are even?")).toBeVisible();
  await expectAccessible(teacher);

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto("/learning");
  await expect(student.getByRole("link", { name: /^(Start|Continue) Mathematics/ })).toBeVisible();
  await expectAccessible(student);
  await student.goto(moduleUrl);
  await expect(student.getByRole("link", { name: /Second steps/ })).toBeVisible();
  await expect(student.getByText("Surprise")).toBeHidden();
  await student.getByRole("link", { name: /First steps/ }).click();
  await student.getByRole("radio", { name: "4" }).check();
  await student.getByRole("checkbox", { name: "2" }).check();
  await student.getByRole("button", { name: "Check my answers" }).click();
  await expect(student.getByText("You got 1 of 2 right.")).toBeVisible();
  await expect(student.getByText("Count on from two.")).toBeVisible();
  await expectAccessible(student);
  await student.getByRole("button", { name: "Try again" }).click();
  await student.getByRole("radio", { name: "4" }).check();
  await student.getByRole("checkbox", { name: "2" }).check();
  await student.getByRole("checkbox", { name: "4" }).check();
  await student.getByRole("button", { name: "Check my answers" }).click();
  await expect(student.getByText("You got 2 of 2 right.")).toBeVisible();
  await student.getByRole("button", { name: "Mark as done" }).click();
  await expect(student.getByRole("button", { name: "Mark as not done" })).toBeVisible();
  await student.getByRole("link", { name: "Next: Second steps" }).click();
  await expect(student.getByRole("heading", { name: "Second steps" })).toBeVisible();
  await expect(student.getByRole("link", { name: "Previous: First steps" })).toBeVisible();

  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: /^Students: 1 of \d+ done$/ })).toBeVisible();
  await expect(teacher.getByRole("row", { name: /Aarav Demo/ })).toContainText("100% (tries: 2)");
});

async function submitDialogOpen(page: Page, title: string) {
  await page.getByRole("button", { name: "Add module" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Course and subject").selectOption({ label: "Science 11: Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/learning\/[0-9a-f-]{36}$/);
}

test("a teacher returns work and the student corrects it", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Essay");
  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/assignments");
  await teacher.getByRole("button", { name: "Add assignment" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Batch and subject").selectOption({ label: "Science 11 A: Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Due at").fill("2099-01-01T10:00");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/assignments\/[0-9a-f-]{36}$/);

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(teacher.url());
  await student.getByLabel("Answer").fill("My first try");
  await student.getByRole("button", { name: "Hand in" }).click();
  await expect(student.getByText("My first try")).toBeVisible();

  await teacher.reload();
  await submitDialog(teacher, "Return", { "What to correct": "Add the last step" }, "Return work");
  await expect(teacher.getByRole("row", { name: /Aarav Demo/ })).toContainText("Returned");
  await expect(teacher.getByRole("button", { name: "Return", exact: true })).toBeHidden();

  await student.goto("/assignments");
  await expect(student.getByRole("row", { name: new RegExp(title) })).toContainText("Returned");
  await student.getByRole("link", { name: title }).click();
  await expect(student.getByText("Add the last step")).toBeVisible();
  await student.getByLabel("Answer").fill("My second try");
  await student.getByRole("button", { name: "Hand in" }).click();
  await expect(student.getByText("Version 2")).toBeVisible();
  await expect(student.getByText("Add the last step")).toBeHidden();
});
