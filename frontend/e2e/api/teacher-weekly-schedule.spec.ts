import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../support/auth";
import {
  apiCall,
  bootstrap,
  creditBalance,
  setCreditBalance,
  slotsFor,
  type ApiLesson,
  type ApiRequest,
} from "../support/api";
import { assertNoPageErrors, collectPageErrors, expectNotice, nav, pngBuffer, runId, writeFixture } from "../support/fixtures";
import { isoDaysFromNow, openTeacherSlot } from "../support/flows";
import { ensurePreconditions } from "../support/preconditions";
import {
  SEL,
  cellAt,
  completeViaInspector,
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
  selectCell,
} from "../support/teacher-week";

/**
 * Teacher weekly schedule against the real API (mirrors the demo spec). Data is
 * seeded on a run-unique far-future week/time so the active-slot and opening
 * unique indexes never 409 on a re-run. Clean-up runs in a fixed order:
 * withdraw requests -> cancel lessons -> delete openings -> restore credits.
 */
const plan = farWeek(Math.random(), "http://localhost:3000/");
const [mon, tue, wed] = plan.days;
const [t0, t1, t2, t3, t4, t5] = plan.t;
const marker = runId();
const TITLE = `Weekly schedule ${marker}`;

type SeedState = {
  adminToken: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  balanceBefore: number;
  lessonIds: string[];
  requestIds: string[];
};

let seed: SeedState | undefined;

async function createLesson(state: SeedState, date: string, time: string, roomCode: string): Promise<string> {
  const result = await apiCall<ApiLesson>("/lessons", {
    method: "POST",
    token: state.adminToken,
    body: { teacherId: state.teacherId, studentId: state.studentId, date, time, title: TITLE, focus: ["Speaking", "Fluency"], roomCode },
  });
  expect(result.status, `create lesson ${date} ${time}`).toBe(201);
  state.lessonIds.push(result.body.id);
  return result.body.id;
}

async function cleanUp(state: SeedState): Promise<void> {
  const school = await bootstrap(state.adminToken);
  const requests = Object.values(school.collections.requests) as (ApiRequest & { date?: string; time?: string })[];
  // (a) Withdraw every pending request this run created (closure and lesson cancellation), first:
  // withdrawing a closure re-inserts a missing opening, which step (c) then removes.
  const ours = requests.filter((request) => request.status === "pending" && request.teacherId === state.teacherId && (
    state.requestIds.includes(request.id)
    || (request.lessonId !== undefined && state.lessonIds.includes(request.lessonId))
    || (request.type === "slot-closure" && request.date !== undefined && plan.days.includes(request.date))
  ));
  for (const request of ours) {
    await apiCall(`/requests/${request.id}/withdraw`, { method: "POST", token: state.adminToken });
  }
  // (b) Cancel every lesson this run created (no refund; credits are restored in (d)).
  for (const id of state.lessonIds) {
    await apiCall(`/lessons/${id}`, { method: "PATCH", token: state.adminToken, body: { status: "cancelled" } });
  }
  // (c) Delete every opening in the seeded week (404 for an already-removed opening is fine).
  const openings = await slotsFor(state.adminToken, { teacherId: state.teacherId, from: plan.days[0], to: plan.days[6] });
  for (const opening of openings) {
    const result = await apiCall(`/bookings/slots/${opening.id}`, { method: "DELETE", token: state.adminToken });
    expect([200, 204, 404]).toContain(result.status);
  }
  // (d) Restore the student's credits.
  await setCreditBalance(state.adminToken, state.studentId, state.balanceBefore);
}

async function teacherWeek(page: Page, date = tue): Promise<void> {
  await signIn(page, "teacher@lumina.school");
  await gotoWeekOf(page, date);
}

test.describe.serial("Teacher weekly schedule (API mode)", () => {
  test.beforeAll(async () => {
    const { adminToken, teacher, student } = await ensurePreconditions();
    const state: SeedState = {
      adminToken,
      teacherId: teacher.id,
      studentId: student.id,
      studentName: student.name,
      balanceBefore: await creditBalance(adminToken, student.id),
      lessonIds: [],
      requestIds: [],
    };
    seed = state;
    // Five lessons are created below, each debiting one credit.
    await setCreditBalance(adminToken, student.id, state.balanceBefore + 6);

    for (const time of [t0, t1]) {
      const opened = await apiCall("/bookings/slots", { method: "POST", token: adminToken, body: { teacherId: teacher.id, date: tue, time } });
      expect(opened.status, `open ${tue} ${time}`).toBe(201);
    }
    const closure = await apiCall<{ id: string }>("/requests", {
      method: "POST",
      token: adminToken,
      body: { type: "slot-closure", teacherId: teacher.id, date: tue, time: t1, reason: `Doctor ${marker}` },
    });
    expect(closure.status, "pending closure").toBe(201);
    state.requestIds.push(closure.body.id);

    await createLesson(state, tue, t3, plan.codeRoom);
    await createLesson(state, tue, t4, plan.linkRoom);
    const completed = await createLesson(state, tue, t5, plan.codeRoom);
    const done = await apiCall(`/lessons/${completed}/complete`, { method: "POST", token: adminToken, body: { attendance: "attended", feedback: "Great progress." } });
    expect(done.status, "complete seeded lesson").toBe(200);
    await createLesson(state, wed, t0, plan.codeRoom);
  });

  test.afterAll(async () => {
    if (seed) await cleanUp(seed);
  });

  test("weekly layout, header counts, totals and distinct kinds", async ({ page }) => {
    const errors = collectPageErrors(page);
    await teacherWeek(page);
    await expectWeeklyLayout(page);
    await expect(page.locator('[data-testid="inspector-empty"]')).toBeVisible();
    await expectCountsConsistent(page);
    await expect(cellAt(page, tue, t0)).toHaveAttribute("data-kind", "open");
    await expect(cellAt(page, tue, t1)).toHaveAttribute("data-kind", "pending");
    await expect(cellAt(page, tue, t2)).toHaveAttribute("data-kind", "shift-off");
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-kind", /^(booked|next-class)$/);
    await expect(cellAt(page, tue, t5)).toHaveAttribute("data-kind", "completed");
    await expect(cellAt(page, tue, t2).getByRole("img", { name: "Shift off" })).toBeVisible();
    assertNoPageErrors(errors);
  });

  test("today column is highlighted", async ({ page }) => {
    await signIn(page, "teacher@lumina.school");
    await nav(page, "Booking slots");
    await expect(page.locator(`${SEL.dayHeader}[data-date="${isoDaysFromNow(0)}"]`)).toHaveClass(/is-today/);
    await expectCountsConsistent(page);
  });

  test("selecting a slot updates the inspector without a reload", async ({ page }) => {
    await teacherWeek(page);
    await page.evaluate(() => { (window as unknown as { __twsMarker: number }).__twsMarker = 1; });
    const url = page.url();
    const inspector = await selectCell(page, tue, t0);
    await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("OPEN");
    await selectCell(page, tue, t3);
    expect(await page.evaluate(() => (window as unknown as { __twsMarker?: number }).__twsMarker)).toBe(1);
    expect(page.url()).toBe(url);
  });

  test("booked inspector shows student, plan and focus notes", async ({ page }) => {
    await teacherWeek(page);
    const inspector = await selectCell(page, tue, t3);
    await expect(inspector.locator('[data-testid="inspector-student"]')).toContainText(seed!.studentName);
    await expect(inspector.locator('[data-testid="inspector-plan"]')).toBeVisible();
    await expect(inspector.locator('[data-testid="inspector-focus"]')).toContainText("Fluency");
    await expect(inspector.getByRole("button", { name: "Launch Classroom" })).toBeEnabled();
  });

  test("mark completed from the inspector persists after reload", async ({ page }) => {
    await teacherWeek(page, wed);
    await completeViaInspector(page, wed, t0, `Clear answers ${marker}`);
    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await gotoWeekOf(page, wed);
    await expectCompleted(page, wed, t0);
  });

  test("opening a closed slot uses the shared helper", async ({ page }) => {
    await signIn(page, "teacher@lumina.school");
    const slot = await openTeacherSlot(page, mon);
    await expect(cellAt(page, mon, slot.time)).toHaveAttribute("data-kind", "open");
  });

  test("closure request needs a reason and can be withdrawn", async ({ page }) => {
    await teacherWeek(page);
    await requestAndWithdrawClosure(page, tue, t0, `Doctor ${marker}`);
  });

  test("past slots cannot be opened", async ({ page }) => {
    test.skip(new Date().getHours() < 8, "No slot today has started yet");
    const today = isoDaysFromNow(0);
    await teacherWeek(page, today);
    const pastClosed = page.locator(`${SEL.cell}[data-date="${today}"][data-past="true"][data-status="closed"]`).first();
    test.skip((await pastClosed.count()) === 0, "No closed past slot today");
    const inspector = await selectCell(page, today, (await pastClosed.getAttribute("data-time"))!);
    await expect(inspector.locator('[data-testid="inspector-past-note"]')).toBeVisible();
    await expect(inspector.getByRole("button", { name: "Open slot", exact: true })).toHaveCount(0);
  });

  test("launch copies a classroom code with the existing notice", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await teacherWeek(page);
    const inspector = await selectCell(page, tue, t3);
    await inspector.getByRole("button", { name: "Launch Classroom" }).click();
    await expectNotice(page, new RegExp(`Classroom ${plan.codeRoom} is open`));
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(plan.codeRoom);
  });

  test("launch opens a link in a new tab without the opener or the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await teacherWeek(page);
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

  test("upcoming today lists only today's classes with Join", async ({ page }) => {
    const time = futureSlotToday();
    test.skip(!time, "Too late in the day for a future class today");
    const today = isoDaysFromNow(0);
    const created = await apiCall<ApiLesson>("/lessons", {
      method: "POST",
      token: seed!.adminToken,
      body: { teacherId: seed!.teacherId, studentId: seed!.studentId, date: today, time, title: TITLE, roomCode: plan.codeRoom },
    });
    test.skip(created.status === 409, "The teacher already has a lesson at that time today");
    expect(created.status).toBe(201);
    seed!.lessonIds.push(created.body.id);

    await signIn(page, "teacher@lumina.school");
    await nav(page, "Booking slots");
    const item = page.locator('[data-testid="upcoming-today-item"]').filter({ hasText: time! });
    await expect(item.first()).toBeVisible();
    await expect(item.first().getByRole("button", { name: "Join" })).toBeEnabled();
    await expect(page.locator('[data-testid="upcoming-today-empty"]')).toHaveCount(0);
  });

  test("cancel opens the request flow and never cancels in one click", async ({ page }, testInfo) => {
    await teacherWeek(page);
    const inspector = await selectCell(page, tue, t3);
    await inspector.getByRole("button", { name: "Cancel lesson" }).click();
    const modal = page.locator(".student-modal");
    await expect(modal.locator("form#teacher-cancel-form")).toBeVisible();
    await expect(modal.locator(".teacher-cancel-privacy-note")).toHaveText("The reason you pick is shown to the student and family once the school decides. Your comment stays with the school.");
    const send = page.locator('button[form="teacher-cancel-form"]');
    await expect(send).toBeDisabled();
    await modal.getByRole("button", { name: "Keep lesson" }).click();
    await expect(modal).toBeHidden();
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-status", "booked");

    await inspector.getByRole("button", { name: "Cancel lesson" }).click();
    await modal.locator("textarea").fill(`Family emergency ${marker}`);
    await modal.locator('input[type="file"]').setInputFiles(await writeFixture(testInfo, "evidence.png", pngBuffer()));
    await send.click();
    await expectNotice(page, /Cancellation request sent/i);
    await expect(inspector).toContainText("Cancellation awaiting manager approval");
    await expect(cellAt(page, tue, t3)).toHaveAttribute("data-status", "booked");
  });

  test("week navigation moves whole weeks and clears the selection", async ({ page }) => {
    await signIn(page, "teacher@lumina.school");
    await nav(page, "Booking slots");
    await expectWeekNavigation(page);
  });

  test("keyboard selection with a roving tab stop", async ({ page }) => {
    await teacherWeek(page);
    await expectKeyboardSelection(page, tue, wed, t0);
  });

  test("narrow width keeps the inspector reachable", async ({ page }) => {
    await teacherWeek(page);
    await expectNarrowReachable(page, tue, t0, "Request closure");
  });
});
