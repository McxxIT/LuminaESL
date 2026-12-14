import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../support/auth";
import { nav, pngBuffer } from "../support/fixtures";

const SEEDED_NAME = "Lumina ESL";

async function saveName(page: Page, name: string): Promise<void> {
  await page.getByLabel("School name").fill(name);
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/settings") && response.request().method() === "PATCH",
  );
  await page.locator("form.settings-rules button[type=submit]").click();
  expect((await saved).status(), "settings PATCH").toBe(200);
  await expect(page.locator(".sidebar .brand-name")).toHaveText(name);
}

/**
 * API mode: an admin changes the school name and logo. The saved brand must
 * reach the sidebar, the page title, the public `/branding` metadata, and the
 * unauthenticated logo route. Normalizes the shared row first and restores it at
 * the end, so a previous failed run cannot leave the suite non-idempotent.
 */
test.describe("API mode branding", () => {
  test("admin renames the school and uploads/removes a logo", async ({ page }) => {
    await signIn(page, "admin@lumina.school");
    await nav(page, "Settings");
    // The admin's Settings landing page links through to the shared school rules.
    await page.getByRole("button", { name: "School rules", exact: true }).click();
    await expect(page.locator("form.settings-rules")).toBeVisible();

    // Normalize: no logo and the seeded name before the flow starts.
    if (await page.locator(".settings-logo-actions button", { hasText: "Remove" }).count()) {
      const removed = page.waitForResponse(
        (response) => response.url().endsWith("/settings/logo") && response.request().method() === "DELETE",
      );
      await page.locator(".settings-logo-actions button", { hasText: "Remove" }).click();
      expect((await removed).status(), "logo reset DELETE").toBe(200);
    }
    if ((await page.getByLabel("School name").inputValue()) !== SEEDED_NAME) {
      await saveName(page, SEEDED_NAME);
    }

    // Rename.
    await saveName(page, "Bright Path English");
    await expect(page.locator(".toast")).toContainText("School settings saved.");
    await expect(page).toHaveTitle("Bright Path English | School workspace");

    // The public metadata now carries the saved name.
    const beforeLogo = await page.request.get("/api/v1/branding");
    expect(beforeLogo.status()).toBe(200);
    expect((await beforeLogo.json()).schoolName).toBe("Bright Path English");

    // Upload a logo.
    const uploaded = page.waitForResponse(
      (response) => response.url().endsWith("/settings/logo") && response.request().method() === "POST",
    );
    await page.locator('.settings-logo input[type="file"]').setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: pngBuffer(),
    });
    expect((await uploaded).status(), "logo POST").toBe(200);
    await expect(page.locator(".settings-logo-preview")).toBeVisible();
    await expect(page.locator(".sidebar .brand-logo")).toBeVisible();

    // The unauthenticated route streams the same bytes with cache metadata.
    const metadata = await page.request.get("/api/v1/branding");
    expect(metadata.status()).toBe(200);
    expect(metadata.headers()["cache-control"]).toBe("public, max-age=300");
    const { logoUrl, logoUpdatedAt } = await metadata.json();
    expect(logoUrl).toBeTruthy();
    expect(logoUpdatedAt).toBeTruthy();
    const logo = await page.request.get(logoUrl);
    expect(logo.status()).toBe(200);
    expect(logo.headers()["content-type"]).toContain("image/png");
    expect(logo.headers()["cache-control"]).toBe("public, max-age=300");
    const etag = logo.headers()["etag"];
    expect(etag).toBeTruthy();
    expect(Buffer.from(await logo.body()).equals(pngBuffer())).toBe(true);

    const revalidated = await page.request.get(logoUrl, {
      headers: { "if-none-match": etag },
    });
    expect(revalidated.status(), "conditional logo GET").toBe(304);

    // Remove the logo: the letter mark returns and the public route 404s.
    const removed = page.waitForResponse(
      (response) => response.url().endsWith("/settings/logo") && response.request().method() === "DELETE",
    );
    await page.locator(".settings-logo-actions button", { hasText: "Remove" }).click();
    expect((await removed).status(), "logo DELETE").toBe(200);
    await expect(page.locator(".sidebar .brand-mark")).toBeVisible();
    await expect(page.locator(".sidebar .brand-logo")).toHaveCount(0);
    expect((await page.request.get("/api/v1/branding/logo")).status()).toBe(404);
    const cleared = await page.request.get("/api/v1/branding");
    expect(cleared.status()).toBe(200);
    expect((await cleared.json()).logoUrl).toBeNull();

    // Restore the seeded name.
    await saveName(page, SEEDED_NAME);
  });
});
