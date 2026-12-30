import { readFile } from "node:fs/promises";

import { type Browser, expect, type Page, test } from "@playwright/test";

import { confirm, signedIn, submitDialog, unique } from "./helpers";

// The browser sends a moving test picture and a beep instead of a real camera and microphone.
test.use({
  permissions: ["camera", "microphone"],
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
});

const open = async (browser: Browser, name: string) => {
  const page = await (
    await browser.newContext({ permissions: ["camera", "microphone"] })
  ).newPage();
  await signedIn(page, name);
  return page;
};
/** A local time for the demo institute, some minutes from now. */
const inMinutes = (minutes: number) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(Date.now() + minutes * 60_000)
    .replace(" ", "T");

/** True once the picture moves, so an empty frame does not count. */
const plays = (page: Page, label: string | RegExp) =>
  expect
    .poll(
      () =>
        page
          .getByLabel(label)
          .first()
          .evaluate((node) => {
            const video = node as HTMLVideoElement;
            return video.videoWidth > 0 && video.currentTime > 0.5 && !video.paused;
          })
          .catch(() => false),
      { timeout: 20_000 },
    )
    .toBe(true);

const schedule = async (teacher: Page, topic: string, minutes: number) => {
  await teacher.goto("/live-classes");
  await teacher.getByRole("button", { name: "Schedule class" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Batch and subject").selectOption({ label: "Science 11 A: Mathematics" });
  await dialog.getByLabel("Topic").fill(topic);
  await dialog.getByLabel("Starts at").fill(inMinutes(minutes));
  await dialog.getByRole("button", { name: "Schedule" }).click();
  await expect(teacher.getByRole("heading", { name: topic })).toBeVisible();
  return new URL(teacher.url()).pathname;
};

test("only the batch enters a class, and only while it is open", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const topic = unique("Vectors");
  const teacher = await open(browser, "teacher");
  const path = await schedule(teacher, topic, 120);

  // Two hours early, the student sees the class but does not get in.
  const student = await open(browser, "student1");
  await expect(student.getByRole("link", { name: topic })).toBeVisible();
  expect((await student.request.post(`${path}/token`)).status()).toBe(403);
  await student.goto(`${path}/room`);
  await student.getByRole("button", { name: "Enter classroom" }).click();
  await expect(student.getByText(/You can join from 10 minutes before/)).toBeVisible();

  await submitDialog(teacher, "Edit", { "Starts at": inMinutes(-1) });
  const pass = await student.request.post(`${path}/token`);
  expect(pass.status()).toBe(200);
  const { token, isHost } = await pass.json();
  expect(isHost).toBe(false);
  // The pass of a student is for this room, and does not allow sound or pictures.
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  expect(claims.video).toMatchObject({
    room: path.split("/").pop(),
    canPublish: false,
    canUpdateOwnMetadata: false,
  });
  expect(claims.video.roomAdmin).toBeUndefined();

  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: "Joined: 1" })).toBeVisible();
  await submitDialog(teacher, "Add recording", { Address: "https://youtu.be/dQw4w9WgXcQ" });
  await student.goto(path);
  await expect(student.locator("iframe")).toHaveAttribute("src", /youtube-nocookie/);
  await expect(student.getByRole("button", { name: "Change", exact: true })).toHaveCount(0);

  for (const name of ["parent1", "accountant"]) {
    const other = await open(browser, name);
    expect((await other.request.post(`${path}/token`)).status(), name).toBe(404);
    await other.goto(`${path}/room`);
    await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
  }
});

test("polls, a quiz, questions and the log of a class", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  test.setTimeout(120_000);
  const teacher = await open(browser, "teacher");
  const path = await schedule(teacher, unique("Toolkit"), 1);
  await teacher.goto(`${path}/room`);
  await teacher.getByRole("button", { name: "Enter classroom" }).click();
  const student = await open(browser, "student1");
  await student.goto(`${path}/room`);
  await student.getByRole("button", { name: "Enter classroom" }).click();
  await expect(student.getByRole("button", { name: "Raise hand" })).toBeVisible();

  const start = async (question: string, options: string) => {
    const form = teacher.locator("details", { hasText: "New poll or quiz" });
    if ((await form.getAttribute("open")) === null) await form.locator("summary").click();
    await form.getByLabel("Question").fill(question);
    await form.getByLabel("Options").fill(options);
    await form.getByRole("button", { name: "Start" }).click();
  };
  await start("Is this clear?", "Yes\nNo");
  await student.getByRole("button", { name: "Yes" }).click();
  await expect(
    student.getByRole("button", { name: /Yes \(your answer\).*1 \(100%\)/ }),
  ).toBeVisible();
  await expect(teacher.getByText("1 answered")).toBeVisible();

  await start("Two plus two?", "3\n*4");
  await student.getByRole("button", { name: "4", exact: true }).click();
  await expect(student.getByText(/The right answer shows when the time is up/)).toBeVisible();
  await expect(student.getByText("(correct)")).toHaveCount(0);
  await teacher.getByRole("button", { name: "Close now" }).click();
  await expect(student.getByText(/You earned \d+ points/)).toBeVisible();
  await expect(teacher.getByRole("list", { name: "Leaderboard" })).toContainText("1. Aarav Demo");

  await student.getByRole("textbox", { name: "Your question" }).fill("Why is it four?");
  await student.getByRole("button", { name: "Ask", exact: true }).click();
  const questions = teacher.getByRole("list", { name: "Questions" });
  await expect(questions).toContainText("Why is it four?");
  await questions.getByRole("button", { name: "Answered", exact: true }).click();
  await expect(student.getByText("You, answered")).toBeVisible();

  // Someone who comes back still sees the chat.
  await student.getByRole("textbox", { name: "Message" }).fill("Thank you");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(teacher.getByText("Aarav Demo: Thank you")).toBeVisible();
  await student.reload();
  await student.getByRole("button", { name: "Enter classroom" }).click();
  await expect(student.getByText("You: Thank you")).toBeVisible();

  const second = await open(browser, "teacher");
  await second.goto(path);
  await expect(second.getByRole("heading", { name: "Joined: 1" })).toBeVisible();
  await expect(second.getByRole("row", { name: /Aarav Demo/ })).toBeVisible();
  const log = await second.request.get(`${path}/log`);
  expect(await log.text()).toContain("Aarav Demo");
  expect(await (await student.request.get(`${path}/log`)).text()).not.toContain("Minutes in front");
});

test("a teacher teaches inside EduMame and a student takes part", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  test.setTimeout(120_000);
  const teacher = await open(browser, "teacher");
  const path = await schedule(teacher, unique("Live"), 1);
  await teacher.getByRole("link", { name: "Start class" }).click();
  await teacher.getByRole("button", { name: "Enter classroom" }).click();
  await plays(teacher, "Tara Teacher");

  const student = await open(browser, "student1");
  await student.goto(path);
  await student.getByRole("link", { name: "Join class" }).click();
  await student.getByRole("button", { name: "Enter classroom" }).click();
  await plays(student, "Tara Teacher");
  // The sound arrives too.
  await expect
    .poll(() =>
      student
        .locator("audio")
        .evaluateAll((all) => all.some((node) => (node as HTMLAudioElement).currentTime > 0.5)),
    )
    .toBe(true);
  await expect(student.getByRole("button", { name: "Microphone" })).toHaveCount(0);
  await expect(student.getByRole("button", { name: "End class" })).toHaveCount(0);

  await student.getByRole("textbox", { name: "Message" }).fill("Good morning");
  await student.getByRole("button", { name: "Send" }).click();
  await expect(teacher.getByText("Aarav Demo: Good morning")).toBeVisible();

  await student.getByRole("button", { name: "Raise hand" }).click();
  await expect(teacher.getByLabel("Hand is up")).toBeVisible();
  await teacher
    .getByRole("list", { name: "Hands up" })
    .getByRole("button", { name: "Let speak" })
    .click();
  await expect(teacher.getByLabel("Hand is up")).toBeHidden();
  await student.getByRole("button", { name: "Camera" }).click();
  await student.getByRole("button", { name: "Microphone" }).click();
  await plays(teacher, "Aarav Demo");
  await teacher.getByRole("button", { name: "Stop speaking" }).click();
  await expect(student.getByRole("button", { name: "Raise hand" })).toBeVisible();
  await expect(teacher.getByLabel("Aarav Demo", { exact: true })).toHaveCount(0);

  await teacher.getByRole("button", { name: "Share screen" }).click();
  await plays(student, "Screen of Tara Teacher");

  await teacher.getByRole("button", { name: "Record", exact: true }).click();
  await expect(student.getByText("This class is being recorded.")).toBeVisible();
  await teacher.waitForTimeout(6000);
  const download = teacher.waitForEvent("download");
  await teacher.getByRole("button", { name: "Stop recording" }).click();
  const file = await (await download).path();
  const bytes = (await readFile(file)).toString("base64");
  // The file plays and holds a picture that is not one flat color.
  const video = await teacher.evaluate(async (data) => {
    const element = document.createElement("video");
    element.muted = true;
    const file = new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))]);
    element.src = URL.createObjectURL(file);
    await element.play();
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 36;
    const context = canvas.getContext("2d")!;
    context.drawImage(element, 0, 0, 64, 36);
    const colors = new Set(new Uint32Array(context.getImageData(0, 0, 64, 36).data.buffer));
    return { width: element.videoWidth, time: element.currentTime, colors: colors.size };
  }, bytes);
  expect(video.width).toBe(1280);
  expect(video.time).toBeGreaterThan(2);
  expect(video.colors).toBeGreaterThan(5);

  await confirm(teacher, "Remove");
  await expect(student.getByText("The teacher removed you from this class.")).toBeVisible();
  await student.getByRole("button", { name: "Join again" }).click();
  await expect(student.getByText("The teacher removed you from this class")).toBeVisible();
  expect((await student.request.post(`${path}/token`)).status()).toBe(403);

  const second = await open(browser, "teacher");
  await second.goto(path);
  await second.getByRole("button", { name: "Let in again" }).click();
  await expect(second.getByRole("button", { name: "Let in again" })).toHaveCount(0);
  await student.getByRole("button", { name: "Join again" }).click();
  await plays(student, "Tara Teacher");

  await confirm(teacher, "End class");
  await expect(student.getByText("The class is over.")).toBeVisible();
  await expect(teacher.getByText("The class is over.")).toBeVisible();
  expect((await student.request.post(`${path}/token`)).status()).toBe(403);
});
