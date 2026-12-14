import { expect, test } from "@playwright/test";
import { nav, pngBuffer } from "../support/fixtures";

/**
 * Demo mode: the admin's school name and logo are browser-local. They must
 * update the sidebar and title, survive a reload, never touch the API, and the
 * logo must come back out cleanly.
 */
async function demoSignIn(page: import("@playwright/test").Page, email: string) {
  await page.goto("/");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("demo-pass");
  await page.locator('button[type="submit"]').click();
  await expect(page.locator("button.nav-item").first()).toBeVisible();
}

test.describe("Demo mode branding", () => {
  test("rename and logo are local, persist, and never call the API", async ({ page }) => {
    const apiCalls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/api/v1/")) apiCalls.push(request.url());
    });

    await demoSignIn(page, "admin@lumina.school");
    await nav(page, "Settings");
    await page.getByRole("button", { name: "School rules", exact: true }).click();
    await expect(page.locator("form.settings-rules")).toBeVisible();

    await page.getByLabel("School name").fill("Bright Path English");
    await page.locator("form.settings-rules button[type=submit]").click();
    await expect(page.locator(".toast")).toContainText("School settings saved.");
    await expect(page.locator(".sidebar .brand-name")).toHaveText("Bright Path English");
    await expect(page).toHaveTitle("Bright Path English | School workspace");

    await page.locator('.settings-logo input[type="file"]').setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: pngBuffer(),
    });
    await expect(page.locator(".settings-logo-preview")).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(page.locator(".sidebar .brand-logo")).toHaveAttribute("src", /^data:image\/png;base64,/);

    await page.reload();
    await expect(page.locator("button.nav-item").first()).toBeVisible();
    await expect(page.locator(".sidebar .brand-name")).toHaveText("Bright Path English");
    await expect(page.locator(".sidebar .brand-logo")).toBeVisible();
    await expect(page).toHaveTitle("Bright Path English | School workspace");

    await nav(page, "Settings");
    await page.getByRole("button", { name: "School rules", exact: true }).click();
    await page.locator(".settings-logo-actions button", { hasText: "Remove" }).click();
    await expect(page.locator(".toast")).toContainText("School logo removed.");
    await expect(page.locator(".sidebar .brand-mark")).toBeVisible();
    await expect(page.locator(".sidebar .brand-logo")).toHaveCount(0);

    expect(apiCalls, "demo branding must not call the API").toEqual([]);
  });
});
