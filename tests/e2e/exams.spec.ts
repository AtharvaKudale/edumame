import { expect, test } from "@playwright/test";

import { confirm, signedIn, submitDialog, unique } from "./helpers";

test("an exam is set, taken with autosave and handed in", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const bank = unique("Bank");
  const title = unique("Unit test");
  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/question-banks");
  await teacher.getByRole("button", { name: "Add bank" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Name").fill(bank);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher.getByRole("heading", { name: bank })).toBeVisible();
  await submitDialog(teacher, "Add choice question", {
    Question: `${title} sum`,
    Options: "3\n* 4\n5",
  });
  await submitDialog(teacher, "Add written question", { Question: `${title} proof` });

  await teacher.goto("/exams");
  await teacher.getByRole("button", { name: "Add exam" }).click();
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Opens at").fill("2026-01-01T09:00");
  await dialog.getByLabel("Closes at").fill("2099-01-01T09:00");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/exams\/[0-9a-f-]{36}$/);
  await teacher.getByRole("button", { name: "Add questions" }).click();
  await dialog.getByLabel(`${title} sum`).check();
  await dialog.getByLabel(`${title} proof`).check();
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(teacher.getByRole("heading", { name: "Questions: 2, 2 marks" })).toBeVisible();
  await submitDialog(teacher, "Add batch", { Batch: "Science 11 A" }, "Add");
  await confirm(teacher, "Publish");
  await expect(teacher.getByText("Open", { exact: true })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(new URL(teacher.url()).pathname);
  await confirm(student, "Start exam");
  await expect(student.getByRole("timer")).toContainText(/00:59|01:00/);
  expect(await student.content()).not.toMatch(/is_correct|correct_option|model_answer/);
  await student.getByRole("radio", { name: "4" }).check();
  await expect(student.getByText("Saved", { exact: true })).toHaveCount(1);
  await student.getByRole("textbox").fill("By induction");
  await expect(student.getByText("Saved", { exact: true })).toHaveCount(2);

  // The answers survive a reload.
  await student.reload();
  await expect(student.getByRole("radio", { name: "4" })).toBeChecked();
  await expect(student.getByRole("textbox")).toHaveValue("By induction");
  // An exam shows no way to other pages, and a mark stays after a reload.
  await expect(student.getByRole("navigation", { name: "Main" })).toBeHidden();
  await student.getByRole("button", { name: "Check again later" }).first().click();
  await student.reload();
  await expect(
    student.getByRole("link", { name: "Question 1, answered, to check again" }),
  ).toBeVisible();
  await confirm(student, "Hand in");
  await expect(student.getByText("Handed in").last()).toBeVisible();
  await expect(student.getByRole("button", { name: "Start exam" })).toBeHidden();

  await teacher.reload();
  await expect(teacher.getByText("Needs marking")).toBeVisible();
});

test("marking and publishing shows the result to the family", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const parent = await (await browser.newContext()).newPage();
  await signedIn(parent, "parent1");
  await parent.goto("/results");
  await expect(parent.getByText("No published results")).toBeVisible();

  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/exams");
  await teacher.getByRole("link", { name: "Demo quiz" }).click();
  await teacher.getByRole("link", { name: "Mark", exact: true }).click();
  await teacher.getByLabel("Marks", { exact: true }).fill("2.5");
  await teacher.getByRole("button", { name: "Save marks" }).last().click();
  await expect(teacher.getByRole("heading", { name: "Question 2: 2.5 of 3" })).toBeVisible();
  await teacher.getByRole("link", { name: "Back to the exam" }).click();
  await confirm(teacher, "Publish results");
  await expect(teacher.getByText("Average 4.5 of 5 (90%). 1 of 1 passed.")).toBeVisible();

  await parent.reload();
  await expect(parent.getByRole("cell", { name: "4.5 of 5 (90%)" })).toBeVisible();
  await parent.getByRole("link", { name: "Aarav Demo", exact: true }).click();
  await expect(parent.getByRole("heading", { name: "Result sheet" })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto("/exams");
  await student.getByRole("link", { name: "Demo quiz" }).click();
  await student.getByRole("link", { name: "See marked paper" }).click();
  await expect(student.getByText(/Model answer: A whole number/)).toBeVisible();
});
