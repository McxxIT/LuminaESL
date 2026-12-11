/**
 * Theme preference and first-paint boot.
 *
 * The preference lives in `SchoolPreferences.theme` (server-owned in API mode).
 * A small `lumina-theme` cookie mirrors it so the server can paint the right
 * `data-theme` before hydration without making every page request-dynamic.
 */

export const THEME_COOKIE = "lumina-theme";
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const THEMES: readonly ThemePreference[] = ["light", "dark", "system"];

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/**
 * Collapse a preference into the theme that actually renders. Anything that is
 * not a stored preference (missing cookie, future value) behaves as `light`.
 */
export function resolveTheme(
  preference: unknown,
  systemPrefersDark: boolean,
): ResolvedTheme {
  const safe = isThemePreference(preference) ? preference : "light";
  if (safe === "system") return systemPrefersDark ? "dark" : "light";
  return safe;
}

/** Read the preference out of a raw `document.cookie`/`Cookie` header string. */
export function parseThemeCookie(cookie: string | null | undefined): ThemePreference {
  if (!cookie) return "light";
  for (const part of cookie.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== THEME_COOKIE) continue;
    let value: string;
    try {
      value = decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return "light";
    }
    return isThemePreference(value) ? value : "light";
  }
  return "light";
}

function browserDocuments(): Document | null {
  return typeof document === "undefined" ? null : document;
}

export function readThemePreference(): ThemePreference {
  const doc = browserDocuments();
  return parseThemeCookie(doc?.cookie);
}

export function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyResolvedTheme(resolved: ResolvedTheme): void {
  browserDocuments()?.documentElement.setAttribute("data-theme", resolved);
}

export function writeThemePreference(preference: ThemePreference): void {
  const doc = browserDocuments();
  if (!doc) return;
  doc.cookie = `${THEME_COOKIE}=${preference}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/**
 * Resolve and paint a preference. `persist` writes the boot cookie; Settings
 * previews deliberately leave it alone until the preference is saved.
 */
export function applyThemePreference(
  preference: ThemePreference,
  persist = false,
): ResolvedTheme {
  const resolved = resolveTheme(preference, systemPrefersDark());
  applyResolvedTheme(resolved);
  if (persist) writeThemePreference(preference);
  return resolved;
}

/**
 * Blocking `<head>` script. It runs before the first paint so a saved dark
 * theme never flashes light, and it resolves `system` against the OS setting.
 * Kept as a string so the server can inline it without a client component.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var match=document.cookie.match(/(?:^|;\\s*)${THEME_COOKIE}=(light|dark|system)/);var preference=match?match[1]:"light";var dark=typeof window.matchMedia==="function"&&window.matchMedia("(prefers-color-scheme: dark)").matches;var resolved=preference==="system"?(dark?"dark":"light"):preference;document.documentElement.setAttribute("data-theme",resolved);}catch(error){}})();`;
