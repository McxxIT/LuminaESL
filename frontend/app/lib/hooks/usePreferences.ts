"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isApiDataMode } from "../auth/mode";
import { usePersonalValue } from "./usePersonalValue";
import { useSchoolData } from "./useSchool";
import {
  DEFAULT_SCHOOL_PREFERENCES,
  localPreferencesKey,
  normalizeSchoolPreferences,
  preferencesMigrationKey,
  readLegacyPreferences,
} from "../school/preferences";
import { savePreferencesToApi } from "../school/services/preferences";
import type { ServiceResult } from "../school/services/result";
import { applySchoolPreferences } from "../school/store";
import type { SchoolPreferences } from "../school/types";

export type PreferencesOptions = {
  accountEmail: string;
  role: "student" | "teacher";
};

export type PreferencesController = {
  preferences: SchoolPreferences;
  /** Null until the server row exists; drives the one-time legacy migration. */
  updatedAt: string | null;
  saving: boolean;
  error: string | null;
  update: (patch: Partial<SchoolPreferences>) => Promise<ServiceResult<SchoolPreferences>>;
  /** Demo-mode reset. API mode is a no-op (the server owns the row). */
  reset: () => void;
};

/**
 * Read and write the signed-in user's preferences.
 *
 * - API mode: hydrated from `/school/bootstrap`, saved with `PATCH /preferences`
 *   and applied optimistically so switches respond immediately.
 * - Demo mode: a per-account browser key, seeded once from the legacy
 *   `lumina-student-workspace:<email>` / teacher key.
 */
export function usePreferences({
  accountEmail,
  role,
}: PreferencesOptions): PreferencesController {
  const api = isApiDataMode();
  const data = useSchoolData();
  const legacy = useMemo(
    () => readLegacyPreferences(accountEmail, role),
    [accountEmail, role],
  );
  const [local, setLocal] = usePersonalValue<SchoolPreferences>(
    localPreferencesKey(accountEmail),
    legacy ?? DEFAULT_SCHOOL_PREFERENCES,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preferences = api ? data.preferences : local;

  const update = useCallback(
    async (
      patch: Partial<SchoolPreferences>,
    ): Promise<ServiceResult<SchoolPreferences>> => {
      const current = api ? data.preferences : local;
      const optimistic = normalizeSchoolPreferences({ ...current, ...patch });
      if (api) applySchoolPreferences(optimistic);
      else setLocal(optimistic);

      if (!api) return { ok: true, value: optimistic };

      setSaving(true);
      setError(null);
      const result = await Promise.resolve(savePreferencesToApi(patch));
      setSaving(false);
      if (!result.ok) {
        applySchoolPreferences(current);
        setError(result.error);
        return result;
      }
      const saved = normalizeSchoolPreferences(result.value.preferences);
      applySchoolPreferences(saved, result.value.updatedAt);
      return { ok: true, value: saved };
    },
    [api, data.preferences, local, setLocal],
  );

  const reset = useCallback(() => {
    if (api) {
      console.warn("Lumina: preference reset ignored in API mode.");
      return;
    }
    setLocal({ ...DEFAULT_SCHOOL_PREFERENCES });
  }, [api, setLocal]);

  // One-time push of settings this browser saved before preferences moved to
  // the server. Only runs when the account has no server row yet.
  const migrationAttempted = useRef(false);
  useEffect(() => {
    if (!api || data.seededAt === "" || data.preferencesUpdatedAt) return;
    if (migrationAttempted.current) return;
    migrationAttempted.current = true;

    const marker = preferencesMigrationKey(accountEmail);
    try {
      if (window.localStorage.getItem(marker)) return;
    } catch {
      return;
    }
    if (!legacy) return;

    try {
      window.localStorage.setItem(marker, new Date().toISOString());
    } catch {
      // Without the marker the migration may retry next load; harmless because
      // the server row is set after the first success.
    }

    void Promise.resolve(savePreferencesToApi(legacy)).then((result) => {
      if (result.ok) {
        applySchoolPreferences(
          normalizeSchoolPreferences(result.value.preferences),
          result.value.updatedAt,
        );
        return;
      }
      try {
        window.localStorage.removeItem(marker);
      } catch {
        // Best effort: a failed migration is retried on the next load.
      }
    });
  }, [
    api,
    accountEmail,
    data.preferencesUpdatedAt,
    data.seededAt,
    legacy,
  ]);

  return {
    preferences,
    updatedAt: api ? data.preferencesUpdatedAt ?? null : null,
    saving,
    error,
    update,
    reset,
  };
}
