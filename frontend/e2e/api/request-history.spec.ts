import { expect, test, type Page } from "@playwright/test";
import { signIn, signOut } from "../support/auth";
import { apiCall, apiLogin, bootstrap, creditBalance, setCreditBalance, type ApiLesson } from "../support/api";
import { assertNoPageErrors, collectPageErrors, expectNotice, nav, runId } from "../support/fixtures";
import { isoDaysFromNow } from "../support/flows";
import { ensurePreconditions } from "../support/preconditions";

/**
 * Request history against the real API. The teacher files a cancellation (reason + a sentinel
 * comment) on a run-unique lesson, the manager declines it with a note in the browser, and the
 * student sees only the allow-listed `lessonDecisions` projection. Clean-up: cancel the lesson
 * this run created, then restore the student's credits.
 *
 * Precondition: a confirmed local/throwaway database (DB-backed gate).
 */
const marker = runId();
const TITLE = `History ${marker}`;
const SENTINEL = `SENTINEL-comment-${marker}`;

type Seed = { adminToken: string; studentId: string; balanceBefore: number; lessonId: string; requestId: string; managerName: string };
let seed: Seed | undefined;

/** The student's `lessonDecisions` collection (the shared support `Bootstrap` type omits it). */
async function lessonDecisionsOf(token: string): Promise<Record<string, Record<string, unknown>>> {
  const school = (await bootstrap(token)) as unknown as { collections: { lessonDecisions?: Record<string, Record<string, unknown>> } };
  return school.collections.lessonDecisions ?? {};
}

async function openStudentLesson(page: Page) {
  await nav(page, "Lessons");
  await page.getByLabel("Search lessons").fill(TITLE);
  const card = page.locator(".student-lesson-item").filter({ hasText: TITLE });
  await expect(card).toHaveCount(1);
  return card;
}

test.describe.serial("Request history (API mode)", () => {
  test.beforeAll(async () => {
    const { adminToken, teacher, student, manager } = await ensurePreconditions();
    const balanceBefore = await creditBalance(adminToken, student.id);
    await setCreditBalance(adminToken, student.id, balanceBefore + 1);
    // A run-unique late-evening slot nine days out avoids the active-slot unique index.
    const minute = 5 * Math.floor(Math.random() * 6);
    const created = await apiCall<ApiLesson>("/lessons", {
      method: "POST",
      token: adminToken,
      body: { teacherId: teacher.id, studentId: student.id, date: isoDaysFromNow(9 + Math.floor(Math.random() * 20)), time: `22:${String(minute).padStart(2, "0")}`, title: TITLE, focus: ["Speaking"], roomCode: `RH-${marker}`.slice(0, 40) },
    });
    expect(created.status, "create lesson").toBe(201);
    const teacherToken = await apiLogin("teacher@lumina.school");
    const filed = await apiCall<{ id: string }>("/requests", {
      method: "POST",
      token: teacherToken,
      body: { type: "lesson-cancellation", lessonId: created.body.id, reason: "Teacher unavailable", comment: SENTINEL },
    });
    expect(filed.status, "teacher files the cancellation").toBe(201);
    seed = { adminToken, studentId: student.id, balanceBefore, lessonId: created.body.id, requestId: filed.body.id, managerName: manager.name };
  });

  test.afterAll(async () => {
    if (!seed) return;
    await apiCall(`/requests/${seed.requestId}/withdraw`, { method: "POST", token: seed.adminToken });
    await apiCall(`/lessons/${seed.lessonId}`, { method: "PATCH", token: seed.adminToken, body: { status: "cancelled" } });
    await setCreditBalance(seed.adminToken, seed.studentId, seed.balanceBefore);
  });

  test("pending is invisible to the student; a decline reaches them as 'your school'", async ({ page }, testInfo) => {
    if (!seed) throw new Error("seed missing");
    const errors = collectPageErrors(page);
    const studentToken = await apiLogin("student@lumina.school");
    expect(Object.keys(await lessonDecisionsOf(studentToken))).not.toContain(seed.requestId);

    await signIn(page, "student@lumina.school");
    const before = await openStudentLesson(page);
    await expect(before.locator(".student-decision-chip")).toHaveCount(0);
    await signOut(page);

    await signIn(page, "manager@lumina.school");
    await nav(page, "Approvals");
    const pending = page.locator(".admin-closures-panel").nth(1).locator(".admin-closure-row").filter({ hasText: TITLE });
    await expect(pending).toBeVisible();
    await pending.locator('button:has-text("Decline")').click();
    await page.locator("#manager-cancellation-form").getByLabel("Note (shown to the teacher and the student)").fill(`Keep it ${marker}`);
    await page.locator('button[form="manager-cancellation-form"]').click();
    await expectNotice(page, /Cancellation declined/i);
    const history = page.locator("section.panel.request-history-panel");
    const row = history.locator(".request-history-row").filter({ hasText: TITLE });
    await expect(row.locator(".request-history-badge")).toHaveText("Rejected");
    await expect(row).toContainText(`Keep it ${marker}`);
    await expect(row).toContainText(`Declined by ${seed.managerName}`);
    await signOut(page);

    // The API payload is the allow-listed shape only.
    const decision = (await lessonDecisionsOf(studentToken))[seed.requestId];
    expect(Object.keys(decision ?? {}).sort()).toEqual(["decidedAt", "id", "lessonId", "reason", "reviewNote", "status"]);
    expect(JSON.stringify(decision)).not.toContain(SENTINEL);

    await signIn(page, "student@lumina.school");
    const card = await openStudentLesson(page);
    await expect(card.locator(".student-decision-chip")).toHaveText("Cancellation declined");
    await card.locator(".lesson-card-main").click();
    const detail = page.locator(".student-modal");
    const decisions = detail.locator('[data-testid="student-lesson-decisions"]');
    await expect(decisions).toContainText("Your school declined this on");
    await expect(decisions).toContainText("Reason: Teacher unavailable");
    await expect(decisions).toContainText(`Note: Keep it ${marker}`);
    // Scoped name checks (G1): the bootstrap already carries the student's own manager row.
    for (const text of [await detail.innerText(), await card.innerText()]) {
      expect(text).not.toContain(seed.managerName);
      expect(text).not.toContain(SENTINEL);
    }
    await page.keyboard.press("Escape");
    await page.locator('button[aria-label="Notifications"]').click();
    const entry = page.locator(".notification-panel .notification-item").filter({ hasText: "Cancellation declined" }).filter({ hasText: TITLE });
    await expect(entry).toHaveCount(1);
    expect(await entry.innerText()).not.toContain(seed.managerName);

    await page.setViewportSize({ width: 390, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath("api-student-decision-390.png"), fullPage: true });
    assertNoPageErrors(errors);
  });
});
