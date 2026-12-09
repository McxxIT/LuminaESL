import { expect, test } from "@playwright/test";
import { signIn, waitForApi } from "../support/auth";
import { assertNoPageErrors, collectPageErrors } from "../support/fixtures";
import { ensurePreconditions } from "../support/preconditions";

const TEACHER = "teacher@lumina.school";

type GoogleStatus = {
  configured: boolean;
  scope: "school" | "teacher";
  connected: boolean;
  accountEmail: string | null;
  connectedAt: string | null;
  schoolManaged: boolean;
};

function googleStatus(overrides: Partial<GoogleStatus> = {}): GoogleStatus {
  return {
    configured: true,
    scope: "teacher",
    connected: false,
    accountEmail: null,
    connectedAt: null,
    schoolManaged: false,
    ...overrides,
  };
}

/**
 * The one-time Google Calendar nudge is frontend-only: the backend status is
 * mocked here so the test does not depend on real OAuth configuration.
 */
test.describe("API mode Google Calendar prompt", () => {
  test.beforeAll(async () => {
    await ensurePreconditions();
  });

  test("prompts once after the first teacher sign-in and remembers 'Not now'", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    await page.route("**/auth/google/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(googleStatus()),
      }),
    );

    const status = waitForApi(page, "/auth/google/status");
    await signIn(page, TEACHER);
    await status;

    const dialog = page.locator('[role="dialog"]').filter({ hasText: "Turn on Google Meet links" });
    await expect(dialog).toBeVisible();
    await dialog.locator('button:has-text("Not now")').click();
    await expect(dialog).toBeHidden();

    const markers = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((key) => key.startsWith("lumina-google-prompt:")),
    );
    expect(markers, "the skip marker is persisted for this teacher").toHaveLength(1);

    // A reload must not nag again.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await expect(dialog).toHaveCount(0);

    assertNoPageErrors(pageErrors);
  });

  test("does not prompt when the school account manages Google Meet", async ({ page }) => {
    await page.route("**/auth/google/status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(googleStatus({ schoolManaged: true })),
      }),
    );

    const status = waitForApi(page, "/auth/google/status");
    await signIn(page, TEACHER);
    await status;

    // Give the resolved status a beat to render, then prove no prompt appeared.
    await page.waitForTimeout(500);
    await expect(
      page.locator('[role="dialog"]').filter({ hasText: "Turn on Google Meet links" }),
    ).toHaveCount(0);
  });
});
