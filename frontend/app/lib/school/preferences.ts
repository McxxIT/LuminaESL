import type { SchoolPreferences } from "./types";
import type { StudentSettings as StudentSettingsView } from "../types";
import type { TeacherSettings as TeacherSettingsView } from "../types";

/**
 * Shared preference rules. This mirrors `backend/src/lib/preferences.ts`
 * (`normalizePreferences`); a contract test keeps the key sets equal.
 */

export const DEFAULT_SCHOOL_PREFERENCES: SchoolPreferences = {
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
};

const THEMES = ["light", "dark", "system"] as const;
const LANGUAGES = ["English", "Spanish", "Japanese", "Korean"] as const;
const BUFFER_MINUTES = ["0", "15", "30"] as const;

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/** Sanitize any stored payload into a complete preference set. */
export function normalizeSchoolPreferences(input: unknown): SchoolPreferences {
  const raw =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const d = DEFAULT_SCHOOL_PREFERENCES;
  return {
    theme: oneOf(raw.theme, THEMES, d.theme),
    compactSchedule: bool(raw.compactSchedule, d.compactSchedule),
    showLocalTimezone: bool(raw.showLocalTimezone, d.showLocalTimezone),
    emailNotifications: bool(raw.emailNotifications, d.emailNotifications),
    lessonReminders: bool(raw.lessonReminders, d.lessonReminders),
    newBookingAlerts: bool(raw.newBookingAlerts, d.newBookingAlerts),
    weeklySummary: bool(raw.weeklySummary, d.weeklySummary),
    productUpdates: bool(raw.productUpdates, d.productUpdates),
    autoJoinReminder: bool(raw.autoJoinReminder, d.autoJoinReminder),
    autoAcceptBookings: bool(raw.autoAcceptBookings, d.autoAcceptBookings),
    studentMessages: bool(raw.studentMessages, d.studentMessages),
    bufferMinutes: oneOf(raw.bufferMinutes, BUFFER_MINUTES, d.bufferMinutes),
    defaultDuration: "25",
    language: oneOf(raw.language, LANGUAGES, d.language),
  };
}

export function studentSettingsFromPreferences(
  preferences: SchoolPreferences,
): StudentSettingsView {
  return {
    emailNotifications: preferences.emailNotifications,
    lessonReminders: preferences.lessonReminders,
    weeklySummary: preferences.weeklySummary,
    productUpdates: preferences.productUpdates,
    autoJoinReminder: preferences.autoJoinReminder,
    compactSchedule: preferences.compactSchedule,
    showLocalTimezone: preferences.showLocalTimezone,
    defaultDuration: preferences.defaultDuration,
    language: preferences.language,
    theme: preferences.theme,
  };
}

export function teacherSettingsFromPreferences(
  preferences: SchoolPreferences,
): TeacherSettingsView {
  return {
    emailNotifications: preferences.emailNotifications,
    lessonReminders: preferences.lessonReminders,
    newBookingAlerts: preferences.newBookingAlerts,
    studentMessages: preferences.studentMessages,
    weeklySummary: preferences.weeklySummary,
    autoAcceptBookings: preferences.autoAcceptBookings,
    compactSchedule: preferences.compactSchedule,
    showLocalTimezone: preferences.showLocalTimezone,
    defaultDuration: preferences.defaultDuration,
    bufferMinutes: preferences.bufferMinutes,
    language: preferences.language,
    theme: preferences.theme,
  };
}

export function preferencesFromStudentSettings(
  settings: StudentSettingsView,
): Partial<SchoolPreferences> {
  return {
    emailNotifications: settings.emailNotifications,
    lessonReminders: settings.lessonReminders,
    weeklySummary: settings.weeklySummary,
    productUpdates: settings.productUpdates,
    autoJoinReminder: settings.autoJoinReminder,
    compactSchedule: settings.compactSchedule,
    showLocalTimezone: settings.showLocalTimezone,
    defaultDuration: settings.defaultDuration,
    language: settings.language,
    theme: settings.theme,
  };
}

export function preferencesFromTeacherSettings(
  settings: TeacherSettingsView,
): Partial<SchoolPreferences> {
  return {
    emailNotifications: settings.emailNotifications,
    lessonReminders: settings.lessonReminders,
    newBookingAlerts: settings.newBookingAlerts,
    studentMessages: settings.studentMessages,
    weeklySummary: settings.weeklySummary,
    autoAcceptBookings: settings.autoAcceptBookings,
    compactSchedule: settings.compactSchedule,
    showLocalTimezone: settings.showLocalTimezone,
    defaultDuration: settings.defaultDuration,
    bufferMinutes: settings.bufferMinutes,
    language: settings.language,
    theme: settings.theme,
  };
}

const LEGACY_WORKSPACE_PREFIX = {
  student: "lumina-student-workspace:",
  teacher: "lumina-teacher-workspace:",
} as const;

type ReadOnlyStorage = { getItem(key: string): string | null };

function browserStorage(): ReadOnlyStorage | null {
  const candidate = (globalThis as { localStorage?: ReadOnlyStorage }).localStorage;
  return candidate ?? null;
}

/**
 * Read the settings a browser saved before preferences moved to the server.
 * The old per-account workspace key holds a superset of these field names, so
 * the normalizer can read it directly. Returns null when there is nothing to
 * migrate.
 */
export function readLegacyPreferences(
  email: string,
  role: "student" | "teacher",
): SchoolPreferences | null {
  const storage = browserStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(
      `${LEGACY_WORKSPACE_PREFIX[role]}${email.toLowerCase()}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { settings?: unknown };
    if (!parsed.settings || typeof parsed.settings !== "object") return null;
    return normalizeSchoolPreferences(parsed.settings);
  } catch {
    return null;
  }
}

/** The per-browser key demo mode uses. API mode never reads or writes it. */
export function localPreferencesKey(email: string): string {
  return `lumina-preferences:v1:${email.toLowerCase()}`;
}

/** Marker that this browser already pushed its legacy settings to the server. */
export function preferencesMigrationKey(email: string): string {
  return `lumina-preferences:migrated:v1:${email.toLowerCase()}`;
}
