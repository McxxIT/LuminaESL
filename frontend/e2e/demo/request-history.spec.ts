import { expect, test, type Page } from "@playwright/test";
import { createSeedSchool } from "../../app/lib/school/seed";
import type { Lesson, SchoolRequest } from "../../app/lib/school/types";
import { assertNoPageErrors, collectPageErrors, expectNotice, nav, runId } from "../support/fixtures";
import { isoDaysFromNow } from "../support/flows";

/**
 * Request history in demo mode (browser store, no backend). A run-unique lesson for the demo
 * student with a pending teacher cancellation is seeded into `lumina-school:v1`; the manager
 * declines it with a note and the student sees the outcome attributed to "your school" only.
 */
const STUDENT_EMAIL = "student@lumina.school";
const MANAGER_EMAIL = "manager@lumina.school";
const OTHER_MANAGER_EMAIL = "manager2@lumina.school";
const ADMIN_EMAIL = "admin@lumina.school";
const TEACHER = "teacher-alex";
const STUDENT = "student-mia";

function seededSchool(marker: string) {
  const school = createSeedSchool();
  const now = new Date().toISOString();
  const lessonId = `rh-lesson-${marker}`;
  const requestId = `rh-request-${marker}`;
  const title = `History ${marker}`;
  const lessons = school.collections.lessons as Record<string, Lesson>;
  const requests = school.collections.requests as Record<string, SchoolRequest>;
  lessons[lessonId] = { id: lessonId, teacherId: TEACHER, studentId: STUDENT, date: isoDaysFromNow(9), time: "23:00", endTime: "23:25", title, focus: ["Speaking"], status: "scheduled", roomCode: "RH-ROOM", createdBy: TEACHER, createdAt: now };
  requests[requestId] = { id: requestId, type: "lesson-cancellation", lessonId, teacherId: TEACHER, reason: "Teacher unavailable", comment: `SENTINEL comment ${marker}`, status: "pending", requestedAt: now, requestedBy: TEACHER };
  return { raw: JSON.stringify(school), title, requestId };
}

async function seed(page: Page, raw: string) {
  await page.addInitScript((value) => {
    if (window.sessionStorage.getItem("rh-seeded")) return;
    window.localStorage.setItem("lumina-school:v1", value);
    window.sessionStorage.setItem("rh-seeded", "1");
  }, raw);
}

async function signInDemo(page: Page, email: string) {
  await page.goto("/");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("demo-pass");
  await page.locator('button[type="submit"]').click();
  await expect(page.locator("button.nav-item").first()).toBeVisible();
}

async function signOutDemo(page: Page) {
  await nav(page, "Log out");
  await page.locator('.modal-footer button:has-text("Log out")').click();
  await expect(page.locator('input[type="email"]')).toBeVisible();
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(1);
}

async function openStudentLesson(page: Page, title: string) {
  await nav(page, "Lessons");
  await page.getByLabel("Search lessons").fill(title);
  const card = page.locator(".student-lesson-item").filter({ hasText: title });
  await expect(card).toHaveCount(1);
  return card;
}

test.describe("Request history (demo mode)", () => {
  test("a declined cancellation reaches the student as 'your school', and staff keep the history", async ({ page }, testInfo) => {
    const errors = collectPageErrors(page);
    const marker = runId();
    const { raw, title, requestId } = seededSchool(marker);
    await seed(page, raw);

    // Before the decision: nothing for the student (no chip, no decision, no bell entry).
    await signInDemo(page, STUDENT_EMAIL);
    const before = await openStudentLesson(page, title);
    await expect(before.locator(".student-decision-chip")).toHaveCount(0);
    await page.locator('button[aria-label="Notifications"]').click();
    await expect(page.locator(".notification-panel")).not.toContainText(title);
    await page.keyboard.press("Escape");
    await signOutDemo(page);

    // Manager declines with a note.
    await signInDemo(page, MANAGER_EMAIL);
    await nav(page, "Approvals");
    const pending = page.locator(".admin-closures-panel").nth(1).locator(".admin-closure-row").filter({ hasText: title });
    await expect(pending).toBeVisible();
    await pending.locator('button:has-text("Decline")').click();
    const review = page.locator("#manager-cancellation-form");
    await review.getByLabel("Note (shown to the teacher and the student)").fill(`Please keep it ${marker}`);
    await page.locator('button[form="manager-cancellation-form"]').click();
    await expectNotice(page, /Cancellation declined/i);

    const history = page.locator("section.panel.request-history-panel");
    await expect(history.getByRole("heading", { name: "Recently resolved" })).toBeVisible();
    const row = history.locator(".request-history-row").filter({ hasText: title });
    await expect(row.locator(".request-history-badge")).toHaveText("Rejected");
    await expect(row).toContainText(`Please keep it ${marker}`);
    await expect(row).toContainText("Declined by Priya");
    await expect(history.locator(".request-history-row").first()).toContainText(title);
    await expect(page.locator(".admin-closures-panel").nth(1).locator(".admin-closure-row").filter({ hasText: title })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 900 });
    await history.scrollIntoViewIfNeeded();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("manager-resolved-390.png"), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 950 });
    await signOutDemo(page);

    // Student sees outcome, date, reason and note attributed to the school; no reviewer, no comment.
    await signInDemo(page, STUDENT_EMAIL);
    const card = await openStudentLesson(page, title);
    await expect(card.locator(".student-decision-chip")).toHaveText("Cancellation declined");
    await card.locator(".lesson-card-main").click();
    const detail = page.locator(".student-modal");
    const decisions = detail.locator('[data-testid="student-lesson-decisions"]');
    await expect(decisions).toContainText("Your school declined this on");
    await expect(decisions).toContainText("Reason: Teacher unavailable");
    await expect(decisions).toContainText(`Note: Please keep it ${marker}`);
    for (const text of [await detail.innerText(), await card.innerText()]) {
      expect(text).not.toContain("Priya");
      expect(text).not.toContain("SENTINEL");
    }

    await page.setViewportSize({ width: 390, height: 900 });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("student-decision-390.png"), fullPage: true });
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1440, height: 950 });

    await page.locator('button[aria-label="Notifications"]').click();
    const entry = page.locator(".notification-panel .notification-item").filter({ hasText: "Cancellation declined" }).filter({ hasText: title });
    await expect(entry).toHaveCount(1);
    const bellText = await entry.innerText();
    expect(bellText).not.toContain("Priya");
    expect(bellText).not.toContain("SENTINEL");
    expect(requestId).toContain(marker);

    assertNoPageErrors(errors);
  });

  test("a manager with no decided requests sees the empty state", async ({ page }) => {
    const errors = collectPageErrors(page);
    await signInDemo(page, OTHER_MANAGER_EMAIL);
    await nav(page, "Approvals");
    const history = page.locator("section.panel.request-history-panel");
    await expect(history.locator(".request-history-empty")).toHaveText("Nothing resolved yet. Decisions you make will stay here.");
    await expect(history.locator(".request-history-row")).toHaveCount(0);
    assertNoPageErrors(errors);
  });

  test("admin sees the seeded approved cancellation in its own panel", async ({ page }) => {
    const errors = collectPageErrors(page);
    await signInDemo(page, ADMIN_EMAIL);
    await nav(page, "Approvals");
    const history = page.locator("section.panel.request-history-panel");
    await expect(history.locator(".request-history-row").first()).toBeVisible();
    await expect(history.locator('.request-history-badge[data-status="approved"]').first()).toHaveText("Approved");
    // The history panel never reuses the pending-panel classes (keeps `.nth(1)` lookups stable).
    await expect(history.locator(".admin-closure-row")).toHaveCount(0);
    await expect(page.locator(".admin-closures-panel")).toHaveCount(2);
    assertNoPageErrors(errors);
  });
});
