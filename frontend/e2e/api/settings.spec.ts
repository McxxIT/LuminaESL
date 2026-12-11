import { expect, test } from "@playwright/test";
import { signIn, signOut } from "../support/auth";
import { nav } from "../support/fixtures";

/**
 * API mode: the theme is a server preference. Saving Dark must paint dark
 * immediately, survive a reload (boot cookie + server row), and come back after
 * signing out and in again. Restores light at the end so the shared dev row is
 * left at its default.
 */
test.describe("API mode appearance", () => {
  test("saved theme survives reload and a new session", async ({ page }) => {
    await signIn(page, "student@lumina.school");
    await nav(page, "Settings");
    await expect(page.getByRole("radiogroup", { name: "Color theme" })).toBeVisible();

    await page.getByRole("radio", { name: /^Dark\b/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const saved = page.waitForResponse(
      (response) => response.url().includes("/preferences") && response.request().method() === "PATCH",
    );
    await page.locator(".page-heading-actions button", { hasText: "Save settings" }).click();
    expect((await saved).status(), "preferences PATCH").toBe(200);
    await expect(page.locator(".toast")).toContainText("Settings saved.");
    expect(await page.evaluate(() => document.cookie)).toContain("lumina-theme=dark");

    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await signOut(page);
    await signIn(page, "student@lumina.school");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await nav(page, "Settings");
    await expect(page.getByRole("radio", { name: /^Dark\b/ })).toHaveAttribute("aria-checked", "true");

    // Leave the shared row at the seeded default.
    await page.getByRole("radio", { name: /^Light\b/ }).click();
    const restored = page.waitForResponse(
      (response) => response.url().includes("/preferences") && response.request().method() === "PATCH",
    );
    await page.locator(".page-heading-actions button", { hasText: "Save settings" }).click();
    expect((await restored).status()).toBe(200);
  });
});
