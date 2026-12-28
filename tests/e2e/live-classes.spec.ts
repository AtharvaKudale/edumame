import { type Browser, expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

const LINK = "https://meet.example.test/room-1";

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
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

test("a live class is scheduled, joined and recorded", async ({ browser, isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const topic = unique("Vectors");
  const teacher = await open(browser, "teacher");
  await teacher.goto("/live-classes");
  await teacher.getByRole("button", { name: "Schedule class" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByLabel("Batch and subject").selectOption({ label: "Science 11 A: Mathematics" });
  await dialog.getByLabel("Topic").fill(topic);
  await dialog.getByLabel("Starts at").fill(inMinutes(120));
  await dialog.getByLabel("Meeting link").fill(LINK);
  await dialog.getByRole("button", { name: "Schedule" }).click();
  await expect(teacher.getByRole("heading", { name: topic })).toBeVisible();
  const path = new URL(teacher.url()).pathname;

  // Two hours early, the student sees the class but gets no link.
  const student = await open(browser, "student1");
  await expect(student.getByRole("link", { name: topic })).toBeVisible();
  await student.goto(path);
  expect(await student.content()).not.toContain(LINK);
  const early = await student.request.get(`${path}/join`, { maxRedirects: 0 });
  expect(early.headers().location).toContain("closed=1");
  await student.goto(`${path}/join`);
  await expect(student.getByText(/You can join from 10 minutes before/)).toBeVisible();

  await submitDialog(teacher, "Edit", { "Starts at": inMinutes(-1) });
  const join = await student.request.get(`${path}/join`, { maxRedirects: 0 });
  expect(join.headers().location).toBe(LINK);

  await teacher.reload();
  await expect(teacher.getByRole("heading", { name: "Joined: 1" })).toBeVisible();
  await submitDialog(teacher, "Add recording", { Address: "https://youtu.be/dQw4w9WgXcQ" });
  await student.goto(path);
  await expect(student.locator("iframe")).toHaveAttribute("src", /youtube-nocookie/);
  await expect(student.getByRole("button", { name: "Change", exact: true })).toHaveCount(0);

  const parent = await open(browser, "parent1");
  expect((await parent.request.get(`${path}/join`, { maxRedirects: 0 })).status()).toBe(404);
  const accountant = await open(browser, "accountant");
  expect((await accountant.request.get(`${path}/join`, { maxRedirects: 0 })).status()).toBe(404);
});
