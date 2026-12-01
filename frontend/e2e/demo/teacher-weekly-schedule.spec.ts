import { expect, test, type Page } from "@playwright/test";
import { assertNoPageErrors, collectPageErrors, expectNotice, pngBuffer, writeFixture } from "../support/fixtures";
import { isoDaysFromNow, openTeacherSlot } from "../support/flows";
import {
  SEL,
  cellAt,
  completeViaInspector,
  demoSignInTeacher,
  demoWeekSchool,
  expectCompleted,
  expectCountsConsistent,
  expectKeyboardSelection,
  expectNarrowReachable,
  expectWeekNavigation,
  expectWeeklyLayout,
  farWeek,
  futureSlotToday,
  gotoWeekOf,
  requestAndWithdrawClosure,
  seedDemoSchool,
  selectCell,
  type WeekPlan,
} from "../support/teacher-week";

/**
 * Teacher weekly schedule in demo mode (browser store, no backend). Mirrors
 * `e2e/api/teacher-weekly-schedule.spec.ts`; data is seeded into
 * `lumina-school:v1` before the app loads, on a far-future week.
 */
const plan: WeekPlan = farWeek(0.37);
const [mon, tue, wed] = plan.days;
const [t0, t1, t2, t3, t4, t5] = plan.t;

async function openSeededWeek(page: Page, options: Parameters<typeof demoWeekSchool>[1] = {}) {
  const seeded = demoWeekSchool(plan, options);
  await seedDemoSchool(page, seeded.raw);
  await demoSignInTeacher(page);
  return seeded;
}

test.describe("Teacher weekly schedule (demo mode)", () => {
  test("weekly layout, header counts, totals and distinct kinds", async ({ page }) => {
    const errors = collectPageErrors(page);
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await expectWeeklyLayout(page);
    await expect(page.locator('[data-testid="inspector-empty"]')).toBeVisible();

    const totals = await expectCountsConsistent(page);
    expect(totals).toEqual({ open: 1, booked: 4 });
    await expect(cellAt(page, tue, t0)).toHaveAttribute("data-kind", "open");
    await expect(cellAt(page, tue, t1)).toHaveAttribute("data-kind", "pending");
    await expect(cellAt(page, tue, t2)).toHaveAttribute("data-kind", "closed-approved");
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-kind", "booked");
    await expect(cellAt(page, tue, t5)).toHaveAttribute("data-kind", "completed");
    await expect(cellAt(page, mon, t0)).toHaveAttribute("data-kind", "shift-off");
    await expect(cellAt(page, mon, t0).getByRole("img", { name: "Shift off" })).toBeVisible();
    assertNoPageErrors(errors);
  });

  test("an approved closure is marked as closed on the grid and in the inspector", async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    await page.setViewportSize({ width: 1440, height: 950 });
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    const approved = cellAt(page, tue, t2);
    await expect(approved).toHaveAttribute("data-status", "closed");
    await expect(approved).toHaveAttribute("data-kind", "closed-approved");
    await expect(approved.getByRole("img", { name: "Closed (approved)" })).toBeVisible();
    await expect(approved).toContainText("CLOSED");
    await expect(approved.locator(".teacher-week-closed-label")).toHaveAttribute("title", "Closed · Approved by manager");
    await expect(approved.locator('[data-testid="closure-reason"]')).toHaveAttribute("title", "Doctor appointment");
    await expect(cellAt(page, mon, t0).getByRole("img", { name: "Closed (approved)" })).toHaveCount(0);
    await expect(page.locator(SEL.legend)).toContainText("Closed (approved)");

    const inspector = await selectCell(page, tue, t2);
    await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("CLOSED");
    const callout = inspector.locator('[data-testid="inspector-closure-approved"]');
    // The reviewer is named (this seed has the closure reviewed by the teacher account).
    await expect(callout).toContainText(/Closed — approved by \S/);
    await expect(callout).not.toContainText("approved by manager");
    await expect(callout.locator('[data-testid="inspector-closure-reason"]')).toHaveText("Doctor appointment");
    await expect(callout).toContainText("Approved");
    await expect(inspector.getByRole("button", { name: "Open slot" })).toBeVisible();
    await expectCountsConsistent(page);

    await approved.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("approved-closure-1440.png") });
    assertNoPageErrors(errors);
  });

  test("today column is highlighted", async ({ page }) => {
    await openSeededWeek(page);
    await page.locator("button.nav-item").filter({ hasText: /^\s*Booking slots\s*$/ }).click();
    await expect(page.locator(`${SEL.dayHeader}[data-date="${isoDaysFromNow(0)}"]`)).toHaveClass(/is-today/);
    await expectCountsConsistent(page);
  });

  test("selecting a slot updates the inspector without a reload", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await page.evaluate(() => { (window as unknown as { __twsMarker: number }).__twsMarker = 1; });
    const url = page.url();
    let navigations = 0;
    page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigations += 1; });

    const inspector = await selectCell(page, tue, t0);
    await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("OPEN");
    await expect(inspector.locator('[data-testid="inspector-start"]')).toHaveText(t0);
    await selectCell(page, tue, t3);
    await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("BOOKED");
    expect(await page.evaluate(() => (window as unknown as { __twsMarker?: number }).__twsMarker)).toBe(1);
    expect(page.url()).toBe(url);
    expect(navigations).toBe(0);
  });

  test("booked inspector shows student, plan and focus notes", async ({ page }) => {
    const seeded = await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    const inspector = await selectCell(page, tue, t3);
    await expect(inspector.locator('[data-testid="inspector-student"]')).toContainText(seeded.studentName);
    await expect(inspector.locator('[data-testid="inspector-plan"]')).toContainText("Conversation practice");
    await expect(inspector.locator('[data-testid="inspector-focus"]')).toContainText("Fluency");
    await expect(inspector.locator('[data-testid="inspector-focus"]')).toContainText("past tense storytelling");
    await expect(inspector.getByRole("button", { name: "Launch Classroom" })).toBeEnabled();
  });

  test("mark completed from the inspector persists after reload", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, wed);
    await completeViaInspector(page, wed, t0, "Clear answers, good pace.");
    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await gotoWeekOf(page, wed);
    await expectCompleted(page, wed, t0);
  });

  test("opening a closed slot uses the shared helper", async ({ page }) => {
    await openSeededWeek(page);
    const slot = await openTeacherSlot(page, mon);
    expect(slot.time).toMatch(/^\d{2}:\d{2}$/);
    expect(slot.endTime).toMatch(/^\d{2}:\d{2}$/);
    await expect(cellAt(page, mon, slot.time)).toHaveAttribute("data-kind", "open");
  });

  test("closure request needs a reason and can be withdrawn", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await requestAndWithdrawClosure(page, tue, t0, "Doctor appointment");
  });

  test("past slots cannot be opened", async ({ page }) => {
    const now = new Date();
    test.skip(now.getHours() < 8 || (now.getHours() === 8 && now.getMinutes() < 1), "No slot today has started yet");
    await openSeededWeek(page);
    const today = isoDaysFromNow(0);
    await gotoWeekOf(page, today);
    const pastClosed = page.locator(`${SEL.cell}[data-date="${today}"][data-past="true"][data-status="closed"]`).first();
    test.skip((await pastClosed.count()) === 0, "No closed past slot today");
    const time = await pastClosed.getAttribute("data-time");
    const inspector = await selectCell(page, today, time!);
    await expect(inspector.locator('[data-testid="inspector-past-note"]')).toBeVisible();
    await expect(inspector.getByRole("button", { name: "Open slot", exact: true })).toHaveCount(0);
  });

  test("launch copies a classroom code with the existing notice", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    const inspector = await selectCell(page, tue, t3);
    await inspector.getByRole("button", { name: "Launch Classroom" }).click();
    await expectNotice(page, new RegExp(`Classroom ${plan.codeRoom} is open`));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(plan.codeRoom);
  });

  test("launch opens a link in a new tab without the opener or the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await page.evaluate(() => navigator.clipboard.writeText("sentinel"));
    const inspector = await selectCell(page, tue, t4);
    const popupPromise = context.waitForEvent("page");
    await inspector.getByRole("button", { name: "Launch Classroom" }).click();
    const popup = await popupPromise;
    await popup.waitForLoadState("domcontentloaded");
    expect(popup.url()).toBe(plan.linkRoom);
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("sentinel");
    await popup.close();
  });

  test("a completed lesson cannot be launched", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    const inspector = await selectCell(page, tue, t5);
    await expect(inspector.getByRole("button", { name: "Launch Classroom" })).toBeDisabled();
  });

  test("upcoming today lists today's next class with Join", async ({ page }) => {
    const time = futureSlotToday();
    test.skip(!time, "Too late in the day for a future class today");
    await openSeededWeek(page, { today: time });
    await page.locator("button.nav-item").filter({ hasText: /^\s*Booking slots\s*$/ }).click();
    const items = page.locator('[data-testid="upcoming-today-item"]');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText(time!);
    await expect(items.first().getByRole("button", { name: "Join" })).toBeEnabled();
  });

  test("upcoming today shows an empty state", async ({ page }) => {
    await openSeededWeek(page, { clearToday: true });
    await page.locator("button.nav-item").filter({ hasText: /^\s*Booking slots\s*$/ }).click();
    await expect(page.locator('[data-testid="upcoming-today-empty"]')).toHaveText("No more classes today.");
  });

  test("cancel opens the request flow and never cancels in one click", async ({ page }, testInfo) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    const inspector = await selectCell(page, tue, t3);
    await inspector.getByRole("button", { name: "Cancel lesson" }).click();
    const modal = page.locator(".student-modal");
    await expect(modal.locator("form#teacher-cancel-form")).toBeVisible();
    await expect(modal.locator(".teacher-cancel-privacy-note")).toHaveText("The reason you pick is shown to the student and family once the school decides. Your comment stays with the school.");
    const send = page.locator('button[form="teacher-cancel-form"]');
    await expect(send).toBeDisabled();
    await modal.getByRole("button", { name: "Keep lesson" }).click();
    await expect(modal).toBeHidden();
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-kind", "booked");

    await inspector.getByRole("button", { name: "Cancel lesson" }).click();
    await modal.locator("textarea").fill("Teacher has a family emergency today.");
    await modal.locator('input[type="file"]').setInputFiles(await writeFixture(testInfo, "evidence.png", pngBuffer()));
    await expect(send).toBeEnabled();
    await send.click();
    await expectNotice(page, /Cancellation request sent/i);
    await expect(inspector).toContainText("Cancellation awaiting manager approval");
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-kind", "booked");
  });

  test("week navigation moves whole weeks and clears the selection", async ({ page }) => {
    await openSeededWeek(page);
    await page.locator("button.nav-item").filter({ hasText: /^\s*Booking slots\s*$/ }).click();
    await expectWeekNavigation(page);
  });

  test("keyboard selection with a roving tab stop", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await expectKeyboardSelection(page, tue, wed, t0);
  });

  test("narrow width keeps the inspector reachable", async ({ page }) => {
    await openSeededWeek(page);
    await gotoWeekOf(page, tue);
    await expectNarrowReachable(page, tue, t0, "Request closure");
  });
});
