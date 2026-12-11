import { describe, expect, test } from "vitest";
import {
  isThemePreference,
  parseThemeCookie,
  resolveTheme,
  THEME_BOOT_SCRIPT,
  THEME_COOKIE,
} from "@/app/lib/theme";

describe("resolveTheme", () => {
  test("honours an explicit light or dark preference", () => {
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
  });

  test("follows the system setting for system", () => {
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
  });

  test("falls back to light for a missing or unknown preference", () => {
    for (const input of [undefined, null, "", "sepia", 42, {}]) {
      expect(resolveTheme(input, true)).toBe("light");
    }
  });
});

describe("isThemePreference", () => {
  test("accepts only the three stored values", () => {
    expect(["light", "dark", "system"].every(isThemePreference)).toBe(true);
    expect(isThemePreference("Light")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });
});

describe("parseThemeCookie", () => {
  test("reads the preference from a cookie string", () => {
    expect(parseThemeCookie(`${THEME_COOKIE}=dark`)).toBe("dark");
    expect(parseThemeCookie(`session=abc; ${THEME_COOKIE}=system; other=1`)).toBe("system");
    expect(parseThemeCookie(` ${THEME_COOKIE}=light `)).toBe("light");
  });

  test("defaults to light when absent, empty, or invalid", () => {
    expect(parseThemeCookie(undefined)).toBe("light");
    expect(parseThemeCookie("")).toBe("light");
    expect(parseThemeCookie("session=abc")).toBe("light");
    expect(parseThemeCookie(`${THEME_COOKIE}=sepia`)).toBe("light");
    expect(parseThemeCookie(`${THEME_COOKIE}=%E0%A4%A`)).toBe("light");
  });

  test("does not match a cookie whose name merely ends with the theme name", () => {
    expect(parseThemeCookie("my-lumina-theme=dark")).toBe("light");
  });
});

describe("boot script", () => {
  test("reads the boot cookie and resolves system before paint", () => {
    expect(THEME_BOOT_SCRIPT).toContain(THEME_COOKIE);
    expect(THEME_BOOT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_BOOT_SCRIPT).toContain('setAttribute("data-theme"');
    expect(THEME_BOOT_SCRIPT).toContain('"light"');
  });
});
