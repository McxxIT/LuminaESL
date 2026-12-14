/**
 * Display-only formatting shared by every role's lesson and schedule views.
 *
 * Stored lesson times are already the school's wall clock, so this module never
 * converts a time; it only appends the viewer's timezone label when the saved
 * `showLocalTimezone` preference asks for it. Keeping it pure makes the output
 * identical on the server and the first client paint.
 */

/**
 * Compact label for a profile timezone such as "Asia/Singapore (UTC+8)".
 * Prefers the "(UTC±N)" offset, then the IANA city part, then the raw string.
 */
export function timezoneLabel(timezone: string): string {
  const raw = timezone.trim();
  if (!raw) return "Local time";
  const offset = raw.match(/\((?:UTC|GMT)\s*([+\-−]\s*\d{1,2}(?::?\d{2})?)?\)/i);
  if (offset) return `UTC${(offset[1] ?? "").replace(/\s+/g, "").replace("−", "-")}`;
  const zone = raw.split(/\s+/)[0];
  if (zone.includes("/")) return zone.slice(zone.lastIndexOf("/") + 1).replace(/_/g, " ");
  return raw;
}

export type LessonTimeOptions = {
  /** The viewer's profile timezone, e.g. "Asia/Singapore (UTC+8)". */
  timezone?: string;
  /** Render the timezone label after the time; the `showLocalTimezone` preference. */
  showTimezone?: boolean;
};

/**
 * `"14:30–14:55"`, or `"14:30–14:55 UTC+8"` when the preference is on.
 * Empty input renders an empty string so callers can use it unconditionally.
 */
export function formatLessonTime(
  start: string,
  end?: string,
  options: LessonTimeOptions = {},
): string {
  if (!start) return "";
  const range = end && end !== start ? `${start}–${end}` : start;
  if (!options.showTimezone) return range;
  return `${range} ${timezoneLabel(options.timezone ?? "")}`;
}
