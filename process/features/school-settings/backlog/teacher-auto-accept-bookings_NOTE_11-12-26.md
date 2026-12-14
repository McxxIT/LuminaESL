---
status: done-with-gap
item: Teacher auto-accept bookings
reason: No booking auto-accept rule exists; the control was removed and the schema key is retained.
---

# Teacher auto-accept bookings — removed no-op

**Date:** 11-12-26
**Phase:** 03 — Display preferences
**Related plan:** `phase-03-display-preferences_PLAN_11-12-26.md` (Step C3)

## What was removed

The **Auto-accept bookings** toggle (`autoAcceptBookings`) was removed from
`TeacherSettings`. The key stays in the `TeacherSettings` type and the server normalizer for
compatibility.

## Why

Bookings are already instant once a teacher opens a slot: there is no pending-approval step for
student bookings. The toggle implied a review queue that does not exist, so it changed nothing.

## If a future auto-accept concept is wanted

1. Introduce a pending-booking state and a teacher approval queue (or explicit "require approval
   per slot" option).
2. Make `autoAcceptBookings` decide whether a new booking lands as `pending` or `scheduled`.
3. Add API validation + e2e: auto-accept on → booking is immediately scheduled; off → it waits for
   approval and the teacher can accept/decline.
4. Re-expose the toggle only when both paths exist.

## Re-entry point

This is a booking-workflow change, not a display preference. Treat it as its own program and keep
it out of Phase 05 email work.
