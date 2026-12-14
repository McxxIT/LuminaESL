---
status: done-with-gap
item: Remaining Lumina copy and printable export headers
reason: Phase 04 scoped the six brand lockups; copy policy and five print builders need a separate decision.
---

# White-label copy sweep — deferred

**Date:** 11-12-26
**Phase:** 04 — School branding
**Related plan:** `phase-04-school-branding_PLAN_11-12-26.md` (Step B)

## What was deferred

The school name and logo replaced the six brand lockups in Phase 04, but the product name
`Lumina` still appears in copy that is not the brand lockup:

- `LoginScreen` error: "Use a registered Lumina account and password."
- `LuminaApp` boot copy: "Checking your Lumina account."
- `LuminaApp` connection/loading copy: "The Lumina API did not return your school data." /
  "Fetching your courses, lessons, and team from the Lumina API."
- Help modal: "contact the Lumina team."
- Logout modal: "Log out of Lumina?"
- Settings intros in `StudentSettings` / `TeacherSettings` ("how Lumina handles…").
- Printable export headers: "LUMINA ESL — …" in the lesson summary, invoice receipt, progress
  report, student roster, and teacher performance documents; `StudentBilling` also prints
  "Lumina ESL · Global Academy".
- `GoogleCalendarCard` and `lib/api/client.ts` connection errors name the Lumina API.

## Why

Phase 04's acceptance criterion scoped the hardcoded-name removal to the six identified lockups
(seed/fallback constants allowed). The remaining strings are platform/technical copy rather than
the lockup, and the export titles need the school name threaded through five print builders.
Mixing that into Phase 04 would widen the blast radius and force the branding evidence to be
recaptured without adding a functional control.

## What real support needs

1. Decide the product-vs-school naming policy: is `Lumina` the platform and the school name the
   tenant brand, or is every mention the tenant brand?
2. If the tenant name wins, read the name from the store/hook in the shell and pass it into the
   five printable builders, keeping a constant fallback for the first paint and demo reset.
3. Replace or neutralize technical error copy (for example "the school API") without making
   diagnostics vague.
4. Add unit assertions for each printable header and a demo/API e2e assertion for the logout and
   help modal copy.
5. Keep hostnames and seed email domains (`@lumina.school`) unchanged; they are fixture data, not
   display copy.

## Re-entry point

After Phase 05 (email notifications) closes, because it touches the mailer and job copy as well.
