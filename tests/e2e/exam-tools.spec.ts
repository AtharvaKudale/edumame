import { expect, test } from "@playwright/test";

import { confirm, signedIn, submitDialog, unique } from "./helpers";

// A one pixel PNG.
const PICTURE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("questions are imported and picked for an exam with timed sections", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  // The first section really runs for its minute.
  test.setTimeout(180_000);
  const topic = unique("Topic");
  const title = unique("Mock test");
  const teacher = await (await browser.newContext()).newPage();

  await teacher.setContent(`<ol style="list-style:none">
    <li>1. ${title} five plus five?<br>A) 9<br>B) 10<br>C) 11<br>Answer: B<br>Marks: 2<br>Topic: ${topic}<br>Difficulty: hard</li>
    <li>2. No answer here?<br>A) 1<br>B) 2</li></ol>`);
  const pdf = await teacher.pdf();

  await signedIn(teacher, "teacher");
  await teacher.goto("/question-banks");
  await teacher.getByRole("button", { name: "Add bank" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Name").fill(unique("Import"));
  await dialog.getByRole("button", { name: "Create" }).click();

  // A PDF with one good and one bad question.
  await teacher.getByRole("link", { name: "Import questions" }).click();
  const input = teacher.getByLabel("Excel, Word, PDF, CSV or text file");
  await input.setInputFiles({ name: "paper.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(teacher.getByText("1 of 2 questions are ready.")).toBeVisible();
  await expect(teacher.getByText("Left out: The correct answer is missing")).toBeVisible();
  await teacher.getByRole("button", { name: "Import 1 questions" }).click();
  await expect(teacher.getByRole("cell", { name: "Hard" })).toBeVisible();

  // A sheet, and a picture for its question.
  await teacher.getByRole("link", { name: "Import questions" }).click();
  await input.setInputFiles({
    name: "sheet.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      `Question,Option A,Option B,Answer,Topic,Difficulty\n${title} picture?,Red,Blue,A,${topic},easy`,
    ),
  });
  await teacher.getByRole("button", { name: "Import 1 questions" }).click();
  const row = teacher.getByRole("row", { name: /picture\?/ });
  await row.getByRole("button", { name: "Edit" }).click();
  await dialog
    .getByLabel("Picture")
    .setInputFiles({ name: "p.png", mimeType: "image/png", buffer: PICTURE });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await row.getByText("Picture", { exact: true }).click();
  const shown = (image: ReturnType<typeof row.getByRole>) =>
    expect
      .poll(() => image.evaluate((node) => (node as unknown as HTMLImageElement).naturalWidth))
      .toBe(1);
  await shown(row.getByRole("img"));

  await teacher.goto("/exams");
  await teacher.getByRole("button", { name: "Add exam" }).click();
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Opens at").fill("2026-01-01T09:00");
  await dialog.getByLabel("Closes at").fill("2099-01-01T09:00");
  await dialog.getByLabel("Duration in minutes").fill("6");
  await dialog.getByLabel("Give each student the options in a different order").check();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/exams\/[0-9a-f-]{36}$/);
  await submitDialog(teacher, "Add section", { Title: "Arithmetic", Minutes: "1" }, "Add");
  await submitDialog(teacher, "Add section", { Title: "Colours", Minutes: "5" }, "Add");
  const pick = (difficulty: string, section: string) =>
    submitDialog(
      teacher,
      "Pick automatically",
      { "How many": "1", Difficulty: difficulty, Topic: topic, Section: section },
      "Pick",
    );
  await pick("Hard", "Arithmetic");
  await pick("Easy", "Colours");
  await expect(teacher.getByRole("heading", { name: "Questions: 2, 3 marks" })).toBeVisible();
  await submitDialog(teacher, "Add batch", { Batch: "Science 11 A" }, "Add");
  await confirm(teacher, "Publish");
  await expect(teacher.getByText("Open", { exact: true })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(new URL(teacher.url()).pathname);
  await confirm(student, "Start exam");
  await expect(student.getByRole("heading", { name: "Section 1 of 2: Arithmetic" })).toBeVisible();
  await student.getByRole("radio", { name: "10" }).check();
  await expect(student.getByText("Saved", { exact: true })).toBeVisible();
  await expect(student.getByText(/picture\?/)).toBeHidden();
  await expect(student.getByRole("button", { name: "Hand in" })).toBeHidden();

  // The next section opens by itself.
  await expect(student.getByRole("heading", { name: "Section 2 of 2: Colours" })).toBeVisible({
    timeout: 75_000,
  });
  await expect(student.getByText(/five plus five/)).toBeHidden();
  await shown(student.getByRole("img", { name: "Picture for question 1" }));
  await student.getByRole("radio", { name: "Red" }).check();
  await expect(student.getByText("Saved", { exact: true })).toBeVisible();
  await confirm(student, "Hand in");
  await expect(student.getByText("Handed in").last()).toBeVisible();

  await teacher.reload();
  await expect(teacher.getByRole("cell", { name: "3", exact: true }).last()).toBeVisible();
});
