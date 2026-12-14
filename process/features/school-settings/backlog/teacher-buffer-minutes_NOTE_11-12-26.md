---
status: done-with-gap
item: Teacher buffer between lessons
reason: Fixed 25-minute slots and 5-minute breaks ignore the value; enforcement needs a scheduling redesign.
---

# Teacher buffer between lessons — deferred enforcement

**Date:** 11-12-26
**Phase:** 03 — Display preferences
**Related plan:** `phase-03-display-preferences_PLAN_11-12-26.md` (Step C4)

## What was removed

The **Buffer between lessons** select (No buffer / 15 / 30 minutes) was removed from
`TeacherSettings`. The `bufferMinutes` key stays in the `TeacherSettings` type and the server
normalizer for compatibility.

## Why

The value was stored but never enforced. Lesson slots are fixed 25-minute windows with a 5-minute
break (`LESSON_SLOT_MINUTES` / `SLOT_BREAK_MINUTES` in `frontend/app/lib/scheduling.ts`), and both
`buildDaySlots` and the backend slot validation ignore `bufferMinutes`. A teacher choosing
"30 minutes" saw no change in which slots were bookable.

## What real enforcement needs

1. Define buffer semantics: min gap between two booked lessons for the same teacher, on top of
   the built-in 5-minute slot break.
2. Apply it in the shared slot builder (`buildDaySlots`) so the booking UI hides too-close slots.
3. Apply the same rule server-side in the lesson create/reschedule validation so an API caller
   cannot bypass it.
4. Decide behaviour for back-to-back lessons already booked (grandfather vs. block edits).
5. Unit-test the slot math at 0/15/30 minutes and add an API contract test that a too-close
   booking is rejected.
6. Only then re-expose the select.

## Re-entry point

Depends on Phase 05 staying out of slot math; treat this as its own small program because it
touches both the frontend slot builder and the backend validator.
