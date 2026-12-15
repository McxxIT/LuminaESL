"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { isApiDataMode } from "../auth/mode";
import { DEFAULT_SCHOOL_NAME } from "../branding";
import { fetchPublicBranding, type PublicBranding } from "../school/api/branding";
import { getSchoolSnapshot, getServerSchoolSnapshot, subscribeSchool } from "../school/store";

export type Branding = {
  schoolName: string;
  logoUrl: string | null;
};

/**
 * Brand name and logo for screens that render before a school bootstrap exists
 * (sign-in, set-password, session restore).
 *
 * - Demo/local mode reads the browser store, so a rename is instant and offline.
 * - API mode fetches the public `/branding` route on mount; it needs no session and
 *   falls back to the shared default if the API is unreachable.
 */
export function usePublicBranding(): Branding {
  const settings = useSyncExternalStore(subscribeSchool, getSchoolSnapshot, getServerSchoolSnapshot).settings;
  const [fetched, setFetched] = useState<PublicBranding | null>(null);

  useEffect(() => {
    if (!isApiDataMode()) return;
    let cancelled = false;
    fetchPublicBranding()
      .then((value) => {
        // `null` means the route is absent (an older backend): keep the defaults.
        if (!cancelled && value) setFetched(value);
      })
      .catch((error) => console.warn("Branding: public metadata failed.", error));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!isApiDataMode()) {
    return {
      schoolName: settings.schoolName?.trim() || DEFAULT_SCHOOL_NAME,
      logoUrl: settings.logoUrl ?? null,
    };
  }

  return {
    schoolName: fetched?.schoolName?.trim() || DEFAULT_SCHOOL_NAME,
    logoUrl: fetched?.logoUrl ?? null,
  };
}
