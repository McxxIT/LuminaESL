import { expect, type Locator, type Page } from "@playwright/test";
import { createSeedSchool } from "../../app/lib/school/seed";
import type { Lesson, SchoolData, SchoolRequest, SlotOpening } from "../../app/lib/school/types";
import { bookingSlotTimes } from "../../app/lib/scheduling";
import { weekDates, weekStartOf } from "../../app/lib/teacherWeek";
import { expectNotice, nav } from "./fixtures";
import { isoDaysFromNow } from "./flows";

/** Selectors pinned by the plan ("Pinned Markup & Selectors"); shared by the API and demo suites. */
export const SEL = {
  page: "section.teacher-week-page",
  grid: '[data-testid="teacher-week-grid"]',
  dayHeader: '[data-testid="teacher-week-day-header"]',
  timeHeader: '[data-testid="teacher-week-time"]',
  cell: '[data-testid="teacher-week-cell"]',
  inspector: '[data-testid="slot-inspector"]',
  weekRange: '[data-testid="week-range"]',
  legend: '[data-testid="week-legend"]',
  totalOpen: '[data-testid="week-total-open"]',
  totalBooked: '[data-testid="week-total-booked"]',
  upcoming: '[data-testid="upcoming-today"]',
  dateInput: 'input[aria-label="Booking slot date"]',
} as const;

export const SLOT_TIMES = bookingSlotTimes();

/** Layout of the seeded week: `days[n]` is the n-th day (Monday = 0) and `times` the slot times used. */
export type WeekPlan = {
  weekStart: string;
  days: string[];
  t: string[];
  codeRoom: string;
  linkRoom: string;
};

/** A run-unique far-future week and six consecutive slot times inside it (no 409 on a re-run). */
export function farWeek(seed = Math.random(), linkRoom = "http://localhost:3100/"): WeekPlan {
  const weeks = 8 + Math.floor(seed * 33);
  const weekStart = weekStartOf(isoDaysFromNow(weeks * 7));
  const base = Math.floor(((seed * 997) % 1) * (SLOT_TIMES.length - 6));
  return { weekStart, days: weekDates(weekStart), t: SLOT_TIMES.slice(base, base + 6), codeRoom: `TWS-${Math.floor(seed * 1e6)}`, linkRoom };
}

export function cellAt(page: Page, date: string, time: string): Locator {
  return page.locator(`${SEL.cell}[data-date="${date}"][data-time="${time}"]`);
}

export async function gotoWeekOf(page: Page, date: string): Promise<void> {
  await nav(page, "Booking slots");
  const input = page.locator(SEL.dateInput);
  await expect(input).toBeVisible();
  await input.fill(date);
  await input.blur();
  await expect(page.locator(`${SEL.dayHeader}[data-date="${date}"]`)).toBeVisible();
}

export async function selectCell(page: Page, date: string, time: string): Promise<Locator> {
  const cell = cellAt(page, date, time);
  await cell.click();
  await expect(cell).toHaveAttribute("aria-selected", "true");
  const inspector = page.locator(SEL.inspector);
  await expect(inspector).toHaveAttribute("data-date", date);
  await expect(inspector).toHaveAttribute("data-time", time);
  return inspector;
}

/** Header counts must equal the cells per day; the weekly totals must equal the header sums. */
export async function expectCountsConsistent(page: Page): Promise<{ open: number; booked: number }> {
  const headers = page.locator(SEL.dayHeader);
  await expect(headers).toHaveCount(7);
  let open = 0;
  let booked = 0;
  for (let index = 0; index < 7; index += 1) {
    const date = await headers.nth(index).getAttribute("data-date");
    const text = (await headers.nth(index).locator('[data-testid="day-counts"]').innerText()).replace(/\s+/g, " ");
    const match = /(\d+) OPEN · (\d+) BOOKED/.exec(text);
    expect(match, `counts text "${text}"`).not.toBeNull();
    const dayOpen = await page.locator(`${SEL.cell}[data-date="${date}"][data-status="open"]`).count();
    const dayBooked = await page.locator(`${SEL.cell}[data-date="${date}"][data-status="booked"]`).count();
    expect(Number(match![1])).toBe(dayOpen);
    expect(Number(match![2])).toBe(dayBooked);
    open += dayOpen;
    booked += dayBooked;
  }
  await expect(page.locator(SEL.totalOpen)).toHaveText(String(open));
  await expect(page.locator(SEL.totalBooked)).toHaveText(String(booked));
  return { open, booked };
}

/** Grid structure, rows unchanged, split layout, legend and the unchanged nav label. */
export async function expectWeeklyLayout(page: Page): Promise<void> {
  await expect(page.locator("button.nav-item").filter({ hasText: /^\s*Booking slots\s*$/ })).toBeVisible();
  await expect(page.locator(SEL.page)).toBeVisible();
  await expect(page.locator(SEL.dayHeader)).toHaveCount(7);
  const rows = page.locator(SEL.timeHeader);
  await expect(rows).toHaveCount(32);
  await expect(rows.first()).toHaveText("08:00");
  await expect(rows.last()).toHaveText("23:30");
  await expect(page.locator(SEL.cell)).toHaveCount(7 * 32);
  await expect(page.locator(SEL.legend)).toContainText("25-minute standardized 1:1 session length");
  await expect(page.locator(SEL.legend)).toContainText("5-minute administrative grace interval");
  const grid = await page.locator(SEL.grid).boundingBox();
  const inspector = await page.locator(SEL.inspector).boundingBox();
  if ((page.viewportSize()?.width ?? 0) >= 1000) {
    expect(inspector!.x, "inspector sits to the right of the grid").toBeGreaterThan(grid!.x);
  }
}

/** Opens the inline closure form, proves the 3-character rule, sends, then withdraws. */
export async function requestAndWithdrawClosure(page: Page, date: string, time: string, reason: string): Promise<void> {
  const inspector = await selectCell(page, date, time);
  await inspector.getByRole("button", { name: "Request closure", exact: true }).click();
  const textarea = inspector.locator('textarea[aria-label="Closure reason"]');
  const send = inspector.getByRole("button", { name: "Send for approval" });
  await textarea.fill("ab");
  await expect(send).toBeDisabled();
  await textarea.fill(reason);
  await send.click();
  await expectNotice(page, /sent to your manager/i);
  await expect(cellAt(page, date, time)).toHaveAttribute("data-kind", "pending");
  await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("PENDING");
  await inspector.getByRole("button", { name: "Withdraw", exact: true }).click();
  await expectNotice(page, /closure request withdrawn/i);
  await expect(cellAt(page, date, time)).toHaveAttribute("data-kind", "open");
}

/** Inline "Mark Completed" form; returns once the slot shows DONE / "Evaluation Logged". */
export async function completeViaInspector(page: Page, date: string, time: string, feedback: string): Promise<void> {
  const inspector = await selectCell(page, date, time);
  await inspector.getByRole("button", { name: "Mark Completed" }).click();
  const form = page.locator("form#inspector-complete-form");
  await form.locator('select[aria-label="Attendance"]').selectOption("attended");
  await form.locator('textarea[aria-label="Feedback"]').fill(feedback);
  await form.locator('textarea[aria-label="Homework"]').fill("Review the new vocabulary list.");
  await form.getByRole("button", { name: "Save report" }).click();
  await expectNotice(page, /marked complete/i);
  await expectCompleted(page, date, time);
}

export async function expectCompleted(page: Page, date: string, time: string): Promise<void> {
  await expect(cellAt(page, date, time)).toHaveAttribute("data-kind", "completed");
  await expect(cellAt(page, date, time)).toContainText("Evaluation Logged");
  const inspector = await selectCell(page, date, time);
  await expect(inspector.locator('[data-testid="inspector-status"]')).toHaveText("DONE");
  await expect(inspector).toContainText("Evaluation Logged");
}

/** Arrow keys move the roving tab stop; Enter selects. */
export async function expectKeyboardSelection(page: Page, date: string, nextDate: string, time: string): Promise<void> {
  const cell = cellAt(page, date, time);
  await cell.click();
  await cell.focus();
  await page.keyboard.press("ArrowRight");
  const next = cellAt(page, nextDate, time);
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("tabindex", "0");
  await expect(page.locator(`${SEL.cell}[tabindex="0"]`)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(next).toHaveAttribute("aria-selected", "true");
  await expect(cell).toHaveAttribute("aria-selected", "false");
  await expect(next).toHaveAttribute("aria-label", new RegExp(`${time} to \\d{2}:\\d{2}`));
}

/** Prev/next/today move whole weeks; counts and totals follow; selection outside the new week clears. */
export async function expectWeekNavigation(page: Page): Promise<void> {
  const range = page.locator(SEL.weekRange);
  const first = await page.locator(SEL.dayHeader).first().getAttribute("data-date");
  const before = await range.innerText();
  await page.locator(SEL.cell).first().click();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(range).not.toHaveText(before);
  const shifted = await page.locator(SEL.dayHeader).first().getAttribute("data-date");
  expect(daysBetween(first!, shifted!)).toBe(7);
  await expect(page.locator(SEL.inspector).locator('[data-testid="inspector-empty"]')).toBeVisible();
  await expectCountsConsistent(page);
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(range).toHaveText(before);
  await page.locator("button.teacher-week-today").click();
  await expect(page.locator(`${SEL.dayHeader}[data-date="${isoDaysFromNow(0)}"]`)).toHaveClass(/is-today/);
}

/** At 390px the selected slot's inspector is reachable and its buttons are not clipped. */
export async function expectNarrowReachable(page: Page, date: string, time: string, button: string): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  const inspector = await selectCell(page, date, time);
  await expect(inspector).toBeInViewport();
  const action = inspector.getByRole("button", { name: button, exact: true });
  await expect(action).toBeVisible();
  const box = await action.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
}

function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000);
}

/** First slot today that starts at least `leadMinutes` from now, or null late in the day. */
export function futureSlotToday(leadMinutes = 40): string | null {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes() + leadMinutes;
  return SLOT_TIMES.find((time) => {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m >= minutes;
  }) ?? null;
}

// Demo-mode seeding -------------------------------------------------------------------------

const TEACHER_EMAIL = "teacher@lumina.school";

/** Teacher Alex plus his first active student from the demo seed. */
function demoPeople(school: SchoolData) {
  const teacher = Object.values(school.collections.users).find((user) => user.email === TEACHER_EMAIL)!;
  const enrollment = Object.values(school.collections.enrollments).find((item) => item.teacherId === teacher.id && item.status === "active")!;
  return { teacher, enrollment, student: school.collections.users[enrollment.studentId] };
}

/**
 * Demo school with one slot of each state in `plan`'s week:
 * Tue t0 open, t1 pending closure, t2 approved closure (closed-approved), t3 booked (code room),
 * t4 booked (link room), t5 completed; Wed t0 booked (for the complete flow).
 * `today` optionally clears Alex's lessons today and adds one at that time.
 */
export function demoWeekSchool(plan: WeekPlan, options: { today?: string | null; clearToday?: boolean } = {}) {
  const school = createSeedSchool();
  const { teacher, enrollment, student } = demoPeople(school);
  const now = new Date().toISOString();
  const [, tue, wed] = plan.days;
  const lessons = school.collections.lessons as Record<string, Lesson>;
  const openings = school.collections.slotOpenings as Record<string, SlotOpening>;
  const requests = school.collections.requests as Record<string, SchoolRequest>;

  const addLesson = (id: string, date: string, time: string, status: Lesson["status"], roomCode?: string) => {
    const end = SLOT_TIMES.includes(time) ? addMinutesTo(time, 25) : time;
    lessons[id] = { id, enrollmentId: enrollment.id, teacherId: teacher.id, studentId: student.id, date, time, endTime: end, title: "Conversation practice", focus: ["Speaking", "Fluency"], status, roomCode, notes: "Focus on past tense storytelling.", attendance: status === "completed" ? "attended" : undefined, feedback: status === "completed" ? "Great progress." : undefined, createdBy: teacher.id, createdAt: now };
  };
  const addOpening = (id: string, date: string, time: string) => { openings[id] = { id, teacherId: teacher.id, date, time, openedAt: now, openedBy: teacher.id }; };
  const addClosure = (id: string, date: string, time: string, status: "pending" | "approved") => {
    requests[id] = { id, type: "slot-closure", teacherId: teacher.id, date, time, reason: "Doctor appointment", status, requestedAt: now, requestedBy: teacher.id, ...(status === "approved" ? { reviewedBy: teacher.id, reviewedAt: now } : {}) };
  };

  addOpening("tws-open", tue, plan.t[0]);
  addOpening("tws-pending-open", tue, plan.t[1]);
  addClosure("tws-pending", tue, plan.t[1], "pending");
  addClosure("tws-approved", tue, plan.t[2], "approved");
  addLesson("tws-booked-code", tue, plan.t[3], "scheduled", plan.codeRoom);
  addLesson("tws-booked-link", tue, plan.t[4], "scheduled", plan.linkRoom);
  addLesson("tws-completed", tue, plan.t[5], "completed", plan.codeRoom);
  addLesson("tws-complete-me", wed, plan.t[0], "scheduled", plan.codeRoom);

  const today = isoDaysFromNow(0);
  if (options.clearToday || options.today) {
    for (const lesson of Object.values(lessons)) {
      if (lesson.teacherId === teacher.id && lesson.date === today) delete lessons[lesson.id];
    }
  }
  if (options.today) addLesson("tws-today", today, options.today, "scheduled", plan.codeRoom);

  return { raw: JSON.stringify(school), studentName: student.name };
}

function addMinutesTo(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Seeds `lumina-school:v1` once per tab (sessionStorage guard keeps reloads from re-seeding). */
export async function seedDemoSchool(page: Page, raw: string): Promise<void> {
  await page.addInitScript((value) => {
    if (window.sessionStorage.getItem("tws-seeded")) return;
    window.localStorage.setItem("lumina-school:v1", value);
    window.sessionStorage.setItem("tws-seeded", "1");
  }, raw);
}

export async function demoSignInTeacher(page: Page): Promise<void> {
  await page.goto("/");
  await page.locator('input[type="email"]').fill(TEACHER_EMAIL);
  await page.locator('input[type="password"]').fill("demo-pass");
  await page.locator('button[type="submit"]').click();
  await expect(page.locator("button.nav-item").first()).toBeVisible();
}
