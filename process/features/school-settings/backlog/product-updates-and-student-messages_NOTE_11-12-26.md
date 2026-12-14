---
status: done-with-gap
item: Product updates and student messages notifications
reason: No delivery path or consent model exists for these notification types; removed from Settings.
---

# Product updates & student messages — deferred notification types

**Date:** 11-12-26
**Phase:** 03 — Display preferences
**Related plan:** `phase-03-display-preferences_PLAN_11-12-26.md` (Step C6)

## What was removed

- Student **Product updates** toggle (`productUpdates`).
- Teacher **Student messages** toggle (`studentMessages`).

Both keys stay in the settings types and the server `DEFAULT_PREFERENCES` normalizer so existing
saved preferences keep loading.

## Why

Neither toggle had a producer:

- `productUpdates` is a marketing opt-in with no campaign, newsletter, or email path behind it.
- `studentMessages` implies a messaging feature; the app has no student↔teacher message channel.

Leaving them visible made the Notifications tab claim capabilities the product does not have.

## What a real implementation needs

**Product updates**
1. A consent record and unsubscribe flow (legal requirement for marketing email).
2. A campaign source of truth and a send job that respects the toggle.
3. e2e/contract coverage that a disabled opt-in is skipped by the sender.

**Student messages**
1. A message thread model and UI (currently there is no messaging surface at all).
2. Delivery/notification wiring and read-state.
3. Moderation/abuse handling.

## Re-entry point

Add each toggle back only when its producer exists. Until then the remaining notification toggles
(email notifications, lesson reminders, weekly summary, new booking alerts) are the ones Phase 05
makes real.
