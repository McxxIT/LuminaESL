import { expect, test } from "@playwright/test";
import { apiCall, creditBalance, setCreditBalance, type ApiLesson } from "../support/api";
import { signIn } from "../support/auth";
import { assertNoPageErrors, collectPageErrors, nav, runId } from "../support/fixtures";
import { isoDaysFromNow } from "../support/flows";
import { ensurePreconditions } from "../support/preconditions";
import { SEL, cellAt } from "../support/teacher-week";

/**
 * Manager Schedule in API mode: the teacher weekly grid for the selected teacher, the team
 * summary strip, a lesson the spec books itself shown in the manager inspector with manager
 * actions only, the pre-filled book modal from an open slot, and the 390px layout.
 * The spec cancels its lesson and restores the student's credits.
 */
const TEACHER_ONLY = ["Open slot", "Request closure", "Complete", "Request cancellation"];

test.describe("API mode manager weekly schedule", () => {
  test.beforeAll(async () => {
    await ensurePreconditions();
  });

  test("grid, summary strip, teacher switch and manager-only inspector", async ({ page }) => {
    const { adminToken, teacher, student } = await ensurePreconditions();
    const pageErrors = collectPageErrors(page);
    const title = `Manager week ${runId()}`;
    const startingBalance = await creditBalance(adminToken, student.id);
    await setCreditBalance(adminToken, student.id, Math.max(startingBalance, 5));

    let lessonId: string | undefined;
    try {
      const date = isoDaysFromNow(9);
      let time = "";
      for (const candidate of ["20:30", "21:00", "21:30", "20:00", "19:30", "19:00"]) {
        const created = await apiCall<ApiLesson>("/lessons", {
          method: "POST",
          token: adminToken,
          body: { teacherId: teacher.id, studentId: student.id, date, time: candidate, title },
        });
        if (created.status === 201) {
          lessonId = created.body.id;
          time = candidate;
          break;
        }
        expect(created.status, `schedule lesson at ${candidate}`).toBe(409);
      }
      expect(lessonId, "the spec needs a free slot").toBeTruthy();

      await signIn(page, "manager@lumina.school");
      await nav(page, "Schedule");
      await expect(page.locator(SEL.grid)).toBeVisible();
      await expect(page.getByTestId("manager-week-summary")).toContainText("Team this week:");

      const teacherSelect = page.locator('select[aria-label="Teacher"]');
      await teacherSelect.selectOption({ label: teacher.name });
      const input = page.locator('input[aria-label="Schedule date"]');
      await input.fill(date);
      await input.blur();
      const cell = cellAt(page, date, time);
      await expect(cell).toHaveAttribute("data-status", "booked");
      await cell.click();

      const inspector = page.getByTestId("manager-slot-inspector");
      await expect(inspector).toContainText(student.name);
      await expect(inspector.locator('button:has-text("Change plan")')).toBeVisible();
      await expect(inspector.locator('button:has-text("Materials")')).toBeVisible();
      for (const label of TEACHER_ONLY) await expect(page.locator(`${SEL.page} button:has-text("${label}")`)).toHaveCount(0);

      // Another teacher on the team shows different cells and clears the selection.
      const other = (await teacherSelect.locator("option").allInnerTexts()).find((name) => !name.startsWith(teacher.name));
      if (other) {
        await teacherSelect.selectOption({ label: other });
        await expect(page.getByTestId("inspector-empty")).toBeVisible();
        await expect(cell).not.toHaveAttribute("data-kind", "booked");
        await teacherSelect.selectOption({ label: teacher.name });
      }

      // A future open slot (if the teacher has one this week) opens the pre-filled book modal.
      const open = page.locator(`${SEL.cell}[data-kind="open"][data-past="false"]`).first();
      if (await open.count()) {
        const openDate = await open.getAttribute("data-date");
        await open.click();
        await inspector.locator('button:has-text("Book for a student")').click();
        const form = page.locator("#book-behalf-form");
        await expect(form).toBeVisible();
        await expect(form.locator('label:has-text("Teacher") select option:checked')).toHaveText(teacher.name);
        await expect(form.locator('input[type="date"]')).toHaveValue(openDate ?? "");
        await page.locator('.modal-footer button:has-text("Cancel")').click();
        await expect(page.locator(".modal-backdrop")).toHaveCount(0);
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator(SEL.grid)).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "page must not scroll horizontally at 390px").toBeLessThanOrEqual(1);

      assertNoPageErrors(pageErrors);
    } finally {
      if (lessonId) await apiCall(`/lessons/${lessonId}`, { method: "PATCH", token: adminToken, body: { status: "cancelled" } });
      await setCreditBalance(adminToken, student.id, startingBalance);
    }
  });
});
