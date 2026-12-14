import { expect, test } from "@playwright/test";
import { nav } from "../support/fixtures";

/**
 * Demo-mode Settings: the Appearance card must actually re-theme the app, keep
 * the choice across reloads, and follow the OS when System is selected. Demo
 * preferences live in the browser, so nothing here may call the API.
 */
async function demoSignIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("demo-pass");
  await page.locator('button[type="submit"]').click();
  await expect(page.locator("button.nav-item").first()).toBeVisible();
}

async function openSettings(page: import("@playwright/test").Page) {
  await nav(page, "Settings");
  await expect(page.locator(".theme-option").first()).toBeVisible();
}

async function chooseTheme(page: import("@playwright/test").Page, name: "Light" | "Dark" | "System") {
  await page.getByRole("radio", { name: new RegExp(`^${name}\\b`) }).click();
}

function themeOption(page: import("@playwright/test").Page, name: "Light" | "Dark" | "System") {
  return page.getByRole("radio", { name: new RegExp(`^${name}\\b`) });
}

async function saveSettings(page: import("@playwright/test").Page) {
  await page.locator(".page-heading-actions button", { hasText: "Save settings" }).click();
  await expect(page.locator(".toast")).toContainText("Settings saved.");
}

function bodyBackground(page: import("@playwright/test").Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

test.describe("Demo mode appearance", () => {
  test("dark theme applies instantly, persists across reload, and paints first", async ({ page }) => {
    const apiCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/")) apiCalls.push(request.url());
    });

    await demoSignIn(page, "student@lumina.school");
    await openSettings(page);

    await chooseTheme(page, "Dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBackground(page)).toBe("rgb(11, 18, 32)");

    await saveSettings(page);
    expect(await page.evaluate(() => document.cookie)).toContain("lumina-theme=dark");

    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    // The boot script sets the attribute before hydration, so first paint is dark.
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBackground(page)).toBe("rgb(11, 18, 32)");

    await openSettings(page);
    await expect(themeOption(page, "Dark")).toHaveAttribute("aria-checked", "true");
    expect(apiCalls, "demo theme must not call the API").toEqual([]);
  });

  test("system follows an emulated dark OS and live changes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await demoSignIn(page, "teacher@lumina.school");
    await openSettings(page);

    await chooseTheme(page, "System");
    await saveSettings(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("unsaved previews revert when settings are reset", async ({ page }) => {
    await demoSignIn(page, "student@lumina.school");
    await openSettings(page);

    await chooseTheme(page, "Dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await page.locator(".page-heading-actions button", { hasText: "Reset" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(themeOption(page, "Light")).toHaveAttribute("aria-checked", "true");
  });
});

function compactToggle(page: import("@playwright/test").Page) {
  return page.locator("label.toggle-row", { hasText: "Compact schedule" }).locator('input[type="checkbox"]');
}

function timezoneToggle(page: import("@playwright/test").Page) {
  return page.locator("label.toggle-row", { hasText: "Show my local timezone" }).locator('input[type="checkbox"]');
}

test.describe("Demo mode display preferences", () => {
  test("compact schedule and timezone label apply and persist", async ({ page }) => {
    await demoSignIn(page, "student@lumina.school");

    // Baseline: lesson rows are not compact and show the saved timezone (default on).
    await nav(page, "Lessons");
    const studentPage = page.locator(".role-workspace.student-page").first();
    await expect(studentPage).not.toHaveClass(/is-compact/);
    const firstTime = page.locator(".student-lesson-item .lesson-date-block span").first();
    await expect(firstTime).toContainText("UTC+8");

    // Turn compact on and the timezone label off, then save.
    await openSettings(page);
    await compactToggle(page).check();
    await timezoneToggle(page).uncheck();
    await saveSettings(page);

    // Lessons reflect both preferences immediately.
    await nav(page, "Lessons");
    await expect(studentPage).toHaveClass(/is-compact/);
    const compactTime = page.locator(".student-lesson-item .lesson-date-block span").first();
    await expect(compactTime).not.toContainText("UTC+8");
    await expect(compactTime).toHaveText(/^\d{2}:\d{2}–\d{2}:\d{2}$/);

    // Both survive a full reload (demo preferences live in the browser store).
    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await nav(page, "Lessons");
    await expect(page.locator(".role-workspace.student-page").first()).toHaveClass(/is-compact/);
    await expect(page.locator(".student-lesson-item .lesson-date-block span").first()).not.toContainText("UTC+8");
  });
});
