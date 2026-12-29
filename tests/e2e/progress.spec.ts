import { expect, test } from "@playwright/test";

import { confirm, fillForm, signedIn, submitDialog, unique } from "./helpers";

test("a student plans the week and the parent sees it", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const task = unique("Read chapter");
  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto("/planner");
  await submitDialog(
    student,
    "Add to plan",
    { "What to study": task, Subject: "Mathematics", Minutes: "45" },
    "Add",
  );
  const item = student.getByRole("listitem").filter({ hasText: task });
  await expect(item.getByText(/Mathematics.*, 45 minutes$/)).toBeVisible();
  await item.getByRole("button", { name: "Done", exact: true }).click();
  await expect(item.getByText(/45 minutes, done$/)).toBeVisible();

  const parent = await (await browser.newContext()).newPage();
  await signedIn(parent, "parent1");
  await parent.goto("/planner");
  await expect(parent.getByText(task)).toBeVisible();
  await expect(parent.getByRole("button", { name: "Add to plan" })).toBeHidden();
});

test("a teacher writes current affairs and a student reads them", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Space mission");
  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/current-affairs");
  await submitDialog(teacher, "Add news", {
    Title: title,
    Category: "Science",
    Text: "A new mission was launched.",
  });
  await expect(teacher.getByRole("heading", { name: title })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto("/current-affairs?category=science");
  await expect(student.getByRole("heading", { name: title })).toBeVisible();
  await expect(student.getByRole("button", { name: "Add news" })).toBeHidden();
  await student.goto("/current-affairs?category=sports");
  await expect(student.getByRole("heading", { name: title })).toBeHidden();
});

test("a parent asks the helpdesk and the office answers", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Receipt");
  const parent = await (await browser.newContext()).newPage();
  await signedIn(parent, "parent1");
  await parent.goto("/helpdesk");
  await parent.getByRole("button", { name: "Ask for help" }).click();
  await fillForm(parent, { About: "Fees", Title: title, Text: "Please send the receipt of June." });
  await parent.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  await expect(parent).toHaveURL(/\/helpdesk\/[0-9a-f-]{36}$/);
  const path = new URL(parent.url()).pathname;

  const office = await (await browser.newContext()).newPage();
  await signedIn(office, "reception");
  await office.goto("/helpdesk");
  await office.getByRole("link", { name: title }).click();
  await office.getByLabel("Text").fill("Ask accounts for it.");
  await office.getByLabel("Note for the office only").check();
  await office.getByRole("button", { name: "Send" }).click();
  await expect(office.getByText("Ask accounts for it.", { exact: true }).first()).toBeVisible();
  await expect(office.getByText("Office only", { exact: true })).toBeVisible();
  await office.getByLabel("Text").fill("Here is the receipt.");
  await office.getByRole("button", { name: "Send" }).click();
  await expect(office.getByText("In progress")).toBeVisible();
  await submitDialog(office, "Change ticket", { Status: "Solved", Priority: "Low" });

  await parent.reload();
  await expect(parent.getByText("Here is the receipt.")).toBeVisible();
  await expect(parent.getByText("Ask accounts for it.")).toBeHidden();
  await expect(parent.getByText("Solved")).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(path);
  await expect(student.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("published results show rank, percentile and topics", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const title = unique("Ranked");
  const teacher = await (await browser.newContext()).newPage();
  const dialog = teacher.getByRole("dialog");
  await signedIn(teacher, "teacher");
  await teacher.goto("/question-banks");
  await teacher.getByRole("button", { name: "Add bank" }).click();
  await fillForm(teacher, { Subject: "Mathematics", Name: title });
  await dialog.getByRole("button", { name: "Create" }).click();
  await teacher.getByRole("link", { name: "Import questions" }).click();
  const rows = [1, 2, 3].map((number) => `${title} ${number}?,Yes,No,B,Weak ${title}`);
  await teacher.getByLabel("Excel, Word, PDF, CSV or text file").setInputFiles({
    name: "q.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["Question,Option A,Option B,Answer,Topic", ...rows].join("\n")),
  });
  await teacher.getByRole("button", { name: "Import 3 questions" }).click();
  await expect(teacher.getByRole("heading", { name: title })).toBeVisible();

  await teacher.goto("/exams");
  await teacher.getByRole("button", { name: "Add exam" }).click();
  // The exam closes within the test, so its results can come out.
  const closes = new Date(Date.now() + 5.5 * 3_600_000 + 90_000).toISOString().slice(0, 16);
  await fillForm(teacher, {
    Subject: "Mathematics",
    Title: title,
    "Opens at": "2026-01-01T09:00",
    "Closes at": closes,
  });
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/exams\/[0-9a-f-]{36}$/);
  await submitDialog(
    teacher,
    "Pick automatically",
    { "How many": "3", "Question bank": title },
    "Pick",
  );
  await submitDialog(teacher, "Add batch", { Batch: "Science 11 A" }, "Add");
  await confirm(teacher, "Publish");
  await expect(teacher.getByText("Open", { exact: true })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  await student.goto(new URL(teacher.url()).pathname);
  await confirm(student, "Start exam");
  await expect(student.getByRole("radio", { name: "Yes" })).toHaveCount(3);
  for (const radio of await student.getByRole("radio", { name: "Yes" }).all()) await radio.check();
  await expect(student.getByText("Saved", { exact: true })).toHaveCount(3);
  await confirm(student, "Hand in");
  await expect(student.getByText("Handed in").last()).toBeVisible();

  test.setTimeout(180_000);
  await expect(async () => {
    await teacher.reload();
    await expect(teacher.getByRole("button", { name: "Publish results" })).toBeVisible({
      timeout: 2000,
    });
  }).toPass({ timeout: 100_000 });
  await confirm(teacher, "Publish results");
  await expect(teacher.getByRole("heading", { name: "Question analysis" })).toBeVisible();

  await student.goto("/results");
  const row = student.getByRole("row", { name: new RegExp(title) });
  await expect(row.getByText("1 of 1")).toBeVisible();
  await row.getByRole("link", { name: /Topics/ }).click();
  await expect(student.getByText(`Weak ${title}: 0%`)).toBeVisible();
  await student.goto("/leaderboard");
  await expect(student.getByRole("cell", { name: /\(you\)/ })).toBeVisible();
});
