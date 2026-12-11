import { z } from "zod";

/**
 * Per-user workspace preferences. One row per user in `user_preferences`,
 * stored as a single `jsonb` object so every later phase can add a preference
 * without another migration. Keep this schema in sync with
 * `frontend/app/lib/school/preferences.ts` (`normalizeSchoolPreferences`).
 */

export const PREFERENCE_THEMES = ["light", "dark", "system"] as const;
export const PREFERENCE_LANGUAGES = [
  "English",
  "Spanish",
  "Japanese",
  "Korean",
] as const;
export const PREFERENCE_BUFFER_MINUTES = ["0", "15", "30"] as const;

export const DEFAULT_PREFERENCES = {
  theme: "light",
  compactSchedule: false,
  showLocalTimezone: true,
  emailNotifications: true,
  lessonReminders: true,
  newBookingAlerts: true,
  weeklySummary: true,
  productUpdates: false,
  autoJoinReminder: true,
  autoAcceptBookings: false,
  studentMessages: true,
  bufferMinutes: "15",
  defaultDuration: "25",
  language: "English",
} as const;

const booleanPreference = (fallback: boolean) => z.boolean().catch(fallback);

/**
 * Every field has a `catch` fallback, so an unknown or corrupt stored value
 * degrades to the default instead of failing the whole read.
 */
const preferencesObject = z
  .object({
    theme: z.enum(PREFERENCE_THEMES).catch(DEFAULT_PREFERENCES.theme),
    compactSchedule: booleanPreference(DEFAULT_PREFERENCES.compactSchedule),
    showLocalTimezone: booleanPreference(DEFAULT_PREFERENCES.showLocalTimezone),
    emailNotifications: booleanPreference(DEFAULT_PREFERENCES.emailNotifications),
    lessonReminders: booleanPreference(DEFAULT_PREFERENCES.lessonReminders),
    newBookingAlerts: booleanPreference(DEFAULT_PREFERENCES.newBookingAlerts),
    weeklySummary: booleanPreference(DEFAULT_PREFERENCES.weeklySummary),
    productUpdates: booleanPreference(DEFAULT_PREFERENCES.productUpdates),
    autoJoinReminder: booleanPreference(DEFAULT_PREFERENCES.autoJoinReminder),
    autoAcceptBookings: booleanPreference(DEFAULT_PREFERENCES.autoAcceptBookings),
    studentMessages: booleanPreference(DEFAULT_PREFERENCES.studentMessages),
    bufferMinutes: z
      .enum(PREFERENCE_BUFFER_MINUTES)
      .catch(DEFAULT_PREFERENCES.bufferMinutes),
    defaultDuration: z.literal("25").catch("25"),
    language: z
      .enum(PREFERENCE_LANGUAGES)
      .catch(DEFAULT_PREFERENCES.language),
  })
  .strip();

export type UserPreferences = z.infer<typeof preferencesObject>;

/** Rejects unknown keys so a typo cannot silently widen the stored object. */
export const preferencesPatchSchema = z
  .object({
    theme: z.enum(PREFERENCE_THEMES).optional(),
    compactSchedule: z.boolean().optional(),
    showLocalTimezone: z.boolean().optional(),
    emailNotifications: z.boolean().optional(),
    lessonReminders: z.boolean().optional(),
    newBookingAlerts: z.boolean().optional(),
    weeklySummary: z.boolean().optional(),
    productUpdates: z.boolean().optional(),
    autoJoinReminder: z.boolean().optional(),
    autoAcceptBookings: z.boolean().optional(),
    studentMessages: z.boolean().optional(),
    bufferMinutes: z.enum(PREFERENCE_BUFFER_MINUTES).optional(),
    defaultDuration: z.literal("25").optional(),
    language: z.enum(PREFERENCE_LANGUAGES).optional(),
  })
  .strict();

export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

/** Normalize any stored or incoming object into a complete preference set. */
export function normalizePreferences(input: unknown): UserPreferences {
  const candidate =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? input
      : {};
  return preferencesObject.parse(candidate);
}

/** Merge a partial patch over already-normalized preferences. */
export function mergePreferences(
  current: UserPreferences,
  patch: PreferencesPatch,
): UserPreferences {
  return normalizePreferences({ ...current, ...patch });
}
