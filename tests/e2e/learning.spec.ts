import { expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

test("learning content and an assignment go from teacher to student and back", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const moduleTitle = unique("Algebra");
  const assignmentTitle = unique("Worksheet");

  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/learning");
  await teacher.getByRole("button", { name: "Add module" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Course and subject").selectOption({ label: "Science 11: Mathematics" });
  await dialog.getByLabel("Title").fill(moduleTitle);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/learning\/[0-9a-f-]{36}$/);
  const moduleUrl = teacher.url();
  await submitDialog(teacher, "Add lesson", { Title: "Linear equations", Text: "Solve for x." });
  await submitDialog(teacher, "Publish to a batch", { Batch: "Science 11 A" }, "Publish");
  await teacher.getByRole("link", { name: /Linear equations/ }).click();
  await teacher.getByRole("button", { name: "Add file" }).click();
  await teacher.getByRole("dialog").getByLabel("Title").fill("Notes");
  await teacher
    .getByRole("dialog")
    .getByLabel("File")
    .setInputFiles({
      name: "notes.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 demo"),
    });
  await teacher.getByRole("button", { name: "Upload" }).click();
  await expect(teacher.getByRole("link", { name: "Notes" })).toBeVisible();
  await teacher.getByRole("button", { name: "Add file" }).click();
  await dialog.getByLabel("Title").fill("Recording");
  await dialog.getByLabel("File").setInputFiles("tests/e2e/fixtures/lesson.webm");
  await dialog.getByRole("button", { name: "Upload" }).click();
  await submitDialog(
    teacher,
    "Add link",
    { Title: "Explanation", Address: "https://youtu.be/dQw4w9WgXcQ" },
    "Add",
  );

  await teacher.goto("/assignments");
  await teacher.getByRole("button", { name: "Add assignment" }).click();
  await dialog.getByLabel("Batch and subject").selectOption({ label: "Science 11 A: Mathematics" });
  await dialog.getByLabel("Title").fill(assignmentTitle);
  await dialog.getByLabel("Due at").fill("2099-01-01T10:00");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/assignments\/[0-9a-f-]{36}$/);
  const assignmentUrl = teacher.url();
  await teacher.getByRole("button", { name: "Attach file" }).click();
  await dialog.getByLabel("File").setInputFiles({
    name: "questions.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 questions"),
  });
  await dialog.getByRole("button", { name: "Attach" }).click();
  await expect(teacher.getByRole("link", { name: "questions.pdf" })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await signedIn(student, "student1");
  // Stands in for the YouTube player: it answers with a time, and moves when asked to.
  await student.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<script>
        const tell = (currentTime) => parent.postMessage(
          JSON.stringify({ event: "infoDelivery", info: { currentTime, duration: 600 } }), "*");
        addEventListener("message", ({ data }) => {
          const message = JSON.parse(data);
          if (message.event === "listening") tell(42);
          if (message.func === "seekTo") tell(message.args[0]);
        });
      </script>`,
    }),
  );
  await student.goto(moduleUrl);
  await student.getByRole("link", { name: /Linear equations/ }).click();
  const href = await student.getByRole("link", { name: "Notes" }).getAttribute("href");
  const file = await student.request.get(href!);
  expect(await file.text()).toContain("%PDF-1.4 demo");
  // The uploaded video loads in the page, and a YouTube link becomes a player.
  const video = student.getByLabel("Recording");
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState))
    .toBeGreaterThan(0);
  await expect(student.locator('iframe[title="Explanation"]')).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1",
  );
  const lesson = student.getByRole("listitem").filter({ has: student.getByTitle("Explanation") });
  await lesson.getByText("My notes (0)").click();
  await lesson.getByLabel("Note").fill("Learn this formula");
  await lesson.getByRole("button", { name: "Save at 0:42" }).click();
  await expect(lesson.getByText("My notes (1)")).toBeVisible();
  await expect(lesson.getByText("Learn this formula")).toBeVisible();
  // The uploaded video keeps its place as well.
  await video.evaluate((element: HTMLVideoElement) => {
    element.currentTime = 4;
  });
  await expect
    .poll(async () => {
      await student.reload();
      return student.getByText(/^You stopped at/).allTextContents();
    })
    .toEqual(["You stopped at 0:04.", "You stopped at 0:42."]);
  await expect(student.locator('iframe[title="Explanation"]')).toHaveAttribute("src", /start=42/);
  await student.goto("/dashboard");
  await expect(student.getByRole("heading", { name: "Continue watching" })).toBeVisible();
  await student.getByRole("link", { name: /Linear equations: Explanation/ }).click();
  await student.getByRole("button", { name: "Mark as done" }).click();
  await expect(student.getByRole("button", { name: "Mark as not done" })).toBeVisible();

  await student.goto(assignmentUrl);
  const sheet = await student.getByRole("link", { name: "questions.pdf" }).getAttribute("href");
  expect(await (await student.request.get(sheet!)).text()).toContain("%PDF-1.4 questions");
  await expect(student.getByRole("button", { name: "Attach file" })).toBeHidden();
  await student.getByLabel("Answer").fill("x = 4");
  await student.locator('input[type="file"]').setInputFiles({
    name: "work.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 work"),
  });
  await student.getByRole("button", { name: "Hand in" }).click();
  await expect(student.getByRole("link", { name: "work.pdf" })).toBeVisible();

  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: /^Work: 1 of \d+ handed in$/ })).toBeVisible();
  const work = await teacher.getByRole("link", { name: "work.pdf" }).getAttribute("href");
  expect(await (await teacher.request.get(work!)).text()).toContain("%PDF-1.4 work");
  await teacher.getByRole("button", { name: "Mark", exact: true }).click();
  await teacher
    .getByRole("dialog")
    .getByLabel(/^Marks/)
    .fill("8.5");
  await teacher
    .getByRole("dialog")
    .getByLabel(/^Feedback/)
    .fill("Show the steps");
  await teacher.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(teacher.getByRole("dialog")).toBeHidden();
  await teacher.goto("/learning?tab=progress");
  const science = teacher.locator("option", { hasText: "Science 11 A" });
  await teacher.getByLabel("Batch").selectOption(await science.getAttribute("value"));
  await teacher.getByRole("button", { name: "Apply" }).click();
  await expect(teacher.getByRole("row", { name: /Aarav Demo/ })).toContainText(/[1-9]\d* of \d+/);

  await student.reload();
  await expect(student.getByRole("heading", { name: "Marks: 8.5 of 10" })).toBeVisible();

  // Another batch reaches neither page nor file.
  const other = await (await browser.newContext()).newPage();
  await signedIn(other, "teacher2");
  await other.goto(assignmentUrl);
  await expect(other.getByRole("heading", { name: assignmentTitle })).toBeHidden();
  expect((await other.request.get(work!)).status()).toBe(404);
  expect((await other.request.get(sheet!)).status()).toBe(404);
});
