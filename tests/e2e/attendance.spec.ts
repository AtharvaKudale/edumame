import { expect, test } from "@playwright/test";

import { confirm, fillForm, signedIn, submitDialog } from "./helpers";

// The demo institute works in Indian time.
const TODAY = new Intl.DateTimeFormat("en", {
  weekday: "long",
  timeZone: "Asia/Kolkata",
}).format();

test("a published timetable leads to attendance that the family sees", async ({
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto("/timetable");
  await admin.getByRole("button", { name: "New timetable" }).click();
  await fillForm(admin, { Batch: "Science 11 A" });
  await admin.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await expect(admin).toHaveURL(/\/timetable\/[0-9a-f-]{36}$/);
  await submitDialog(
    admin,
    "Add class",
    {
      "Subject and teacher": "Mathematics",
      Day: TODAY,
      "Starts at": "09:00",
      "Ends at": "10:00",
    },
    "Add",
  );
  await confirm(admin, "Publish");
  await expect(admin.getByRole("button", { name: "Copy to a new draft" })).toBeVisible();

  const teacher = await (await browser.newContext()).newPage();
  await signedIn(teacher, "teacher");
  await teacher.goto("/attendance");
  await teacher.getByRole("link", { name: "Take attendance" }).first().click();
  await teacher
    .getByRole("group", { name: /Aarav Demo/ })
    .getByLabel("Absent")
    .check();
  await teacher.getByRole("button", { name: "Mark the rest present" }).click();
  await teacher.getByRole("button", { name: "Submit attendance" }).click();
  await expect(teacher.getByRole("cell", { name: "Submitted" })).toBeVisible();

  await teacher.getByRole("link", { name: "Open" }).first().click();
  await teacher
    .getByRole("group", { name: /Aarav Demo/ })
    .getByLabel("Late")
    .check();
  await teacher.getByRole("button", { name: "Save changes" }).click();
  await expect(teacher.getByText("Give a reason for the change")).toBeVisible();
  await teacher.getByLabel("Reason for the change").fill("Arrived at 09:10");
  await teacher.getByRole("button", { name: "Save changes" }).click();
  await expect(teacher).toHaveURL(/\/attendance\?date=/);

  const parent = await (await browser.newContext()).newPage();
  await signedIn(parent, "parent1");
  await parent.goto("/attendance");
  await expect(parent.getByRole("heading", { name: /Aarav Demo.*100%/ })).toBeVisible();
  await parent.goto("/timetable");
  await expect(parent.getByText("Mathematics")).toBeVisible();
});
