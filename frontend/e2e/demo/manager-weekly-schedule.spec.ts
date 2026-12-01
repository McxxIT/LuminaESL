import { expect, test, type Page } from "@playwright/test";
import type { Lesson, SchoolData } from "../../app/lib/school/types";
import { assertNoPageErrors, collectPageErrors, nav } from "../support/fixtures";
import { SEL, cellAt, demoWeekSchool, farWeek, seedDemoSchool, type WeekPlan } from "../support/teacher-week";

/**
 * Manager Schedule in demo mode: the teacher weekly grid for one selected teacher, the team
 * summary strip, the manager inspector (no teacher-only actions), the pre-filled book-on-behalf
 * modal, the read-only "Cancelled this week" list, and the 390px layout. Data is seeded into
 * `lumina-school:v1` on a far-future week for Alex Johnson (Priya Raman's team).
 */
const plan: WeekPlan = farWeek(0.61);
const [, tue, wed] = plan.days;
const [t0, t1, t2, t3] = plan.t;
const TEACHER_ONLY = ["Open slot", "Request closure", "Complete", "Request cancellation"];

function plusMinutes(time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function seededSchool() {
  const seeded = demoWeekSchool(plan);
  const school = JSON.parse(seeded.raw) as SchoolData;
  const lessons = school.collections.lessons as Record<string, Lesson>;
  const template = lessons["tws-booked-code"];
  lessons["mws-cancelled"] = { ...template, id: "mws-cancelled", date: wed, time: t1, endTime: plusMinutes(t1, 25), status: "cancelled", cancelReason: "Student was ill" };
  const teacherName = Object.values(school.collections.users).find((user) => user.id === template.teacherId)!.name;
  return { raw: JSON.stringify(school), studentName: seeded.studentName, teacherName };
}

async function openManagerWeek(page: Page) {
  const seeded = seededSchool();
  await seedDemoSchool(page, seeded.raw);
  await page.goto("/");
  await page.locator('input[type="email"]').fill("manager@lumina.school");
  await page.locator('input[type="password"]').fill("demo-pass");
  await page.locator('button[type="submit"]').click();
  await expect(page.locator("button.nav-item").first()).toBeVisible();
  await nav(page, "Schedule");
  await page.locator('select[aria-label="Teacher"]').selectOption({ label: seeded.teacherName });
  const input = page.locator('input[aria-label="Schedule date"]');
  await input.fill(tue);
  await input.blur();
  await expect(page.locator(`${SEL.dayHeader}[data-date="${tue}"]`)).toBeVisible();
  return seeded;
}

test.describe("Manager weekly schedule (demo mode)", () => {
  test("grid, summary strip, teacher switch and inspector without teacher-only actions", async ({ page }) => {
    const errors = collectPageErrors(page);
    const seeded = await openManagerWeek(page);

    await expect(page.locator(SEL.grid)).toBeVisible();
    await expect(page.getByTestId("manager-week-summary")).toContainText("Team this week:");
    await expect(cellAt(page, tue, t0)).toHaveAttribute("data-kind", "open");
    await expect(cellAt(page, tue, t1)).toHaveAttribute("data-kind", "pending");
    await expect(cellAt(page, tue, t2)).toHaveAttribute("data-kind", "closed-approved");
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-kind", "booked");

    const inspector = page.getByTestId("manager-slot-inspector");
    await cellAt(page, tue, t3).click();
    await expect(inspector).toContainText(seeded.studentName);
    await expect(inspector.locator('button:has-text("Change plan")')).toBeVisible();
    for (const label of TEACHER_ONLY) await expect(page.locator(`${SEL.page} button:has-text("${label}")`)).toHaveCount(0);

    await cellAt(page, tue, t1).click();
    await expect(inspector).toContainText("Closure requested by teacher");
    for (const label of TEACHER_ONLY) await expect(page.locator(`${SEL.page} button:has-text("${label}")`)).toHaveCount(0);

    // Switching teacher replaces the cells and clears the selection.
    const teacherSelect = page.locator('select[aria-label="Teacher"]');
    const other = (await teacherSelect.locator("option").allInnerTexts()).find((name) => name !== seeded.teacherName);
    expect(other, "the manager's team has a second teacher").toBeTruthy();
    await teacherSelect.selectOption({ label: other! });
    await expect(cellAt(page, tue, t3)).not.toHaveAttribute("data-kind", "booked");
    await expect(page.getByTestId("inspector-empty")).toBeVisible();
    assertNoPageErrors(errors);
  });

  test("an open slot opens the book modal pre-filled with teacher, date and time", async ({ page }) => {
    const errors = collectPageErrors(page);
    const seeded = await openManagerWeek(page);
    await cellAt(page, tue, t0).click();
    await page.getByTestId("manager-slot-inspector").locator('button:has-text("Book for a student")').click();
    const form = page.locator("#book-behalf-form");
    await expect(form).toBeVisible();
    await expect(form.locator('label:has-text("Teacher") select option:checked')).toHaveText(seeded.teacherName);
    await expect(form.locator('input[type="date"]')).toHaveValue(tue);
    await expect(form.locator('label:has-text("Open slot") select')).toHaveValue(t0);
    await page.locator('.modal-footer button:has-text("Cancel")').click();
    await expect(page.locator(".modal-backdrop")).toHaveCount(0);
    assertNoPageErrors(errors);
  });

  test("cancelled lessons stay visible read-only in the side list", async ({ page }) => {
    const errors = collectPageErrors(page);
    await openManagerWeek(page);
    const list = page.getByTestId("manager-cancelled-list");
    await expect(list).toContainText("CANCELLED");
    await list.locator("button").first().click();
    const inspector = page.getByTestId("manager-slot-inspector");
    await expect(inspector).toHaveAttribute("data-read-only", "true");
    await expect(inspector).toContainText("Student was ill");
    await expect(inspector.locator("button")).toHaveCount(0);
    assertNoPageErrors(errors);
  });

  test("no horizontal overflow at 390px", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await openManagerWeek(page);
    await cellAt(page, tue, t3).click();
    await expect(page.getByTestId("manager-slot-inspector")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "page must not scroll horizontally").toBeLessThanOrEqual(1);
    assertNoPageErrors(errors);
  });
});
