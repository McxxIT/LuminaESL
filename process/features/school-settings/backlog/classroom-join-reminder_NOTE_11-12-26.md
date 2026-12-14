---
status: done-with-gap
item: Classroom join reminder toggle
reason: No reminder job or delivery channel exists; the control was removed and the preference key stays for compatibility.
---

# Classroom join reminder toggle — orphan control

**Date:** 11-12-26
**Phase:** 03 — Display preferences
**Related plan:** `phase-03-display-preferences_PLAN_11-12-26.md` (Step C7)

## What was removed

The student **Classroom join reminder** toggle (`autoJoinReminder`) was removed from
`StudentSettings`. The key stays in the `StudentSettings` type and the server normalizer so old
saved values keep loading.

## Why

`autoJoinReminder` was read nowhere. The prominent "lesson about to start" countdown is the
student hero timer in `StudentOverview`, and it is always on regardless of this toggle. So the
control promised to switch a behaviour it did not own.

## What a real implementation needs

1. Decide whether the countdown should be user-dismissible or hideable, and where the state lives.
2. If it should respect a preference, read `autoJoinReminder` in `StudentOverview` and gate the
   hero timer / "Classroom opens" messaging on it.
3. Make sure hiding it does not remove the only path into the classroom (the Join button must
   stay).
4. e2e: toggle off → countdown card hidden; reload → still hidden; toggle on → returns.

## Re-entry point

Re-expose the toggle only after `StudentOverview` actually branches on it. Do not fold this into
Phase 05 email work — it is a UI preference, not a delivery channel.
