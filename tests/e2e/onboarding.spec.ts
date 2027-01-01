import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

import { fillForm, signedIn, unique } from "./helpers";

const MAILPIT = "http://127.0.0.1:28324";
const address = (name: string) => `${unique(name).replace(" ", "").toLowerCase()}@example.test`;

/** Fills a form on a page. The helper for dialogs looks inside a dialog. */
async function fill(page: Page, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    const field = page.getByLabel(label);
    if ((await field.evaluate((element) => element.tagName)) === "SELECT") {
      await field.selectOption({ label: value });
    } else {
      await field.fill(value);
    }
  }
}

async function invitationLink(request: APIRequestContext, email: string) {
  let link = "";
  await expect(async () => {
    const found = await (await request.get(`${MAILPIT}/api/v1/search?query=to:${email}`)).json();
    const mail = await (
      await request.get(`${MAILPIT}/api/v1/message/${found.messages[0].ID}`)
    ).json();
    link = /href="([^"]*auth\/confirm[^"]*)"/.exec(mail.HTML)![1]!.replaceAll("&amp;", "&");
  }).toPass();
  const { pathname, search } = new URL(link);
  return pathname + search;
}

async function choosePassword(page: Page, link: string) {
  await page.goto(link);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("New password").fill("Another-pass-77");
  await page.getByLabel("Repeat the password").fill("Another-pass-77");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page).toHaveURL(/\/welcome$/);
}

test("a new student asks to join, is admitted and starts", async ({
  browser,
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const name = unique("Nila");
  const [email, guardianEmail] = [address("nila"), address("ravi")];
  await page.goto("/");
  await page.getByRole("link", { name: "Ask to join" }).click();
  // The only open institute opens at once.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Join Demo Institute");
  await fill(page, {
    "Student's full name": name,
    "Date of birth": "2012-07-08",
    Course: "Science 11",
    "Student's email": guardianEmail,
    "Guardian's full name": "Ravi Guardian",
    "Relationship to the student": "Father",
    "Guardian's phone": `93${Date.now().toString().slice(-8)}`,
    "Guardian's email": guardianEmail,
  });
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Use another address than the guardian")).toBeVisible();
  await page.getByLabel("Student's email").fill(email);
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/join\/request\//);
  await expect(page.getByText("Pending")).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);

  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto("/join-requests");
  await admin.getByRole("link", { name }).click();
  await admin.getByRole("button", { name: "Admit student" }).click();
  await fillForm(admin, { Batch: "Science 11 A" });
  await admin.getByRole("dialog").getByRole("button", { name: "Admit" }).click();
  await expect(admin.getByText("Student admitted. The student can sign in.")).toBeVisible();
  await admin.getByRole("link", { name: "Open student" }).click();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(admin.getByRole("cell", { name: "Ravi Guardian (primary)" })).toBeVisible();

  await page.reload();
  await expect(page.getByText("You are accepted")).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  await choosePassword(student, await invitationLink(request, email));
  await expect(student.getByText("You are signed in as student.")).toBeVisible();
  // Leaving the introduction keeps a reminder until it is finished.
  await student.goto("/dashboard");
  await expect(student.getByText("New here?")).toBeVisible();
  await student.getByRole("link", { name: "Start" }).click();
  await student.getByRole("button", { name: "Go to my home page" }).click();
  await expect(student).toHaveURL(/\/dashboard$/);
  await expect(student.getByText("New here?")).toHaveCount(0);

  const guardian = await (await browser.newContext()).newPage();
  await choosePassword(guardian, await invitationLink(request, guardianEmail));
  await guardian.goto("/students");
  await expect(guardian.getByRole("link", { name })).toBeVisible();
});

test("a parent is linked to a student, and a teacher gets a role", async ({
  browser,
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const [parent, teacher] = [unique("Mira"), unique("Tom")];
  const [parentEmail, teacherEmail] = [address("mira"), address("tom")];
  await page.goto("/join/demo");
  await page.getByRole("link", { name: "Parent" }).click();
  await fill(page, {
    "Your full name": parent,
    Email: parentEmail,
    Phone: `94${Date.now().toString().slice(-8)}`,
    "Student's full name": "Sara Demo",
    "Student's date of birth": "2010-01-01",
    "Relationship to the student": "Mother",
  });
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/join\/request\//);

  await page.goto("/join/demo?as=staff");
  await fill(page, {
    "Your full name": teacher,
    Email: teacherEmail,
    Phone: "9555555555",
    "Your work at the institute": "Chemistry teacher",
  });
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/join\/request\//);

  // Admission staff answer families, but do not see who wants to work here.
  const staff = await (await browser.newContext()).newPage();
  await signedIn(staff, "admissions");
  await staff.goto("/join-requests");
  await expect(staff.getByRole("link", { name: parent })).toBeVisible();
  await expect(staff.getByRole("link", { name: teacher })).toHaveCount(0);
  await staff.getByRole("link", { name: parent }).click();
  await staff.getByRole("button", { name: "Approve" }).click();
  await fillForm(staff, { Student: "Sara Demo" });
  await staff.getByRole("dialog").getByRole("button", { name: "Approve and invite" }).click();
  await expect(staff.getByText("Parent linked. The parent can sign in.")).toBeVisible();

  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto("/join-requests?kind=staff");
  await admin.getByRole("link", { name: teacher }).click();
  await admin.getByRole("button", { name: "Approve" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Teacher" }).check();
  await dialog.getByRole("button", { name: "Approve and invite" }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByText("Approved").first()).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await choosePassword(guest, await invitationLink(request, teacherEmail));
  await expect(guest.getByLabel("Full name")).toHaveValue(teacher);
  await guest.getByLabel("Phone").fill("9555555555");
  await guest.getByRole("button", { name: "Go to my home page" }).click();
  await expect(guest).toHaveURL(/\/dashboard$/);
});

test("the office rejects a request, and the person reads why", async ({
  browser,
  page,
  isMobile,
}) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
  const name = unique("Ned");
  await page.goto("/join/demo?as=staff");
  await fill(page, {
    "Your full name": name,
    Email: address("ned"),
    Phone: "9666666666",
    "Your work at the institute": "Driver",
  });
  await page.getByLabel("I agree").check();
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/join\/request\//);
  const admin = await (await browser.newContext()).newPage();
  await signedIn(admin, "admin");
  await admin.goto("/join-requests");
  await admin.getByRole("link", { name }).click();
  await admin.getByRole("button", { name: "Reject" }).click();
  await fillForm(admin, { Reason: "We have no open position" });
  await admin.getByRole("dialog").getByRole("button", { name: "Reject" }).click();
  await expect(admin.getByText("Rejected").first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("We have no open position")).toBeVisible();
});

test("the public pages are accessible, fit the screen and keep closed institutes closed", async ({
  page,
}) => {
  for (const path of ["/join/demo", "/join/demo?as=parent", "/join/demo?as=staff", "/login"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        violations.map(({ id }) => id),
        path,
      )
      .toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect.soft(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  for (const path of ["/join/other", "/join/request/0", `/join/request/${crypto.randomUUID()}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  }
  await page.goto("/join-requests");
  await expect(page).toHaveURL(/\/login\?next=/);
});
