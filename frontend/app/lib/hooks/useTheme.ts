"use client";

import { useEffect } from "react";
import {
  applyResolvedTheme,
  applyThemePreference,
  readThemePreference,
  resolveTheme,
  type ThemePreference,
} from "../theme";

/**
 * Keep `<html data-theme>` in step with the signed-in user's preference.
 *
 * Call with no argument where only the boot cookie is known (login, manager
 * screens); call with the stored preference once preferences have loaded so the
 * server value wins and the boot cookie is refreshed. `system` also follows live
 * OS changes.
 */
export function useTheme(preference?: ThemePreference): void {
  useEffect(() => {
    const active = preference ?? readThemePreference();
    applyThemePreference(active, preference !== undefined);
    if (active !== "system" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyResolvedTheme(resolveTheme("system", media.matches));
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference]);
}
