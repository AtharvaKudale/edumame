import { expect, test, type Page } from "@playwright/test";

import { confirm, signedIn, submitDialog, unique } from "./helpers";

/** Makes a published exam with the given questions and opens its page. */
async function publishExam(teacher: Page, csv: string, isOnPaper: boolean) {
  const title = unique("Paper exam");
  const dialog = teacher.getByRole("dialog");
  await teacher.goto("/question-banks");
  await teacher.getByRole("button", { name: "Add bank" }).click();
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Name").fill(title);
  await dialog.getByRole("button", { name: "Create" }).click();
  await teacher.getByRole("link", { name: "Import questions" }).click();
  await teacher
    .getByLabel("Excel, Word, PDF, CSV or text file")
    .setInputFiles({ name: "q.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await teacher.getByRole("button", { name: /^Import \d+ questions$/ }).click();
  await expect(teacher.getByRole("heading", { name: title })).toBeVisible();

  await teacher.goto("/exams");
  await teacher.getByRole("button", { name: "Add exam" }).click();
  await dialog.getByLabel("Subject").selectOption({ label: "Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Opens at").fill("2026-01-01T09:00");
  await dialog.getByLabel("Closes at").fill("2099-01-01T09:00");
  if (isOnPaper) await dialog.getByLabel("Write this exam on paper").check();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/exams\/[0-9a-f-]{36}$/);
  await submitDialog(
    teacher,
    "Pick automatically",
    { "How many": String(csv.split("\n").length - 1), "Question bank": title },
    "Pick",
  );
  await submitDialog(teacher, "Add batch", { Batch: "Science 11 A" }, "Add");
  await confirm(teacher, "Publish");
  await expect(teacher.getByText("Open", { exact: true })).toBeVisible();
  return new URL(teacher.url()).pathname;
}

test("answer sheets are printed, read from a photo and saved", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const context = await browser.newContext({ deviceScaleFactor: 2 });
  const teacher = await context.newPage();
  await signedIn(teacher, "teacher");
  const rows = Array.from({ length: 12 }, (_, index) => `Sum ${index + 1}?,1,2,3,4,B`);
  const exam = await publishExam(
    teacher,
    ["Question,Option A,Option B,Option C,Option D,Answer", ...rows].join("\n"),
    true,
  );

  await teacher.getByRole("link", { name: "Print question paper" }).click();
  await expect(teacher.getByText(/^Sum \d+\?$/)).toHaveCount(12);
  await teacher.goto(`${exam}/sheets`);
  await teacher.getByRole("link", { name: /Print sheets for/ }).click();
  const sheet = teacher.getByRole("img", { name: /Answer sheet of Aarav Demo/ });
  // Fills B for eleven questions and leaves the last one empty.
  await sheet.evaluate((svg) => {
    const groups = [...svg.querySelectorAll("g")].filter(
      (group) => group.querySelectorAll(":scope > g > circle").length === 4,
    );
    for (const group of groups.slice(0, 11)) {
      group.querySelectorAll("circle")[1]!.setAttribute("fill", "#223");
    }
  });
  const photo = await sheet.screenshot();

  await teacher.goto(`${exam}/sheets`);
  await teacher.getByLabel("Photos or scanned PDF").setInputFiles([
    { name: "photo.png", mimeType: "image/png", buffer: photo },
    { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("no picture") },
  ]);
  await expect(teacher.getByText("Aarav Demo: 11 of 12 answered")).toBeVisible();
  await expect(teacher.getByText(/broken\.png: The file cannot be opened/)).toBeVisible();
  // The teacher fills in the empty one by hand.
  await teacher.getByRole("button", { name: "Aarav Demo, question 12, C" }).click();
  await teacher.getByRole("button", { name: "Save 1 sheet" }).click();
  const row = teacher.getByRole("row", { name: /Aarav Demo/ });
  await expect(row.getByText("12 of 12")).toBeVisible();
  await row.getByRole("link", { name: "Open" }).click();
  await expect(teacher.getByRole("heading", { name: /^Question \d+: 1 of 1$/ })).toHaveCount(11);
  await expect(teacher.getByRole("heading", { name: /^Question \d+: 0 of 1$/ })).toHaveCount(1);

  // The same sheet again is not saved by accident.
  await teacher.goto(`${exam}/sheets`);
  await teacher
    .getByLabel("Photos or scanned PDF")
    .setInputFiles({ name: "again.png", mimeType: "image/png", buffer: photo });
  await teacher.getByRole("button", { name: "Save 1 sheet" }).click();
  await expect(teacher.getByText("Read before.")).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(exam);
  await expect(student.getByRole("button", { name: "Start exam" })).toBeHidden();
  await student.goto(`${exam}/sheets`);
  await expect(student.getByRole("button", { name: /Save/ })).toBeHidden();
});

test("a handwritten answer is photographed and marked with the pen", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  const exam = await publishExam(teacher, "Question,Marks,Type\nProve it.,5,long", false);

  const student = await (await browser.newContext()).newPage();
  await student.setContent("<h1>My proof</h1><p>By induction.</p>");
  const photo = await student.pdf();
  await signedIn(student, "student1");
  await student.goto(exam);
  await confirm(student, "Start exam");
  await student
    .getByLabel("Or add a photo or PDF of your handwritten answer")
    .setInputFiles({ name: "proof.pdf", mimeType: "application/pdf", buffer: photo });
  await expect(student.getByText("File added")).toBeVisible();
  await expect(student.getByText("1 of 1 answered")).toBeVisible();
  await confirm(student, "Hand in");
  await expect(student.getByText("Handed in").last()).toBeVisible();

  await teacher.reload();
  await teacher.getByRole("link", { name: "Mark", exact: true }).click();
  await teacher.getByRole("link", { name: "Mark handwritten answer with the pen" }).click();
  const page = teacher.getByRole("img", { name: /^Marks on page 1/ });
  await expect(page).toBeVisible();
  const box = (await page.boundingBox())!;
  await teacher.mouse.move(box.x + 100, box.y + 100);
  await teacher.mouse.down();
  await teacher.mouse.move(box.x + 200, box.y + 140, { steps: 5 });
  await teacher.mouse.up();
  await teacher.getByRole("button", { name: "Tick" }).click();
  await teacher.mouse.click(box.x + 250, box.y + 100);
  await teacher.getByRole("button", { name: "Text" }).click();
  await teacher.getByLabel("Text to place").fill("Well done");
  await teacher.mouse.click(box.x + 300, box.y + 200);
  await expect(teacher.getByRole("img", { name: "Marks on page 1: 3" })).toBeVisible();
  await teacher.getByRole("button", { name: "Save marks" }).click();
  await expect(teacher.getByText("Marks on the paper saved")).toBeVisible();

  await teacher.reload();
  await expect(teacher.getByRole("img", { name: "Marks on page 1: 3" })).toBeVisible();
  await expect(teacher.getByText("Well done")).toBeVisible();
  await teacher.screenshot({ path: "test-results/pen.png" });
  // The student sees the marks once the results are out.
  await student.goto(new URL(teacher.url()).pathname);
  await expect(student.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
