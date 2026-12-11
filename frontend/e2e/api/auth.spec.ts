import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { apiCall, apiLogin, archiveUser, createDisposableUser } from "../support/api";
import { signIn, signOut, waitForApi } from "../support/auth";
import { assertNoPageErrors, collectPageErrors, expectNotice, nav, runId } from "../support/fixtures";
import { ensurePreconditions } from "../support/preconditions";

/**
 * Login is the entry point of every other flow: these tests prove the browser
 * session is backed by the API (not the demo store) and that it ends cleanly.
 */
test.describe("API mode authentication", () => {
  test.beforeAll(async () => {
    await ensurePreconditions();
  });

  test("signs in through the API and bootstraps the school", async ({ page }) => {
    const pageErrors = collectPageErrors(page);

    const session = await signIn(page, "admin@lumina.school");
    expect(session.login, "POST /auth/login").toBe(200);
    expect(session.bootstrap, "GET /school/bootstrap").toBe(200);

    await expect(page.locator("button.nav-item", { hasText: "Curriculum" })).toBeVisible();
    await expect(page.locator(".auth-form")).toHaveCount(0);

    const storage = await page.evaluate(() => ({
      keys: Object.keys(window.localStorage),
      cookie: document.cookie,
    }));
    expect(
      storage.keys.filter((key) => /token|jwt|access/i.test(key)),
      "access tokens must not be readable by scripts",
    ).toEqual([]);
    expect(storage.cookie, "refresh cookie must stay httpOnly").not.toContain("refresh_token");

    assertNoPageErrors(pageErrors);
  });

  test("rejects a wrong password and keeps the login form", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="email"]').fill("admin@lumina.school");
    await page.locator('input[type="password"]').fill("definitely-not-the-password");
    await page.locator('button[type="submit"]').click();

    const alert = page.locator('[role="alert"]').first();
    await expect(alert).toBeVisible();
    await expect(alert).not.toHaveText(/^\s*$/);

    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator("button.nav-item")).toHaveCount(0);
  });

  test("signs out and does not resume the session after a reload", async ({ page }) => {
    const pageErrors = collectPageErrors(page);

    await signIn(page, "manager@lumina.school");
    const logoutStatus = await signOut(page);
    expect(logoutStatus, "POST /auth/logout").toBe(200);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator("button.nav-item")).toHaveCount(0);

    assertNoPageErrors(pageErrors);
  });
});

/**
 * Password lifecycle. Passwords are only ever changed through the emailed
 * single-use link, never in-app. Both tests run on a disposable manager created
 * through the admin API and archived in `finally`, so no seeded password changes.
 * The Playwright backend runs with AUTH_RATE_LIMIT_MAX=100000; any auth 429 here
 * means that override did not reach it.
 */
test.describe("API mode password lifecycle", () => {
  test.beforeAll(async () => {
    await ensurePreconditions();
  });

  async function disposableManager(label: string) {
    const marker = runId();
    const password = `E2e-start-${marker}`;
    const email = `e2e-${label}-${marker}@e2e.lumina.test`;
    const name = `E2E ${label} ${marker}`;
    const adminToken = await apiLogin("admin@lumina.school");
    const user = await createDisposableUser(adminToken, { name, email, password, role: "manager" });
    return { user, email, name, password, marker };
  }

  async function cleanUp(userId: string) {
    // Fresh admin login: an access token from the start of the test may have expired.
    const adminToken = await apiLogin("admin@lumina.school");
    await archiveUser(adminToken, userId);
  }

  test("emails a reset link that signs the account out everywhere", async ({ page, browser }) => {
    const pageErrors = collectPageErrors(page);
    const account = await disposableManager("pwreset");
    const nextPassword = `E2e-next-${account.marker}`;
    const limited: string[] = [];
    const track = (target: Page) =>
      target.on("response", (response) => {
        if (response.url().includes("/api/v1/") && response.status() === 429) limited.push(response.url());
      });
    track(page);

    let resetContext: BrowserContext | null = null;
    try {
      const session = await signIn(page, account.email, account.password);
      expect(session.login, "POST /auth/login").toBe(200);

      await nav(page, "Settings");
      await page.getByRole("tab", { name: /Security/i }).click();
      const card = page.getByTestId("password-reset-card");
      await expect(card).toBeVisible();
      await expect(card.locator('input[type="password"]'), "no in-app password form").toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Change password", level: 1 })).toHaveCount(0);

      const requested = waitForApi(page, "/auth/password-reset", "POST");
      await card.getByTestId("password-reset-button").click();
      const requestResponse = await requested;
      expect(requestResponse.status(), "POST /auth/password-reset").toBe(200);
      const outcome = (await requestResponse.json()) as { sent: boolean; mode: string; link?: string };
      expect(outcome.sent, "the server reports the send succeeded").toBe(true);
      // The API harness runs NODE_ENV=development with MAIL_MAILER=log, so the link is returned for the test.
      expect(outcome.link, "a non-production log mailer returns the link").toContain("/#reset-password=");
      await expect(card.getByTestId("password-reset-sent")).toContainText("Check your inbox");
      await expectNotice(page, "Reset link sent");

      resetContext = await browser.newContext();
      const resetPage = await resetContext.newPage();
      track(resetPage);
      const resetLink = outcome.link as string;

      await resetPage.goto(resetLink, { waitUntil: "domcontentloaded" });
      await expect(resetPage.getByRole("heading", { name: "Choose a new password", level: 1 })).toBeVisible();
      await expect(resetPage.locator('input[type="password"]')).toHaveCount(2);

      // Client-side policy error first: a short password never reaches the server.
      await resetPage.locator('input[type="password"]').first().fill("short");
      await resetPage.locator('input[type="password"]').nth(1).fill("short");
      await resetPage.locator('button[type="submit"]').click();
      await expect(resetPage.getByTestId("set-password-error")).toContainText("10 to 128 characters");

      await resetPage.locator('input[type="password"]').first().fill(nextPassword);
      await resetPage.locator('input[type="password"]').nth(1).fill(nextPassword);
      const confirmed = resetPage.waitForResponse(
        (response) => response.url().includes("/auth/password-reset/confirm") && response.request().method() === "POST",
      );
      await resetPage.locator('button[type="submit"]').click();
      expect((await confirmed).status(), "POST /auth/password-reset/confirm").toBe(204);
      await expect(resetPage.getByTestId("password-reset-success")).toContainText("Password updated");
      // The fragment is stripped before the request, so the token cannot leak through a copied URL.
      expect(resetPage.url(), "the token leaves the address bar").not.toContain("reset-password");

      // The reset revoked every refresh token, so the signed-in browser is back at the login screen.
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.locator('input[type="email"]')).toBeVisible();
      await expect(page.locator("button.nav-item")).toHaveCount(0);

      expect((await apiCall("/auth/login", { method: "POST", body: { email: account.email, password: account.password } })).status, "old password").toBe(401);
      expect((await apiCall("/auth/login", { method: "POST", body: { email: account.email, password: nextPassword } })).status, "new password").toBe(200);

      // A single-use token cannot be replayed from the same link.
      await resetPage.goto("about:blank");
      await resetPage.goto(resetLink, { waitUntil: "domcontentloaded" });
      const replayPassword = `E2e-replay-${account.marker}`;
      await resetPage.locator('input[type="password"]').first().fill(replayPassword);
      await resetPage.locator('input[type="password"]').nth(1).fill(replayPassword);
      await resetPage.locator('button[type="submit"]').click();
      await expect(resetPage.getByTestId("set-password-error")).toContainText("invalid or has expired");

      // Forgot-password answers identically for a known and an unknown address, and never returns a link.
      await page.getByRole("button", { name: "Forgot password?" }).click();
      const forgotForm = page.getByTestId("forgot-password-form");
      await expect(forgotForm).toBeVisible();
      const answers: string[] = [];
      for (const email of [`nobody-${account.marker}@e2e.lumina.test`, account.email]) {
        await forgotForm.locator('input[type="email"]').fill(email);
        const forgot = page.waitForResponse(
          (response) => response.url().includes("/auth/forgot-password") && response.request().method() === "POST",
        );
        await forgotForm.locator('button[type="submit"]').click();
        const response = await forgot;
        expect(response.status(), `POST /auth/forgot-password for ${email === account.email ? "a known" : "an unknown"} address`).toBe(202);
        answers.push(JSON.stringify(await response.json()));
        await expect(forgotForm.getByTestId("forgot-password-message")).toContainText("If an account exists");
      }
      expect(answers[0], "the same answer for both addresses").toBe(answers[1]);
      expect(answers.join(""), "the public answer never carries a link").not.toContain("reset-password");

      expect(limited, "no rate-limit hits").toEqual([]);
      assertNoPageErrors(pageErrors);
    } finally {
      await resetContext?.close();
      await cleanUp(account.user.id);
    }
  });

  test("lets an admin reset another account's password", async ({ page }) => {
    const pageErrors = collectPageErrors(page);
    const account = await disposableManager("pwreset");
    const resetPassword = `E2e-reset-${account.marker}`;
    const authLimited: string[] = [];
    page.on("response", (response) => {
      if (response.url().includes("/api/v1/") && response.status() === 429) authLimited.push(response.url());
    });

    try {
      await signIn(page, "admin@lumina.school");
      await nav(page, "Managers");
      const managerCard = page.locator("article.manager-card").filter({ hasText: account.name });
      await expect(managerCard).toBeVisible();
      await managerCard.locator('button:has-text("Reset password")').click();

      const modal = page.locator('[role="dialog"]').filter({ hasText: "RESET PASSWORD" });
      await expect(modal).toContainText("within 15 minutes");
      await modal.locator('input[name="new-password"]').fill(resetPassword);
      await modal.locator('input[name="confirm-password"]').fill(resetPassword);
      const reset = waitForApi(page, `/users/${account.user.id}/reset-password`, "POST");
      await page.locator('button[form="reset-password-form"]').click();
      const resetResponse = await reset;
      expect(resetResponse.status(), "POST /users/:id/reset-password").toBe(200);
      expect(JSON.stringify(await resetResponse.json())).not.toContain(resetPassword);
      await expectNotice(page, "password was reset");

      expect((await apiCall("/auth/login", { method: "POST", body: { email: account.email, password: account.password } })).status, "old password").toBe(401);
      expect((await apiCall("/auth/login", { method: "POST", body: { email: account.email, password: resetPassword } })).status, "new password").toBe(200);

      expect(authLimited, "no rate-limit hits").toEqual([]);
      assertNoPageErrors(pageErrors);
    } finally {
      await cleanUp(account.user.id);
    }
  });
});
