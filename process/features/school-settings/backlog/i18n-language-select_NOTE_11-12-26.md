---
status: done-with-gap
item: Interface language select
reason: No translation catalog exists; deferred as a separate i18n program.
---

# Interface language select — deferred program

**Date:** 11-12-26
**Phase:** 03 — Display preferences
**Related plan:** `phase-03-display-preferences_PLAN_11-12-26.md` (Step C2)

## What was removed

The **Interface language** select (English / Spanish / Japanese / Korean) was hidden from both
`StudentSettings` and `TeacherSettings`. The `language` key stays in `StudentSettings` /
`TeacherSettings` and in the server `DEFAULT_PREFERENCES` normalizer so old saved values keep
loading without a migration.

## Why

The select stored a value that nothing consumed. There is no translation layer, no locale
provider, and no localized strings anywhere in the app, so changing it had no visible effect.

## What a real implementation needs (separate program)

1. A locale provider and message catalog (e.g. `next-intl` or a small `useTranslations` context).
2. Extract every user-facing string from the student, teacher, and manager surfaces plus auth.
3. Locale-aware date/time formatting (this phase already centralises lesson time formatting in
   `frontend/app/lib/lesson-time.ts`, which is the natural seam for locale-aware output).
4. Persist the chosen locale in the existing `language` preference and read it in the provider.
5. RTL support check if Arabic or Hebrew are added.
6. e2e: switch locale, reload, assert translated labels and persisted preference.

## Re-entry point

Re-expose the select in both Settings screens only after the provider and catalog exist for at
least two locales, so the control is functional on the day it ships.
