import { type Browser, expect, type Page, test } from "@playwright/test";

import { confirm, signedIn, submitDialog, unique } from "./helpers";

// A stand-in for the video host runs beside the website. See fake-video-host.mjs.
test.skip(({ isMobile }) => isMobile, "One viewport is enough for the workflow");

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, name);
  return page;
};
const player = (page: Page, title: string) => page.locator(`video[aria-label="${title}"]`);
const timeOf = (page: Page, title: string) =>
  player(page, title).evaluate((node) => (node as HTMLVideoElement).currentTime);

test("a teacher uploads a lesson video, and only the batch can watch it", async ({ browser }) => {
  const teacher = await open(browser, "teacher");
  await teacher.goto("/learning");
  await teacher.getByRole("button", { name: "Add module" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Course and subject").selectOption({ label: "Science 11: Mathematics" });
  await dialog.getByLabel("Title").fill(unique("Videos"));
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(teacher).toHaveURL(/\/learning\/[0-9a-f-]{36}$/);
  await submitDialog(teacher, "Add lesson", { Title: "Limits" });
  await submitDialog(teacher, "Publish to a batch", { Batch: "Science 11 A" }, "Publish");
  await teacher.getByRole("link", { name: /Limits/ }).click();
  await expect(teacher).toHaveURL(/\/learning\/lessons\//);
  const lesson = teacher.url();

  await teacher.getByRole("button", { name: "Add video" }).click();
  await dialog.getByLabel("Title").fill("Limits explained");
  await dialog.getByLabel("Video file").setInputFiles("tests/e2e/fixtures/lesson.webm");
  await dialog.getByRole("button", { name: "Upload" }).click();
  await expect(player(teacher, "Limits explained")).toBeVisible();
  await submitDialog(teacher, "Trim", { "Starts at": "0:03", "Ends at": "0:06" });

  const student = await open(browser, "student1");
  const signed = student.waitForResponse((response) => response.url().includes("/api/videos/"));
  await student.goto(lesson);
  const info = await signed;
  await expect.poll(() => timeOf(student, "Limits explained")).toBeGreaterThanOrEqual(3);
  await expect(student.locator("[data-watermark]")).toHaveText(/student1@example\.test/);
  const quality = student.getByLabel("Quality");
  await expect(quality.locator("option")).toHaveText(["Auto", "360p", "720p"]);
  await quality.selectOption("720p");
  await player(student, "Limits explained").evaluate((node) => (node as HTMLVideoElement).play());
  await expect
    .poll(() =>
      player(student, "Limits explained").evaluate(
        (node) => (node as HTMLVideoElement).videoHeight,
      ),
    )
    .toBe(720);
  // It stops at the end that the teacher chose. The file is longer.
  await expect
    .poll(() =>
      player(student, "Limits explained").evaluate((node) => (node as HTMLVideoElement).paused),
    )
    .toBe(true);
  expect(await timeOf(student, "Limits explained")).toBeLessThan(7);

  // The link carries a signature. Without it, or for another video, it opens nothing.
  const { url } = await info.json();
  expect((await student.request.get(url)).status()).toBe(200);
  expect((await student.request.get(url.replace(/HS256-./, "HS256-_"))).status()).toBe(403);
  expect((await student.request.get(url.replace(/\/bcdn_token[^/]*/, ""))).status()).toBe(403);

  const stranger = await (await browser.newContext()).newPage();
  expect((await stranger.request.get(info.url())).status()).toBe(401);
  const accountant = await open(browser, "accountant");
  expect((await accountant.request.get(info.url())).status()).toBe(404);

  await confirm(teacher, "Delete video");
  await expect(player(teacher, "Limits explained")).toHaveCount(0);
  expect((await student.request.get(info.url())).status()).toBe(404);
});
