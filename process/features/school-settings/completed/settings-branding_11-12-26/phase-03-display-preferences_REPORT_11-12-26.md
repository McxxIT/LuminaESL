# Phase 03 Report — Display Preferences

**Date:** 11-12-26
**Plan:** `phase-03-display-preferences_PLAN_11-12-26.md`
**Status:** ✅ COMPLETE
**Program:** settings-branding

---

## 1. What shipped

`compactSchedule` and `showLocalTimezone` now change what students and teachers see, and the
remaining no-op controls are gone from both Settings screens.

**Shared time formatter (`frontend/app/lib/lesson-time.ts`, new)**

- `formatLessonTime(start, end?, { timezone, showTimezone })` renders `"14:30–14:55"` and appends
  `" UTC+8"` when the preference is on. Empty start returns an empty string so callers can use it
  unconditionally.
- `timezoneLabel()` moved here from `lib/teacherWeek.ts`; `teacherWeek.ts` re-exports it so the
  weekly grid and its existing tests keep importing from the same module.

**Compact schedule**

- `is-compact` is added to the page root of `StudentOverview`, `StudentLessons`, `TeacherOverview`,
  `TeacherLessons`, and `TeacherBookingSlots`, driven by `state.settings.compactSchedule`.
- CSS density rules in `globals.css` reduce list padding/gap and type size for lesson rows, week
  rows, role lesson rows, and the teacher "Upcoming Today" list. No field is hidden and the grid
  geometry of the teacher week view is untouched.
- Manager/admin week view is unaffected; those roles have no compact preference.

**Local timezone**

- `StudentOverview`: hero meta, "Up next", live "Ends at", the NEXT LESSON metric, and the week
  list.
- `StudentLessons`: lesson row date block, detail modal description, and the TIME cell.
- `TeacherOverview`: today's schedule time, footer NEXT LESSON, and the banner next-class card.
- `TeacherLessons`: lesson row date block, detail description, TIME cell.
- `TeacherNextClass`: time badge and live "Ends at".
- `TeacherUpcomingToday`: upcoming-today time.
- `Settings` summary cards now show compact and timezone state.

**Removed no-op controls (schema keys retained)**

- Student: Lesson length, Interface language, Product updates, Classroom join reminder.
- Teacher: Lesson length, Buffer between lessons, Interface language, Auto-accept bookings,
  Student messages.
- Removed rows dropped from both Settings summary cards; the notification counters no longer count
  hidden toggles.

**Backlog notes** (`process/features/school-settings/backlog/`)

- `i18n-language-select_NOTE_11-12-26.md`
- `teacher-buffer-minutes_NOTE_11-12-26.md`
- `teacher-auto-accept-bookings_NOTE_11-12-26.md`
- `product-updates-and-student-messages_NOTE_11-12-26.md`
- `classroom-join-reminder_NOTE_11-12-26.md`

## 2. Verification evidence

| Gate | Command | Result |
|---|---|---|
| Frontend typecheck | `npm run typecheck --workspace @lumina/frontend` | exit 0 |
| Frontend lint | `npm run lint --workspace @lumina/frontend` | exit 0 (4 pre-existing `<img>` warnings) |
| Frontend tests | `npm run test --workspace @lumina/frontend` | 223 tests / 30 files green (new `lesson-time.test.ts` 8) |
| Backend typecheck | `npm run typecheck --workspace @lumina/backend` | exit 0 |
| Backend lint | `npm run lint --workspace @lumina/backend` | exit 0 |
| Backend tests | `npm run test --workspace @lumina/backend` | 244/244 green on rerun (first run had one environment-flaky failure; no backend code changed this phase) |
| Frontend build | `npm run build --workspace @lumina/frontend` | exit 0; `/`, `/_not-found`, `/privacy` static |

**E2E** — demo config (local store, no backend) and API config against the throwaway Postgres 17
on `127.0.0.1:5433` (`NODE_ENV=test`, `DATABASE_URL` overridden per command; `backend/.env` and
Supabase were never contacted).

- Demo: **36/36 green** (includes the new "compact schedule and timezone label apply and persist").
- API: **52/53 green**. Only `credit-concurrency` "two concurrent absences" fails with `400`
  creating a past-dated lesson — the documented pre-existing fixture failure.

**Visual evidence** — 3 compact screenshots in
`process/features/school-settings/completed/settings-branding_11-12-26/evidence/`:

| File | Surface |
|---|---|
| `11-student-lessons-compact-light.png` | Student lessons, compact, light |
| `12-student-lessons-compact-dark.png` | Student lessons, compact, dark |
| `13-teacher-lessons-compact.png` | Teacher lessons, compact |

Density was checked at the 390px-class width used by the existing regression viewport; the
timezone suffix wraps inside the date block instead of overflowing.

## 3. Control-to-consumer audit

Every control left in Settings has a consumer, or is explicitly owned by Phase 05.

### Student Settings

| Control | Consumer |
|---|---|
| Compact schedule | `is-compact` in `StudentOverview`, `StudentLessons` |
| Show my local timezone | `formatLessonTime` suffix in student views |
| Theme (Light/Dark/System) | Phase 02 theme layer (`data-theme`, boot cookie) |
| Email notifications | Phase 05 delivery job (scheduled, not yet live) |
| Lesson reminders | Phase 05 delivery job (scheduled) |
| Weekly progress summary | Phase 05 delivery job (scheduled) |
| Password reset | `PasswordResetCard` → reset API (demo explainer in demo mode) |
| Export my data | downloads profile + settings JSON |
| Privacy policy | `/privacy` |
| Reset demo workspace (demo only) | `resetWorkspace` |

### Teacher Settings

| Control | Consumer |
|---|---|
| Compact schedule | `is-compact` in `TeacherOverview`, `TeacherLessons`, `TeacherBookingSlots` |
| Show my local timezone | `formatLessonTime` suffix in teacher views |
| Theme (Light/Dark/System) | Phase 02 theme layer |
| Booking rules card | informational; "Manage" links to Booking slots |
| Email notifications | Phase 05 delivery job (scheduled) |
| Lesson reminders | live `useLessonAlarm` chime + browser pop-up |
| New booking alerts | Phase 05 delivery job (scheduled) |
| Weekly teaching summary | Phase 05 delivery job (scheduled) |
| Google Calendar | `GoogleCalendarCard` connect flow |
| Password reset | `PasswordResetCard` |
| Export my data | downloads profile + settings JSON |
| Privacy policy | `/privacy` |
| Reset demo workspace (demo only) | `resetWorkspace` |

Removed controls have no consumer today and are documented in the backlog notes listed above.
Their `preferences`/`settings` keys stay in the types and the server normalizer, so no migration
or destructive change is required.

## 4. Deviations from the plan

1. **Timezone label is `UTC+8`, not `SGT`.** `timezoneLabel` prefers the `(UTC±N)` offset already
   stored in the profile string. This is stable across zones and matches the teacher week grid.
2. **`showLocalTimezone` defaults to `true`.** The suffix appears for existing users until they
   turn it off; this matches the Phase 01 default and the existing "local time" copy on the
   dashboard.
3. **Slot pickers and exported files keep plain times.** Only displayed lesson times get the
   suffix; booking/reschedule pickers and downloaded lesson summaries stay format-stable.
4. **Teacher week grid is unchanged.** Compact affects list rows and "Upcoming Today", not the
   structural grid, so slot geometry and keyboard navigation are untouched.
5. **Manager/admin have no compact/timezone preference.** Their week view is excluded because
   they have no preference row or Appearance card.
6. **Extra backlog note.** `teacher-auto-accept-bookings_NOTE_11-12-26.md` was added so every
   hidden preference key has an explicit note.
7. **Backend suite flake.** The first backend run failed one test that passed on an immediate
   rerun (244/244). No backend files changed in this phase.

## 5. Regression notes

- Phase 02 theming still works in compact mode (dark compact screenshot reviewed).
- The demo regression spec's Settings tab test previously selected "Japanese" from the language
  select; it now toggles **Compact schedule** and asserts the draft survives a tab switch, which is
  the same intent without the removed control.
- Demo mode makes zero API calls for display preferences (asserted in the demo spec).
- No real email is sent; no backend migration or API change.
- `SCHOOL_SCHEMA_VERSION` unchanged at 4.

## 6. Follow-ups carried into later phases

- **Phase 04:** admin-editable school name + logo; brand in sidebar, auth screens, page title.
- **Phase 05:** real reminder/booking/weekly email delivery gated by the remaining notification
  toggles.
- Backlog programs: i18n select, teacher buffer enforcement, auto-accept workflow, product-updates
  consent, student messaging, classroom-join-reminder gating.

## 7. Next valid state

Phase 04 — School branding. Let an admin edit the school name and logo and surface the saved brand
throughout the shell and auth screens.
