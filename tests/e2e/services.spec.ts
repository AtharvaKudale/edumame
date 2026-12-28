import { type Browser, expect, test } from "@playwright/test";

import { signedIn, submitDialog, unique } from "./helpers";

const open = async (browser: Browser, name: string) => {
  const page = await (await browser.newContext()).newPage();
  await signedIn(page, name);
  return page;
};

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, "One viewport is enough for the workflow");
});

test("ID cards are issued, shown, printed and blocked", async ({ browser }) => {
  const office = await open(browser, "admissions");
  await office.goto("/id-cards");
  await submitDialog(
    office,
    "Issue for a batch",
    { Batch: "Science 11 A", "Valid until": "2027-03-31" },
    "Issue",
  );
  await office.goto("/id-cards?q=Aarav");
  const row = office.getByRole("row", { name: "Aarav Demo" });
  await expect(row).toContainText("Active");
  await row.getByRole("link", { name: "Print" }).click();
  await expect(office.getByRole("article", { name: "ID card of Aarav Demo" })).toBeVisible();

  const student = await open(browser, "student1");
  await student.goto("/id-cards");
  const card = student.getByRole("article");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Aarav Demo");
  await expect(card.getByRole("img", { name: "QR code" })).toBeVisible();
  await expect(student.getByRole("button", { name: "Issue for a batch" })).toHaveCount(0);

  await office.goto("/id-cards?q=Aarav");
  await submitDialog(office, "Block", { Reason: "Lost" }, "Block");
  await expect(row).toContainText("No card");
  await student.reload();
  await expect(student.getByText("No ID card yet")).toBeVisible();
});

test("a certificate is issued, read by the family and revoked", async ({ browser }) => {
  const office = await open(browser, "admissions");
  await office.goto("/certificates/new");
  await office.getByLabel("Search name or admission no.").fill("Aarav");
  await office.getByRole("button", { name: "Apply" }).click();
  await office.getByRole("link", { name: /Aarav Demo/ }).click();
  const title = unique("Bonafide certificate");
  await expect(office.getByLabel("Text", { exact: true })).toHaveValue(/Science 11/);
  await office.getByLabel("Title").fill(title);
  await office.getByRole("button", { name: "Issue certificate" }).click();
  await expect(office).toHaveURL(/\/print\/certificate\//);
  await expect(office.getByRole("heading", { name: title })).toBeVisible();
  const url = office.url();

  const parent = await open(browser, "parent1");
  await parent.goto("/certificates");
  await expect(parent.getByRole("row", { name: title })).toContainText("Valid");
  await expect(parent.getByRole("button", { name: "Revoke" })).toHaveCount(0);
  const stranger = await open(browser, "parent2");
  expect((await stranger.goto(url))?.status()).toBe(404);

  await office.goto("/certificates");
  await office.getByRole("row", { name: title }).getByRole("button", { name: "Revoke" }).click();
  await office.getByRole("dialog").getByLabel("Reason").fill("Wrong year");
  await office.getByRole("dialog").getByRole("button", { name: "Revoke" }).click();
  await expect(office.getByRole("row", { name: title })).toContainText("Revoked");
  await parent.goto(url);
  await expect(parent.getByText("REVOKED: Wrong year")).toBeVisible();
});

test("approved leave is preselected when attendance is taken", async ({ browser }) => {
  const parent = await open(browser, "parent2");
  await parent.goto("/leave");
  const reason = unique("Family event");
  await submitDialog(parent, "Apply for leave", { Reason: reason }, "Send");
  await expect(parent.getByRole("row", { name: reason })).toContainText("Pending");
  await expect(parent.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const stranger = await open(browser, "parent1");
  await stranger.goto("/leave");
  await expect(stranger.getByText(reason)).toHaveCount(0);

  const teacher = await open(browser, "teacher");
  await teacher.goto("/leave");
  await teacher.getByRole("row", { name: reason }).getByRole("button", { name: "Approve" }).click();
  await expect(teacher.getByRole("row", { name: reason })).toContainText("Approved");
  await teacher.goto("/attendance");
  await teacher
    .getByLabel("Batch and subject")
    .selectOption({ label: "Science 11 A: Mathematics" });
  await teacher.getByRole("button", { name: "Apply" }).last().click();
  const group = teacher.getByRole("group", { name: /Diya Demo/ });
  await expect(group).toContainText("on approved leave");
  await expect(group.getByLabel("Excused")).toBeChecked();

  await parent.goto("/notifications");
  await expect(parent.getByText("Leave approved").first()).toBeVisible();
});
